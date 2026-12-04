// API contract between server and client. Types only: imported with `import type`,
// so neither side needs a build step for this package.

export type StationStatus = 'available' | 'occupied' | 'outOfService' | 'unknown';
export type PowerType = 'AC' | 'DC';
export type ConnectorType = 'TYPE_2' | 'CCS' | 'CHADEMO' | 'TYPE_1' | 'TESLA' | 'DOMESTIC';

export interface Coordinates {
  lat: number;
  lng: number;
}

export interface Address {
  street: string;
  postalCode: string;
  city: string;
}

/**
 * Fee per hour that applies once a session has lasted `afterMinutes`.
 * 'charging' is billed for the whole session, 'parking' only while the car is not charging.
 */
export interface TimeFee {
  kind: 'charging' | 'parking';
  perHour: number;
  afterMinutes: number;
}

/** Operator tariff as published via the BFE OCPI API, evaluated for the current time. */
export interface Price {
  currency: 'CHF';
  energyPerKwh: number | null;
  /** false when the source gives no VAT rate: amounts are then excl. VAT. */
  vatIncluded: boolean;
  sessionFee: number | null;
  timeFees: TimeFee[];
  updatedAt: string;
}

export interface Evse {
  id: string;
  status: StationStatus;
  connectorTypes: ConnectorType[];
  powerType: PowerType | null;
  maxPowerKw: number | null;
  price: Price | null;
}

export interface StationSummary {
  id: string;
  name: string;
  operator: string;
  address: Address;
  coordinates: Coordinates;
  distanceKm: number;
  status: StationStatus;
  evseCount: number;
  availableCount: number;
  maxPowerKw: number | null;
  powerTypes: PowerType[];
  connectorTypes: ConnectorType[];
  /** Cheapest energy price among the station's charge points, null when none is published. */
  price: Price | null;
}

export interface StationDetail extends Omit<StationSummary, 'distanceKm'> {
  evses: Evse[];
}

export interface DataFreshness {
  /** true when an upstream source failed and older cached data is served. */
  stale: boolean;
  masterDataAt: string | null;
  statusAt: string | null;
}

export interface StationsResponse {
  stations: StationSummary[];
  meta: DataFreshness;
}

export interface StationResponse {
  station: StationDetail;
  meta: DataFreshness;
}

export interface LocationSuggestion {
  label: string;
  name: string;
  postalCode: string | null;
  coordinates: Coordinates;
}

export interface LocationsResponse {
  locations: LocationSuggestion[];
}

export interface ClientConfig {
  tiles: {
    url: string;
    attribution: string;
    maxZoom: number;
  };
}

export interface ApiError {
  error: {
    code: string;
    message: string;
  };
}
