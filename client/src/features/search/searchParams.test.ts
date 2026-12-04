import { describe, expect, it } from 'vitest';
import { mapUrl, parseMapSearch } from './searchParams';

describe('map search URL', () => {
  it('round-trips centre, radius and label', () => {
    const search = {
      center: { lat: 47.50788, lng: 8.01196 },
      radiusKm: 20 as const,
      label: '5070 Frick',
    };
    const url = new URL(mapUrl(search), 'https://x.test');
    expect(parseMapSearch(url.searchParams)).toEqual(search);
  });

  it.each([
    ['lat=47.5', 'missing longitude'],
    ['lat=abc&lng=8', 'non-numeric latitude'],
    ['lat=95&lng=8', 'latitude out of range'],
  ])('rejects %s (%s)', (query) => {
    expect(parseMapSearch(new URLSearchParams(query))).toBeNull();
  });

  it('falls back to 10 km for a radius that is not offered', () => {
    expect(parseMapSearch(new URLSearchParams('lat=47.5&lng=8&r=13'))?.radiusKm).toBe(10);
  });
});
