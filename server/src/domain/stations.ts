import { createHash } from 'node:crypto';
import type {
  ConnectorType,
  Coordinates,
  Evse,
  PowerType,
  Price,
  StationDetail,
  StationStatus,
  StationSummary,
} from '@chargeradar/shared';
import { aggregateStatus, maxOrNull, type ChargePoint } from './chargePoint.ts';
import { haversineKm } from './geo.ts';

/** Charge points of one operator at one site. Static part of a station; status and price are added per request. */
export interface StationRecord {
  id: string;
  chargePoints: ChargePoint[];
}

export interface LiveData {
  statusOf: (point: ChargePoint) => StationStatus;
  priceOf: (point: ChargePoint) => Price | null;
}

/**
 * Groups charge points into stations: same operator, same street and postcode, and within the
 * same ~100 m grid cell (3 decimals). The sources have no reliable station id (OICP
 * ChargingStationId is often the EVSE id), and the street alone would merge distant sites
 * on long roads.
 */
export function groupIntoStations(points: ChargePoint[]): StationRecord[] {
  const groups = new Map<string, ChargePoint[]>();
  for (const point of points) {
    const key = [
      point.operator,
      point.address.street.toLowerCase(),
      point.address.postalCode,
      point.coordinates.lat.toFixed(3),
      point.coordinates.lng.toFixed(3),
    ].join('|');
    const group = groups.get(key);
    if (group) group.push(point);
    else groups.set(key, [point]);
  }
  return [...groups].map(([key, chargePoints]) => ({ id: stationId(key), chargePoints }));
}

function stationId(groupKey: string): string {
  return createHash('sha1').update(groupKey).digest('hex').slice(0, 16);
}

export function stationCoordinates(station: StationRecord): Coordinates {
  return firstPoint(station).coordinates;
}

export function toSummary(
  station: StationRecord,
  live: LiveData,
  center: Coordinates,
): StationSummary {
  const { evses: _evses, ...detail } = toDetail(station, live);
  return { ...detail, distanceKm: Math.round(haversineKm(center, detail.coordinates) * 100) / 100 };
}

export function toDetail(station: StationRecord, live: LiveData): StationDetail {
  const first = firstPoint(station);
  const evses: Evse[] = station.chargePoints.map((point) => ({
    id: point.evseId,
    status: live.statusOf(point),
    connectorTypes: point.connectorTypes,
    powerType: point.powerType,
    maxPowerKw: point.maxPowerKw,
    price: live.priceOf(point),
  }));

  return {
    id: station.id,
    name: first.name,
    operator: first.operator,
    address: first.address,
    coordinates: first.coordinates,
    status: aggregateStatus(evses.map((e) => e.status)),
    evseCount: evses.length,
    availableCount: evses.filter((e) => e.status === 'available').length,
    maxPowerKw: maxOrNull(evses.map((e) => e.maxPowerKw)),
    powerTypes: unique(
      evses.map((e) => e.powerType).filter((t): t is PowerType => t !== null),
    ).sort(),
    connectorTypes: unique(evses.flatMap((e) => e.connectorTypes)).sort() as ConnectorType[],
    price: cheapestPrice(evses.map((e) => e.price)),
    evses,
  };
}

// shortcut: compares energy prices as published, even if one charge point is incl. and another
// excl. VAT. Mixed VAT information within one station was not seen in the BFE data (12/2026).
function cheapestPrice(prices: (Price | null)[]): Price | null {
  let cheapest: Price | null = null;
  for (const price of prices) {
    if (price?.energyPerKwh == null) continue;
    if (cheapest?.energyPerKwh == null || price.energyPerKwh < cheapest.energyPerKwh)
      cheapest = price;
  }
  return cheapest ?? prices.find((p) => p !== null) ?? null;
}

function firstPoint(station: StationRecord): ChargePoint {
  const first = station.chargePoints[0];
  if (!first) throw new Error(`Station ${station.id} has no charge points`);
  return first;
}

function unique<T>(values: T[]): T[] {
  return [...new Set(values)];
}
