import type {
  Address,
  ConnectorType,
  Coordinates,
  PowerType,
  StationStatus,
} from '@chargeradar/shared';

/** One charge point (EVSE) after mapping from either source, before grouping into stations. */
export interface ChargePoint {
  /** Normalised EVSE id, the join key between OICP and OCPI (see normalizeEvseId). */
  key: string;
  evseId: string;
  operator: string;
  name: string;
  address: Address;
  coordinates: Coordinates;
  connectorTypes: ConnectorType[];
  powerType: PowerType | null;
  maxPowerKw: number | null;
  /** Set for charge points that only the OCPI API knows; their live status comes from there. */
  ocpiRef?: string;
}

/** OICP writes `CH*CCI*E22078`, OCPI sometimes `CHCCIE22078`; compare without separators. */
export function normalizeEvseId(evseId: string): string {
  return evseId.replace(/\*/g, '').toUpperCase();
}

/** Trims and collapses whitespace; sources contain tabs and trailing blanks. */
export function cleanText(value: string | null | undefined): string {
  return (value ?? '').replace(/\s+/g, ' ').trim();
}

/** Both sources use OCPI-style names: AC_1_PHASE, AC_3_PHASE, DC. */
export function toPowerType(value: string | null | undefined): PowerType | null {
  if (value === 'DC') return 'DC';
  return value?.startsWith('AC') ? 'AC' : null;
}

/** DC wins when a charge point offers both, so the AC/DC filter finds every fast charger. */
export function combinePowerTypes(types: (PowerType | null)[]): PowerType | null {
  if (types.includes('DC')) return 'DC';
  return types.includes('AC') ? 'AC' : null;
}

/** Positive power in kW, or null for missing, zero and unparsable values. */
export function positiveKw(value: unknown): number | null {
  const kw = typeof value === 'string' ? Number.parseFloat(value) : value;
  return typeof kw === 'number' && Number.isFinite(kw) && kw > 0 ? kw : null;
}

export function maxOrNull(values: (number | null)[]): number | null {
  const present = values.filter((v): v is number => v !== null);
  return present.length > 0 ? Math.max(...present) : null;
}

const STATUS_PRIORITY: StationStatus[] = ['available', 'occupied', 'outOfService', 'unknown'];

/** A station is as good as its best charge point: one free point makes it available. */
export function aggregateStatus(statuses: StationStatus[]): StationStatus {
  return STATUS_PRIORITY.find((status) => statuses.includes(status)) ?? 'unknown';
}
