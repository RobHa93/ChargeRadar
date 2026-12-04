import type { ConnectorType, StationStatus } from '@chargeradar/shared';
import { z } from 'zod';
import {
  cleanText,
  combinePowerTypes,
  maxOrNull,
  normalizeEvseId,
  positiveKw,
  toPowerType,
  type ChargePoint,
} from '../domain/chargePoint.ts';
import { isInSwitzerland } from '../domain/geo.ts';
import type { OcpiTariff } from '../domain/tariff.ts';
import { fetchJson, UpstreamError } from '../utils/http.ts';
import { logger } from '../utils/logger.ts';

// BFE OCPI 2.3 API (see docs/API-RESEARCH.md, 3.4). Source of tariffs and of the charge points
// that the legacy OICP files do not contain yet.

const PAGE_SIZE = 1000;
const MAX_PAGES = 50;
const STATUS_PAGE_SIZE = 5000;
/** Overlap between status polls, so records written late upstream are not missed. */
const STATUS_POLL_OVERLAP_MS = 2 * 60_000;
const STATUS_INITIAL_WINDOW_MS = 30 * 60_000;

const listSchema = z.object({ data: z.array(z.unknown()) });

const named = z.object({ name: z.string().nullish() }).nullish();

const connectorSchema = z.object({
  standard: z.string(),
  power_type: z.string().nullish(),
  max_electric_power: z.number().nullish(),
  tariff_ids: z.array(z.string()).nullish(),
});

const evseSchema = z.object({
  uid: z.string(),
  evse_id: z.string().nullish(),
  status: z.string(),
  coordinates: z.object({ latitude: z.string(), longitude: z.string() }).nullish(),
  connectors: z.array(connectorSchema),
});

const locationSchema = z.object({
  country_code: z.string(),
  party_id: z.string(),
  id: z.string(),
  name: z.string().nullish(),
  address: z.string(),
  postal_code: z.string().nullish(),
  city: z.string(),
  coordinates: z.object({ latitude: z.string(), longitude: z.string() }),
  operator: named,
  suboperator: named,
  owner: named,
  evses: z.array(evseSchema).nullish(),
});

const restrictionsSchema = z.object({
  start_time: z.string().optional(),
  end_time: z.string().optional(),
  start_date: z.string().optional(),
  end_date: z.string().optional(),
  day_of_week: z.array(z.string()).optional(),
  min_duration: z.number().optional(),
  max_duration: z.number().optional(),
  min_kwh: z.number().optional(),
  max_kwh: z.number().optional(),
  min_power: z.number().optional(),
  max_power: z.number().optional(),
  min_current: z.number().optional(),
  max_current: z.number().optional(),
  reservation: z.string().optional(),
});

const tariffSchema = z.object({
  country_code: z.string(),
  party_id: z.string(),
  id: z.string(),
  currency: z.string(),
  tax_included: z.string().optional(),
  start_date_time: z.string().optional(),
  end_date_time: z.string().optional(),
  last_updated: z.string(),
  elements: z.array(
    z.object({
      price_components: z.array(
        z.object({ type: z.string(), price: z.number(), vat: z.number().nullish() }),
      ),
      restrictions: restrictionsSchema.nullish(),
    }),
  ),
});

const statusRecordSchema = z.object({
  country_code: z.string(),
  party_id: z.string(),
  location_id: z.string(),
  evse_uid: z.string(),
  status: z.string(),
});

type OcpiLocation = z.infer<typeof locationSchema>;
type OcpiEvse = z.infer<typeof evseSchema>;

const CONNECTOR_TYPES: Record<string, ConnectorType> = {
  IEC_62196_T2: 'TYPE_2',
  IEC_62196_T2_COMBO: 'CCS',
  IEC_62196_T1_COMBO: 'CCS',
  CHADEMO: 'CHADEMO',
  IEC_62196_T1: 'TYPE_1',
  TESLA_S: 'TESLA',
  TESLA_R: 'TESLA',
};

const STATUS: Record<string, StationStatus> = {
  AVAILABLE: 'available',
  CHARGING: 'occupied',
  BLOCKED: 'occupied',
  RESERVED: 'occupied',
  OUTOFORDER: 'outOfService',
  INOPERATIVE: 'outOfService',
};

export interface OcpiData {
  chargePoints: ChargePoint[];
  /** Tariffs per normalised EVSE id (ChargePoint.key), for OICP and OCPI charge points alike. */
  tariffsByKey: Map<string, OcpiTariff[]>;
  /** Status from the location snapshot, per ocpiRef; overridden by the status poll. */
  snapshotStatusByRef: Map<string, StationStatus>;
}

export async function loadOcpiData(baseUrl: string, timeoutMs: number): Promise<OcpiData> {
  const [locations, tariffs] = await Promise.all([
    fetchAllPages(`${baseUrl}/locations`, locationSchema, timeoutMs),
    fetchAllPages(`${baseUrl}/tariffs`, tariffSchema, timeoutMs),
  ]);
  const data = buildOcpiData(locations, tariffs);
  logger.info('ocpi data loaded', {
    locations: locations.length,
    tariffs: tariffs.length,
    chargePoints: data.chargePoints.length,
    pricedChargePoints: data.tariffsByKey.size,
  });
  return data;
}

