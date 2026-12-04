import type { Price, StationStatus } from '@chargeradar/shared';
import { describe, expect, it } from 'vitest';
import type { ChargePoint } from './chargePoint.ts';
import { groupIntoStations, toDetail, toSummary, type LiveData } from './stations.ts';

function point(overrides: Partial<ChargePoint> & { key: string }): ChargePoint {
  return {
    evseId: overrides.key,
    operator: 'Move',
    name: 'Bahnhof Frick',
    address: { street: 'Bahnhofstrasse 1', postalCode: '5070', city: 'Frick' },
    coordinates: { lat: 47.5071, lng: 8.0123 },
    connectorTypes: ['TYPE_2'],
    powerType: 'AC',
    maxPowerKw: 22,
    ...overrides,
  };
}

const price = (energyPerKwh: number | null): Price => ({
  currency: 'CHF',
  energyPerKwh,
  vatIncluded: true,
  sessionFee: null,
  timeFees: [],
  updatedAt: '2026-11-01T00:00:00Z',
});

function live(
  statuses: Record<string, StationStatus>,
  prices: Record<string, Price> = {},
): LiveData {
  return {
    statusOf: (p) => statuses[p.key] ?? 'unknown',
    priceOf: (p) => prices[p.key] ?? null,
  };
}

describe('groupIntoStations', () => {
  it('puts charge points of one operator at one address into one station', () => {
    const stations = groupIntoStations([
      point({ key: 'A' }),
      point({ key: 'B', coordinates: { lat: 47.50712, lng: 8.01232 } }),
    ]);
    expect(stations).toHaveLength(1);
    expect(stations[0]?.chargePoints.map((p) => p.key)).toEqual(['A', 'B']);
  });

  it('separates operators at the same address', () => {
    expect(
      groupIntoStations([point({ key: 'A' }), point({ key: 'B', operator: 'Tesla' })]),
    ).toHaveLength(2);
  });

  it('separates sites on the same long street', () => {
    const far = point({ key: 'B', coordinates: { lat: 47.52, lng: 8.03 } });
    expect(groupIntoStations([point({ key: 'A' }), far])).toHaveLength(2);
  });

  it('keeps the station id stable across rebuilds', () => {
    const [first] = groupIntoStations([point({ key: 'A' })]);
    const [second] = groupIntoStations([point({ key: 'A' })]);
    expect(first?.id).toMatch(/^[0-9a-f]{16}$/);
    expect(second?.id).toBe(first?.id);
  });
});

describe('toDetail', () => {
  const [station] = groupIntoStations([
    point({ key: 'AC1', maxPowerKw: 22 }),
    point({ key: 'DC1', connectorTypes: ['CCS', 'CHADEMO'], powerType: 'DC', maxPowerKw: 150 }),
    point({ key: 'AC2', maxPowerKw: null, powerType: null }),
  ]);
  if (!station) throw new Error('fixture');

  it('aggregates counts, power and connectors over the charge points', () => {
    const detail = toDetail(station, live({ AC1: 'available', DC1: 'occupied', AC2: 'available' }));
    expect(detail).toMatchObject({
      status: 'available',
      evseCount: 3,
      availableCount: 2,
      maxPowerKw: 150,
      powerTypes: ['AC', 'DC'],
      connectorTypes: ['CCS', 'CHADEMO', 'TYPE_2'],
    });
    expect(detail.evses).toHaveLength(3);
  });

  it('shows the cheapest energy price of the station', () => {
    const detail = toDetail(station, live({}, { AC1: price(0.45), DC1: price(0.69) }));
    expect(detail.price?.energyPerKwh).toBe(0.45);
  });

  it('falls back to a price without energy component rather than none', () => {
    const detail = toDetail(station, live({}, { AC1: price(null) }));
    expect(detail.price).not.toBeNull();
  });

  it('has no price when no charge point has one', () => {
    expect(toDetail(station, live({})).price).toBeNull();
  });
});

describe('toSummary', () => {
  it('adds the distance to the search centre and leaves out the charge point list', () => {
    const [station] = groupIntoStations([point({ key: 'A', coordinates: { lat: 47, lng: 8 } })]);
    if (!station) throw new Error('fixture');
    const summary = toSummary(station, live({}), { lat: 46, lng: 8 });
    expect(summary.distanceKm).toBeCloseTo(111.2, 1);
    expect(summary).not.toHaveProperty('evses');
  });
});
