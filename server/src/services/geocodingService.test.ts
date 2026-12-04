import { afterEach, describe, expect, it, vi } from 'vitest';
import { loadConfig } from '../config.ts';
import { fakeFetch } from '../testing/fakeFetch.ts';
import { GeocodingService, parseQuery, toSuggestion } from './geocodingService.ts';

afterEach(() => vi.unstubAllGlobals());

const zipcodeHit = {
  attrs: {
    origin: 'zipcode',
    label: '<b>5070 - Frick</b>',
    detail: '5070',
    lat: 47.5079,
    lon: 8.012,
  },
};
const municipalityHit = {
  attrs: {
    origin: 'gg25',
    label: '<b>Frick (AG)</b>',
    detail: 'frick ag',
    lat: 47.5079,
    lon: 8.012,
  },
};

describe('parseQuery', () => {
  it.each([
    ['5070', { postalCode: '5070', place: null }],
    ['Frick', { postalCode: null, place: 'Frick' }],
    ['5070 Frick', { postalCode: '5070', place: 'Frick' }],
    ['Frick 5070', { postalCode: '5070', place: 'Frick' }],
    ['4000 Basel', { postalCode: '4000', place: 'Basel' }],
    ['80', { postalCode: '80', place: null }],
    ['St. Gallen', { postalCode: null, place: 'St. Gallen' }],
  ])('%s', (query, expected) => {
    expect(parseQuery(query)).toEqual(expected);
  });
});

describe('toSuggestion', () => {
  it('turns a postcode hit into "5070 Frick" without HTML', () => {
    expect(toSuggestion(zipcodeHit)).toEqual({
      label: '5070 Frick',
      name: 'Frick',
      postalCode: '5070',
      coordinates: { lat: 47.5079, lng: 8.012 },
    });
  });

  it('keeps the canton in the label of a municipality but not in the name', () => {
    expect(toSuggestion(municipalityHit)).toMatchObject({
      label: 'Frick (AG)',
      name: 'Frick',
      postalCode: null,
    });
  });
});

describe('GeocodingService.search', () => {
  const config = loadConfig({ GEOCODING_URL: 'https://example.test/SearchServer' });

  it('searches postcode and place separately and lists postcode hits first', async () => {
    const fetchMock = fakeFetch({
      'origins=zipcode': { body: { results: [zipcodeHit] } },
      'origins=gg25': { body: { results: [municipalityHit] } },
    });
    const result = await new GeocodingService(config).search('5070 Frick');
    expect(result.map((s) => s.label)).toEqual(['5070 Frick', 'Frick (AG)']);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('answers a repeated query from the cache', async () => {
    const fetchMock = fakeFetch({ 'origins=gg25': { body: { results: [municipalityHit] } } });
    const service = new GeocodingService(config);
    await service.search('Frick');
    await service.search('frick');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