export function buildOcpiData(
  locations: OcpiLocation[],
  tariffs: z.infer<typeof tariffSchema>[],
): OcpiData {
  const tariffById = new Map(tariffs.map((t) => [`${t.country_code}/${t.party_id}/${t.id}`, t]));
  const chargePoints: ChargePoint[] = [];
  const tariffsByKey = new Map<string, OcpiTariff[]>();
  const snapshotStatusByRef = new Map<string, StationStatus>();

  for (const location of locations) {
    for (const evse of location.evses ?? []) {
      if (evse.status === 'REMOVED' || !evse.evse_id) continue;
      const point = mapOcpiEvse(location, evse);
      if (!point?.ocpiRef) continue;
      chargePoints.push(point);
      snapshotStatusByRef.set(point.ocpiRef, mapOcpiStatus(evse.status));

      const evseTariffs = evse.connectors
        .flatMap((c) => c.tariff_ids ?? [])
        .map((id) => tariffById.get(`${location.country_code}/${location.party_id}/${id}`))
        .filter((t) => t !== undefined);
      if (evseTariffs.length > 0) tariffsByKey.set(point.key, evseTariffs);
    }
  }
  return { chargePoints, tariffsByKey, snapshotStatusByRef };
}

export function mapOcpiEvse(location: OcpiLocation, evse: OcpiEvse): ChargePoint | null {
  if (!evse.evse_id) return null;
  const coordinates = parseCoordinates(evse.coordinates ?? location.coordinates);
  if (!coordinates || !isInSwitzerland(coordinates)) return null;

  return {
    key: normalizeEvseId(evse.evse_id),
    evseId: evse.evse_id,
    operator: operatorName(location),
    name: cleanText(location.name) || cleanText(location.address),
    address: {
      street: cleanText(location.address),
      postalCode: cleanText(location.postal_code),
      city: cleanText(location.city),
    },
    coordinates,
    connectorTypes: [
      ...new Set(
        evse.connectors.map((c) => CONNECTOR_TYPES[c.standard] ?? domesticType(c.standard)),
      ),
    ].filter((t) => t !== undefined),
    powerType: combinePowerTypes(evse.connectors.map((c) => toPowerType(c.power_type))),
    maxPowerKw: maxOrNull(
      evse.connectors.map((c) => positiveKw((c.max_electric_power ?? 0) / 1000)),
    ),
    ocpiRef: ocpiRef(location.country_code, location.party_id, location.id, evse.uid),
  };
}

export function mapOcpiStatus(status: string): StationStatus {
  return STATUS[status] ?? 'unknown';
}

/**
 * Keeps the live status of OCPI charge points current by polling the status endpoint for
 * changes since the previous poll. The map grows to at most one entry per OCPI EVSE.
 */
export function createOcpiStatusPoller(
  baseUrl: string,
  timeoutMs: number,
  now: () => number = Date.now,
) {
  const statusByRef = new Map<string, StationStatus>();
  let lastPollStartedAt: number | undefined;

  return async function poll(): Promise<Map<string, StationStatus>> {
    const startedAt = now();
    const from =
      lastPollStartedAt === undefined
        ? startedAt - STATUS_INITIAL_WINDOW_MS
        : lastPollStartedAt - STATUS_POLL_OVERLAP_MS;
    const url = `${baseUrl}/status?date_from=${new Date(from).toISOString()}&limit=${STATUS_PAGE_SIZE}`;
    const { body } = await fetchJson(url, listSchema, timeoutMs);

    for (const raw of body.data) {
      const record = statusRecordSchema.safeParse(raw);
      if (!record.success) continue;
      const r = record.data;
      statusByRef.set(
        ocpiRef(r.country_code, r.party_id, r.location_id, r.evse_uid),
        mapOcpiStatus(r.status),
      );
    }
    // The endpoint truncates silently at `limit` and sends no next link (tested 12/2026).
    if (body.data.length >= STATUS_PAGE_SIZE) {
      logger.warn('ocpi status poll hit the page limit, some changes may be missing', { from });
    }
    lastPollStartedAt = startedAt;
    return statusByRef;
  };
}

async function fetchAllPages<S extends z.ZodType>(
  url: string,
  schema: S,
  timeoutMs: number,
): Promise<z.infer<S>[]> {
  const items: z.infer<S>[] = [];
  let invalid = 0;
  let next: string | null = `${url}?limit=${PAGE_SIZE}`;

  for (let page = 0; next; page++) {
    if (page >= MAX_PAGES)
      throw new UpstreamError(`${url}: more than ${MAX_PAGES} pages, aborting`);
    const { body, headers } = await fetchJson(next, listSchema, timeoutMs);
    for (const raw of body.data) {
      const item = schema.safeParse(raw);
      if (item.success) items.push(item.data);
      else invalid++;
    }
    next = nextPageUrl(headers.get('link'));
  }
  if (invalid > 0) logger.warn('ocpi records skipped as invalid', { url, invalid });
  return items;
}

/** Parses `<https://…?offset=1000&limit=1000>; rel="next"` from an RFC 8288 Link header. */
export function nextPageUrl(linkHeader: string | null): string | null {
  const match = linkHeader?.match(/<([^>]+)>\s*;\s*rel="?next"?/);
  return match?.[1] ?? null;
}

function ocpiRef(
  countryCode: string,
  partyId: string,
  locationId: string,
  evseUid: string,
): string {
  return `${countryCode}/${partyId}/${locationId}/${evseUid}`;
}

function operatorName(location: OcpiLocation): string {
  return (
    cleanText(location.operator?.name) ||
    cleanText(location.suboperator?.name) ||
    cleanText(location.owner?.name) ||
    `${location.country_code}*${location.party_id}`
  );
}

function parseCoordinates(value: { latitude: string; longitude: string }) {
  const lat = Number(value.latitude);
  const lng = Number(value.longitude);
  return Number.isFinite(lat) && Number.isFinite(lng) ? { lat, lng } : null;
}

function domesticType(standard: string): ConnectorType | undefined {
  return standard.startsWith('DOMESTIC_') ? 'DOMESTIC' : undefined;
}
