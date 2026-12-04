import { afterEach, describe, expect, it, vi } from 'vitest';
import { fakeFetch } from '../testing/fakeFetch.ts';
import { UpstreamError } from '../utils/http.ts';
import { loadOicpData, loadOicpStatuses } from './oicpSource.ts';

const URL = 'https://example.test/oicp/data.json';

function record(overrides: Record<string, unknown> = {}) {
  return {
    EvseID: 'CH*CCI*E22078',
    Accessibility: 'Paying publicly accessible',
    ChargingStationNames: [
      { lang: 'en', value: 'CERN Esplanade' },
      { lang: 'de', value: 'CERN Esplanade (de)' },
    ],
    Address: { Street: 'Esplanade des Particules', PostalCode: '1217', City: 'Meyrin' },
    GeoCoordinates: { Google: '46.23432 6.055602' },
    Plugs: ['Type 2 Outlet'],
    ChargingFacilities: [{ power: '22.0', powertype: 'AC_3_PHASE' }],
    ...overrides,
  };
}

function load(records: unknown[]) {
  fakeFetch({ [URL]: { body: { EVSEData: [{ OperatorName: 'Move', EVSEDataRecord: records }] } } });
  return loadOicpData(URL, 1000);
}

afterEach(() => vi.unstubAllGlobals());

describe('loadOicpData', () => {
  it('maps an EVSE record to a charge point', async () => {
    const { chargePoints } = await load([record()]);
    expect(chargePoints).toEqual([
      {
        key: 'CHCCIE22078',
        evseId: 'CH*CCI*E22078',
        operator: 'Move',
        name: 'CERN Esplanade (de)',
        address: { street: 'Esplanade des Particules', postalCode: '1217', city: 'Meyrin' },
        coordinates: { lat: 46.23432, lng: 6.055602 },
        connectorTypes: ['TYPE_2'],
        powerType: 'AC',
        maxPowerKw: 22,
      },
    ]);
  });

  it('accepts a single name object instead of an array', async () => {
    const { chargePoints } = await load([
      record({ ChargingStationNames: { lang: 'en', value: 'Lombard' } }),
    ]);
    expect(chargePoints[0]?.name).toBe('Lombard');
  });

  it('appends a separately delivered house number', async () => {
    const { chargePoints } = await load([
      record({
        Address: { Street: 'Rue Lombard', HouseNum: '17-21', PostalCode: '1205', City: 'Genève' },
      }),
    ]);
    expect(chargePoints[0]?.address.street).toBe('Rue Lombard 17-21');
  });

  it('treats missing or zero power as unknown', async () => {
    const { chargePoints } = await load([
      record({ EvseID: 'A', ChargingFacilities: [{ power: 0, powertype: 'AC_3_PHASE' }] }),
      record({ EvseID: 'B', ChargingFacilities: [{ powertype: 'DC' }] }),
    ]);
    expect(chargePoints.map((p) => p.maxPowerKw)).toEqual([null, null]);
    expect(chargePoints[1]?.powerType).toBe('DC');
  });

  it('leaves out restricted charge points but remembers their id', async () => {
    const { chargePoints, knownKeys } = await load([
      record({ Accessibility: 'Restricted access' }),
    ]);
    expect(chargePoints).toEqual([]);
    expect(knownKeys.has('CHCCIE22078')).toBe(true);
  });

  it('leaves out charge points with coordinates outside Switzerland', async () => {
    const { chargePoints } = await load([record({ GeoCoordinates: { Google: '1.0 1.0' } })]);
    expect(chargePoints).toEqual([]);
  });

  it('skips a malformed record and keeps the others', async () => {
    const { chargePoints } = await load([{ EvseID: 42 }, record()]);
    expect(chargePoints).toHaveLength(1);
  });

  it('fails with an upstream error when the file cannot be loaded', async () => {
    fakeFetch({ [URL]: { body: {}, status: 503 } });
    await expect(loadOicpData(URL, 1000)).rejects.toBeInstanceOf(UpstreamError);
  });

  it('fails when the file has an unexpected structure', async () => {
    fakeFetch({ [URL]: { body: { something: 'else' } } });
    await expect(loadOicpData(URL, 1000)).rejects.toBeInstanceOf(UpstreamError);
  });
});

describe('loadOicpStatuses', () => {
  it('maps OICP states and takes the publication time from Last-Modified', async () => {
    fakeFetch({
      [URL]: {
        headers: { 'Last-Modified': 'Fri, 04 Dec 2026 14:58:57 GMT' },
        body: {
          EVSEStatuses: [
            {
              EVSEStatusRecord: [
                { EvseID: 'CH*A*1', EVSEStatus: 'Available' },
                { EvseID: 'CH*A*2', EVSEStatus: 'Occupied' },
                { EvseID: 'CH*A*3', EVSEStatus: 'Reserved' },
                { EvseID: 'CH*A*4', EVSEStatus: 'OutOfService' },
                { EvseID: 'CH*A*5', EVSEStatus: 'EvseNotFound' },
              ],
            },
          ],
        },
      },
    });
    const { byKey, publishedAt } = await loadOicpStatuses(URL, 1000);
    expect([...byKey]).toEqual([
      ['CHA1', 'available'],
      ['CHA2', 'occupied'],
      ['CHA3', 'occupied'],
      ['CHA4', 'outOfService'],
      ['CHA5', 'unknown'],
    ]);
    expect(publishedAt).toBe('2026-12-04T14:58:57.000Z');
  });
});
