import type {
  Coordinates,
  DataFreshness,
  Price,
  StationDetail,
  StationStatus,
  StationSummary,
} from '@chargeradar/shared';
import { CachedResource, type Snapshot } from '../cache/cachedResource.ts';
import type { Config } from '../config.ts';
import type { ChargePoint } from '../domain/chargePoint.ts';
import { boundingBox, haversineKm, isInBox } from '../domain/geo.ts';
import {
  groupIntoStations,
  stationCoordinates,
  toDetail,
  toSummary,
  type LiveData,
  type StationRecord,
} from '../domain/stations.ts';
import { evaluateTariff } from '../domain/tariff.ts';
import { errorMessage, logger } from '../utils/logger.ts';
import { loadOcpiData, createOcpiStatusPoller, type OcpiData } from './ocpiSource.ts';
import { loadOicpData, loadOicpStatuses, type OicpData, type OicpStatuses } from './oicpSource.ts';

export class DataUnavailableError extends Error {
  override name = 'DataUnavailableError';
}

interface StationIndex {
  stations: StationRecord[];
  byId: Map<string, StationRecord>;
}

interface LiveState {
  index: StationIndex;
  live: LiveData;
  meta: DataFreshness;
}

/**
 * Combines the sources (docs/API-RESEARCH.md, chapter 11): OICP for master data and status of
 * all operators, OCPI for tariffs and for charge points OICP does not contain. Only the OICP
 * master data is required; without the other sources stations are shown with status
 * "unknown" or without price, and the response is flagged as stale.
 */
export class StationService {
  private readonly oicpPoints: CachedResource<OicpData>;
  private readonly oicpStatus: CachedResource<OicpStatuses>;
  private readonly ocpiData: CachedResource<OcpiData>;
  private readonly ocpiStatus: CachedResource<Map<string, StationStatus>>;
  private index: { builtFrom: [OicpData, OcpiData | undefined]; value: StationIndex } | undefined;
  private readonly now: () => Date;

  constructor(config: Config, now: () => Date = () => new Date()) {
    this.now = now;
    const timeout = config.UPSTREAM_TIMEOUT_MS;
    const onError = (source: string) => (error: unknown) =>
      logger.error('upstream refresh failed', { source, error: errorMessage(error) });

    this.oicpPoints = new CachedResource(
      () => loadOicpData(config.OICP_DATA_URL, timeout),
      config.MASTER_DATA_TTL_SECONDS * 1000,
      onError('oicp-data'),
    );
    this.oicpStatus = new CachedResource(
      () => loadOicpStatuses(config.OICP_STATUS_URL, timeout),
      config.STATUS_TTL_SECONDS * 1000,
      onError('oicp-status'),
    );
    this.ocpiData = new CachedResource(
      () => loadOcpiData(config.OCPI_BASE_URL, timeout),
      config.TARIFF_TTL_SECONDS * 1000,
      onError('ocpi-data'),
    );
    this.ocpiStatus = new CachedResource(
      createOcpiStatusPoller(config.OCPI_BASE_URL, timeout),
      config.STATUS_TTL_SECONDS * 1000,
      onError('ocpi-status'),
    );
  }

  /** Loads all sources once at startup, so the first visitor does not wait for the downloads. */
  async warmUp(): Promise<void> {
    await this.state().catch((error: unknown) =>
      logger.error('warm-up failed', { error: errorMessage(error) }),
    );
  }

  async findNear(
    center: Coordinates,
    radiusKm: number,
  ): Promise<{ stations: StationSummary[]; meta: DataFreshness }> {
    const { index, live, meta } = await this.state();
    const box = boundingBox(center, radiusKm);
    const stations = index.stations
      .filter((station) => {
        const position = stationCoordinates(station);
        return isInBox(position, box) && haversineKm(center, position) <= radiusKm;
      })
      .map((station) => toSummary(station, live, center))
      .sort((a, b) => a.distanceKm - b.distanceKm);
    return { stations, meta };
  }

  async findById(id: string): Promise<{ station: StationDetail; meta: DataFreshness } | null> {
    const { index, live, meta } = await this.state();
    const station = index.byId.get(id);
    return station ? { station: toDetail(station, live), meta } : null;
  }

