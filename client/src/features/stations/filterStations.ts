import type { ConnectorType, PowerType, StationStatus, StationSummary } from '@chargeradar/shared';

export interface StationFilters {
  /** Empty means every operator. */
  operators: string[];
  minPowerKw: number | null;
  /** A station matches when it has at least one of the selected connectors. */
  connectorTypes: ConnectorType[];
  powerTypes: PowerType[];
  onlyAvailable: boolean;
  /** Set only when prices are known; stations without a price are then left out. */
  maxPricePerKwh: number | null;
}

export type SortKey = 'distance' | 'power' | 'availability' | 'price';

export const NO_FILTERS: StationFilters = {
  operators: [],
  minPowerKw: null,
  connectorTypes: [],
  powerTypes: [],
  onlyAvailable: false,
  maxPricePerKwh: null,
};

export function filterStations(
  stations: StationSummary[],
  filters: StationFilters,
): StationSummary[] {
  return stations.filter(
    (s) =>
      (filters.operators.length === 0 || filters.operators.includes(s.operator)) &&
      (filters.minPowerKw === null || (s.maxPowerKw ?? 0) >= filters.minPowerKw) &&
      (filters.connectorTypes.length === 0 ||
        s.connectorTypes.some((t) => filters.connectorTypes.includes(t))) &&
      (filters.powerTypes.length === 0 ||
        s.powerTypes.some((t) => filters.powerTypes.includes(t))) &&
      (!filters.onlyAvailable || s.status === 'available') &&
      (filters.maxPricePerKwh === null ||
        (s.price?.energyPerKwh != null && s.price.energyPerKwh <= filters.maxPricePerKwh)),
  );
}

export function countActiveFilters(filters: StationFilters): number {
  return [
    filters.operators.length > 0,
    filters.minPowerKw !== null,
    filters.connectorTypes.length > 0,
    filters.powerTypes.length > 0,
    filters.onlyAvailable,
    filters.maxPricePerKwh !== null,
  ].filter(Boolean).length;
}

const STATUS_RANK: Record<StationStatus, number> = {
  available: 0,
  occupied: 1,
  outOfService: 2,
  unknown: 3,
};

/** Missing values (no power, no price) always sort last, whatever the direction. */
const COMPARATORS: Record<SortKey, (a: StationSummary, b: StationSummary) => number> = {
  distance: () => 0,
  power: (a, b) => (b.maxPowerKw ?? -1) - (a.maxPowerKw ?? -1),
  availability: (a, b) =>
    STATUS_RANK[a.status] - STATUS_RANK[b.status] || b.availableCount - a.availableCount,
  price: (a, b) => (a.price?.energyPerKwh ?? Infinity) - (b.price?.energyPerKwh ?? Infinity) || 0,
};

/** Sorts a copy; ties are broken by distance. */
export function sortStations(stations: StationSummary[], key: SortKey): StationSummary[] {
  const compare = COMPARATORS[key];
  return [...stations].sort((a, b) => compare(a, b) || a.distanceKm - b.distanceKm);
}

export function operatorsOf(stations: StationSummary[]): string[] {
  return [...new Set(stations.map((s) => s.operator))].sort((a, b) => a.localeCompare(b, 'de'));
}

export function hasPrices(stations: StationSummary[]): boolean {
  return stations.some((s) => s.price?.energyPerKwh != null);
}
