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
import { fetchJson } from '../utils/http.ts';
import { logger } from '../utils/logger.ts';

// Legacy OICP 2.3 files of the BFE (see docs/API-RESEARCH.md, 3.1 and 3.2). Complete coverage of
// all operators, but no prices. Records are validated one by one, so a single malformed record is
// skipped instead of failing the whole source.

const nameSchema = z.object({ lang: z.string().nullish(), value: z.string() });

const evseRecordSchema = z.object({
  EvseID: z.string().min(1),
  Accessibility: z.string().nullish(),
  // Usually an array, but some operators send a single object.
  ChargingStationNames: z
    .union([nameSchema, z.array(nameSchema)])
    .nullish()
    .transform((names) => (names == null ? [] : [names].flat())),
  Address: z.object({
    Street: z.string().nullish(),
    HouseNum: z.string().nullish(),
    PostalCode: z.string().nullish(),
    City: z.string().nullish(),
  }),
  GeoCoordinates: z.object({ Google: z.string().nullish() }).nullish(),
  Plugs: z.array(z.string()).nullish(),
  ChargingFacilities: z
    .array(
      z.object({
        power: z.union([z.number(), z.string()]).nullish(),
        powertype: z.string().nullish(),
      }),
    )
    .nullish(),
});

const evseDataSchema = z.object({
  EVSEData: z.array(z.object({ OperatorName: z.string(), EVSEDataRecord: z.array(z.unknown()) })),
});

const evseStatusSchema = z.object({
  EVSEStatuses: z.array(
    z.object({
      EVSEStatusRecord: z.array(z.object({ EvseID: z.string(), EVSEStatus: z.string() })),
    }),
  ),
});

type EvseRecord = z.infer<typeof evseRecordSchema>;

const PLUG_TYPES: Record<string, ConnectorType> = {
  'Type 2 Outlet': 'TYPE_2',
  'Type 2 Connector (Cable Attached)': 'TYPE_2',
  'CCS Combo 2 Plug (Cable Attached)': 'CCS',
  'CCS Combo 1 Plug (Cable Attached)': 'CCS',
  CHAdeMO: 'CHADEMO',
  'Type 1 Connector (Cable Attached)': 'TYPE_1',
  'Tesla Connector': 'TESLA',
  'Type J Swiss Standard': 'DOMESTIC',
  'Type E French Standard': 'DOMESTIC',
  'Type F Schuko': 'DOMESTIC',
};

const STATUS: Record<string, StationStatus> = {
  Available: 'available',
  Occupied: 'occupied',
  Reserved: 'occupied',
  OutOfService: 'outOfService',
};

export interface OicpData {
  /** Public charge points with usable coordinates. */
  chargePoints: ChargePoint[];
  /** Keys of every EVSE in the file, including the filtered ones, so OCPI cannot re-add them. */
  knownKeys: Set<string>;
}

export async function loadOicpData(url: string, timeoutMs: number): Promise<OicpData> {
  const { body } = await fetchJson(url, evseDataSchema, timeoutMs);
  const chargePoints: ChargePoint[] = [];
  const knownKeys = new Set<string>();
  let invalid = 0;
  for (const operator of body.EVSEData) {
    for (const raw of operator.EVSEDataRecord) {
      const record = evseRecordSchema.safeParse(raw);
      if (!record.success) {
        invalid++;
        continue;
      }
      knownKeys.add(normalizeEvseId(record.data.EvseID));
      const point = mapOicpRecord(record.data, operator.OperatorName);
      if (point) chargePoints.push(point);
    }
  }
  logger.info('oicp charge points loaded', { count: chargePoints.length, invalid });
  return { chargePoints, knownKeys };
}

/** Maps one OICP EVSE record; null for restricted (non-public) points and unusable coordinates. */
export function mapOicpRecord(record: EvseRecord, operatorName: string): ChargePoint | null {
  if (record.Accessibility === 'Restricted access') return null;
  const coordinates = parseGoogleCoordinates(record.GeoCoordinates?.Google);
  if (!coordinates || !isInSwitzerland(coordinates)) return null;

  const facilities = record.ChargingFacilities ?? [];
  return {
    key: normalizeEvseId(record.EvseID),
    evseId: record.EvseID,
    operator: cleanText(operatorName),
    name: stationName(record),
    address: {
      street: streetWithNumber(record.Address.Street, record.Address.HouseNum),
      postalCode: cleanText(record.Address.PostalCode),
      city: cleanText(record.Address.City),
    },
    coordinates,
    connectorTypes: [
      ...new Set(
        (record.Plugs ?? []).map((plug) => PLUG_TYPES[plug]).filter((t) => t !== undefined),
      ),
    ],
    powerType: combinePowerTypes(facilities.map((f) => toPowerType(f.powertype))),
    maxPowerKw: maxOrNull(facilities.map((f) => positiveKw(f.power))),
  };
}

export interface OicpStatuses {
  byKey: Map<string, StationStatus>;
  /** Last-Modified of the status file, i.e. when the BFE last published it. */
  publishedAt: string | null;
}

export async function loadOicpStatuses(url: string, timeoutMs: number): Promise<OicpStatuses> {
  const { body, headers } = await fetchJson(url, evseStatusSchema, timeoutMs);
  const byKey = new Map<string, StationStatus>();
  for (const operator of body.EVSEStatuses) {
    for (const { EvseID, EVSEStatus } of operator.EVSEStatusRecord) {
      byKey.set(normalizeEvseId(EvseID), mapOicpStatus(EVSEStatus));
    }
  }
  const lastModified = headers.get('last-modified');
  return { byKey, publishedAt: lastModified ? new Date(lastModified).toISOString() : null };
}

export function mapOicpStatus(status: string): StationStatus {
  return STATUS[status] ?? 'unknown';
}

/** OICP "Google" format: "lat lng" separated by a space. */
function parseGoogleCoordinates(value: string | null | undefined) {
  const [lat, lng] = (value ?? '').trim().split(/\s+/).map(Number);
  return Number.isFinite(lat) && Number.isFinite(lng)
    ? { lat: lat as number, lng: lng as number }
    : null;
}

/** Most operators put the house number into Street; some send it separately in HouseNum. */
function streetWithNumber(
  street: string | null | undefined,
  houseNumber: string | null | undefined,
): string {
  const name = cleanText(street);
  const number = cleanText(houseNumber);
  return number && !name.endsWith(number) ? `${name} ${number}` : name;
}

function stationName(record: EvseRecord): string {
  const names = record.ChargingStationNames;
  const name = names.find((n) => n.lang === 'de') ?? names[0];
  return cleanText(name?.value) || cleanText(record.Address.Street);
}
