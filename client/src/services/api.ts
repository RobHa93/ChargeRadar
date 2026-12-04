import type {
  ApiError,
  ClientConfig,
  LocationsResponse,
  StationResponse,
  StationsResponse,
} from '@chargeradar/shared';

export class ApiRequestError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = 'ApiRequestError';
    this.status = status;
    this.code = code;
  }
}

async function getJson<T>(path: string, signal?: AbortSignal): Promise<T> {
  const response = await fetch(path, { headers: { Accept: 'application/json' }, signal });
  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as ApiError | null;
    throw new ApiRequestError(
      response.status,
      body?.error.code ?? 'HTTP_ERROR',
      body?.error.message ?? `Anfrage fehlgeschlagen (HTTP ${response.status}).`,
    );
  }
  return (await response.json()) as T;
}

export const api = {
  config: (signal?: AbortSignal) => getJson<ClientConfig>('/api/config', signal),

  locations: (query: string, signal?: AbortSignal) =>
    getJson<LocationsResponse>(`/api/locations?${new URLSearchParams({ q: query })}`, signal),

  stations: (lat: number, lng: number, radiusKm: number, signal?: AbortSignal) =>
    getJson<StationsResponse>(
      `/api/stations?${new URLSearchParams({ lat: String(lat), lng: String(lng), radius: String(radiusKm) })}`,
      signal,
    ),

  station: (id: string, signal?: AbortSignal) =>
    getJson<StationResponse>(`/api/stations/${encodeURIComponent(id)}`, signal),
};