  /** Freshness of what is loaded right now, without triggering a refresh (for /api/health). */
  freshness(): DataFreshness {
    return freshnessOf(
      this.oicpPoints.peek(),
      this.oicpStatus.peek(),
      this.ocpiData.peek(),
      this.ocpiStatus.peek(),
    );
  }

  private async state(): Promise<LiveState> {
    const [points, status, ocpi, ocpiStatus] = await Promise.all([
      this.oicpPoints.get().catch((error: unknown) => {
        throw new DataUnavailableError(
          `Charging station data not available: ${errorMessage(error)}`,
        );
      }),
      optional(this.oicpStatus.get()),
      optional(this.ocpiData.get()),
      optional(this.ocpiStatus.get()),
    ]);

    const now = this.now();
    const tariffsByKey = ocpi?.value.tariffsByKey;
    const live: LiveData = {
      statusOf: (point) =>
        (point.ocpiRef
          ? (ocpiStatus?.value.get(point.ocpiRef) ??
            ocpi?.value.snapshotStatusByRef.get(point.ocpiRef))
          : status?.value.byKey.get(point.key)) ?? 'unknown',
      priceOf: (point) => cheapestTariffPrice(tariffsByKey?.get(point.key), now),
    };
    return {
      index: this.indexFor(points.value, ocpi?.value),
      live,
      meta: freshnessOf(points, status, ocpi, ocpiStatus),
    };
  }

  /** Rebuilds the station list only when the master data or the OCPI data changed. */
  private indexFor(oicp: OicpData, ocpi: OcpiData | undefined): StationIndex {
    const [builtOicp, builtOcpi] = this.index?.builtFrom ?? [];
    if (this.index && builtOicp === oicp && builtOcpi === ocpi) return this.index.value;

    const chargePoints = mergeChargePoints(oicp, ocpi?.chargePoints ?? []);
    const stations = groupIntoStations(chargePoints);
    const value = { stations, byId: new Map(stations.map((s) => [s.id, s])) };
    this.index = { builtFrom: [oicp, ocpi], value };
    logger.info('station index built', {
      stations: stations.length,
      chargePoints: chargePoints.length,
      ocpiOnlyChargePoints: chargePoints.length - oicp.chargePoints.length,
    });
    return value;
  }
}

/**
 * OICP charge points plus the OCPI ones OICP does not know at all. An EVSE that OICP lists but
 * filtered out (restricted access, bad coordinates) stays out, even if OCPI has it.
 */
export function mergeChargePoints(oicp: OicpData, ocpiPoints: ChargePoint[]): ChargePoint[] {
  return [...oicp.chargePoints, ...ocpiPoints.filter((p) => !oicp.knownKeys.has(p.key))];
}

function cheapestTariffPrice(
  tariffs: Parameters<typeof evaluateTariff>[0][] | undefined,
  now: Date,
): Price | null {
  let cheapest: Price | null = null;
  for (const tariff of tariffs ?? []) {
    const price = evaluateTariff(tariff, now);
    if (!price) continue;
    if (!cheapest || (price.energyPerKwh ?? Infinity) < (cheapest.energyPerKwh ?? Infinity))
      cheapest = price;
  }
  return cheapest;
}

/** Optional sources: a failure without any cached value is logged by the cache and tolerated here. */
async function optional<T>(snapshot: Promise<Snapshot<T>>): Promise<Snapshot<T> | undefined> {
  return snapshot.catch(() => undefined);
}

function freshnessOf(
  points: Snapshot<unknown> | undefined,
  status: Snapshot<OicpStatuses> | undefined,
  ...optionalSources: (Snapshot<unknown> | undefined)[]
): DataFreshness {
  const sources = [points, status, ...optionalSources];
  return {
    stale: sources.some((s) => s === undefined || s.stale),
    masterDataAt: points?.fetchedAt.toISOString() ?? null,
    statusAt: status ? (status.value.publishedAt ?? status.fetchedAt.toISOString()) : null,
  };
}
