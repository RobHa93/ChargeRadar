import type { Coordinates } from '@chargeradar/shared';

export const RADIUS_OPTIONS = [5, 10, 20, 50] as const;
export type RadiusKm = (typeof RADIUS_OPTIONS)[number];
export const DEFAULT_RADIUS: RadiusKm = 10;

export interface MapSearch {
  center: Coordinates;
  radiusKm: RadiusKm;
  /** What the user searched for, shown in the search field. */
  label: string;
}

export function mapUrl({ center, radiusKm, label }: MapSearch): string {
  const params = new URLSearchParams({
    lat: center.lat.toFixed(5),
    lng: center.lng.toFixed(5),
    r: String(radiusKm),
    q: label,
  });
  return `/karte?${params}`;
}

/** Reads the map search from the URL; null when lat/lng are missing or invalid. */
export function parseMapSearch(params: URLSearchParams): MapSearch | null {
  const lat = Number(params.get('lat'));
  const lng = Number(params.get('lng'));
  if (!params.has('lat') || !params.has('lng') || !Number.isFinite(lat) || !Number.isFinite(lng))
    return null;
  if (Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
  return {
    center: { lat, lng },
    radiusKm: toRadius(params.get('r')),
    label: params.get('q') ?? '',
  };
}

export function toRadius(value: string | null): RadiusKm {
  const radius = Number(value);
  return RADIUS_OPTIONS.find((option) => option === radius) ?? DEFAULT_RADIUS;
}
