import type { Price, StationSummary } from '@chargeradar/shared';
import { describe, expect, it } from 'vitest';
import {
  countActiveFilters,
  filterStations,
  NO_FILTERS,
  operatorsOf,
  sortStations,
} from './filterStations';

const price = (energyPerKwh: number): Price => ({
  currency: 'CHF',
  energyPerKwh,
  vatIncluded: true,
  sessionFee: null,
  timeFees: [],
  updatedAt: '2026-11-01T00:00:00Z',
});

function station(id: string, overrides: Partial<StationSummary> = {}): StationSummary {
  return {
    id,
    name: id,
    operator: 'Move',
    address: { street: 'Bahnhofstrasse 1', postalCode: '5070', city: 'Frick' },
    coordinates: { lat: 47.5, lng: 8 },
    distanceKm: 1,
    status: 'available',
    evseCount: 2,
    availableCount: 1,
    maxPowerKw: 22,
    powerTypes: ['AC'],
    connectorTypes: ['TYPE_2'],
    price: null,
    ...overrides,
  };
}

const ids = (stations: StationSummary[]) => stations.map((s) => s.id);

describe('filterStations', () => {
  const ac = station('ac');
  const dc = station('dc', {
    operator: 'IONITY',
    maxPowerKw: 350,
    powerTypes: ['DC'],
    connectorTypes: ['CCS'],
  });
  const busy = station('busy', { status: 'occupied', availableCount: 0, maxPowerKw: null });
  const cheap = station('cheap', { price: price(0.45) });
  const pricey = station('pricey', { price: price(0.69) });
  const all = [ac, dc, busy, cheap, pricey];

  it('keeps everything without filters', () => {
    expect(filterStations(all, NO_FILTERS)).toHaveLength(5);
  });

  it('filters by operator', () => {
    expect(ids(filterStations(all, { ...NO_FILTERS, operators: ['IONITY'] }))).toEqual(['dc']);
  });

  it('filters by minimum power and leaves out stations with unknown power', () => {
    expect(ids(filterStations(all, { ...NO_FILTERS, minPowerKw: 22 }))).toEqual([
      'ac',
      'dc',
      'cheap',
      'pricey',
    ]);
    expect(ids(filterStations(all, { ...NO_FILTERS, minPowerKw: 50 }))).toEqual(['dc']);
  });

  it('matches stations that have any of the selected connectors', () => {
    expect(ids(filterStations(all, { ...NO_FILTERS, connectorTypes: ['CCS', 'CHADEMO'] }))).toEqual(
      ['dc'],
    );
  });

  it('filters by AC/DC', () => {
    expect(ids(filterStations(all, { ...NO_FILTERS, powerTypes: ['DC'] }))).toEqual(['dc']);
  });

  it('shows only available stations on request', () => {
    expect(ids(filterStations(all, { ...NO_FILTERS, onlyAvailable: true }))).not.toContain('busy');
  });

  it('applies the price limit inclusively and drops stations without price', () => {
    expect(ids(filterStations(all, { ...NO_FILTERS, maxPricePerKwh: 0.45 }))).toEqual(['cheap']);
    expect(ids(filterStations(all, { ...NO_FILTERS, maxPricePerKwh: 0.44 }))).toEqual([]);
  });
});

describe('sortStations', () => {
  const near = station('near', { distanceKm: 0.5, maxPowerKw: 11 });
  const far = station('far', { distanceKm: 8, maxPowerKw: 150, price: price(0.69) });
  const middle = station('middle', {
    distanceKm: 3,
    maxPowerKw: null,
    status: 'occupied',
    price: price(0.45),
  });
  const unknown = station('unknown', { distanceKm: 2, status: 'unknown', availableCount: 0 });
  const roomy = station('roomy', { distanceKm: 5, availableCount: 4 });
  const input = [far, middle, near];

  it('keeps the distance order from the server for "distance"', () => {
    expect(ids(sortStations([near, middle, far], 'distance'))).toEqual(['near', 'middle', 'far']);
  });

  it('sorts by power, highest first, unknown power last', () => {
    expect(ids(sortStations(input, 'power'))).toEqual(['far', 'near', 'middle']);
  });

  it('sorts by price, cheapest first, stations without price last', () => {
    expect(ids(sortStations(input, 'price'))).toEqual(['middle', 'far', 'near']);
  });

  it('sorts available stations first, more free charge points before fewer', () => {
    expect(ids(sortStations([unknown, middle, near, roomy], 'availability'))).toEqual([
      'roomy',
      'near',
      'middle',
      'unknown',
    ]);
  });

  it('does not change the input array', () => {
    const copy = [...input];
    sortStations(input, 'power');
    expect(input).toEqual(copy);
  });
});

describe('helpers', () => {
  it('lists each operator once, alphabetically', () => {
    expect(
      operatorsOf([
        station('a', { operator: 'Shell' }),
        station('b'),
        station('c', { operator: 'eCarUp' }),
      ]),
    ).toEqual(['eCarUp', 'Move', 'Shell']);
  });

  it('counts active filters', () => {
    expect(countActiveFilters(NO_FILTERS)).toBe(0);
    expect(countActiveFilters({ ...NO_FILTERS, onlyAvailable: true, powerTypes: ['DC'] })).toBe(2);
  });
});
