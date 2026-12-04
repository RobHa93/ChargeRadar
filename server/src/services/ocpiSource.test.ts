import { afterEach, describe, expect, it, vi } from 'vitest';
import { fakeFetch } from '../testing/fakeFetch.ts';
import { createOcpiStatusPoller, loadOcpiData, nextPageUrl } from './ocpiSource.ts';

const BASE = 'https://example.test/ocpi';

function location(overrides: Record<string, unknown> = {}) {
  return {
    country_code: 'CH',
    party_id: 'GFS',
    id: '101331',
    name: 'JOYA Walterswil',
    address: 'Walterswilerstrasse 32\t',
    postal_code: '5746',
    city: 'Walterswil ',
    coordinates: { latitude: '47.321794', longitude: '7.964556' },
    operator: { name: 'JOYA (swisscharge)' },
    evses: [
      {
        uid: '331176',
        evse_id: 'CH*GFS*E*Ernst*2',
        status: 'CHARGING',
        connectors: [
          {
            standard: 'IEC_62196_T2_COMBO',
            power_type: 'DC',
            max_electric_power: 300000,
            tariff_ids: ['270212'],
          },
        ],
      },
    ],
    ...overrides,
  };
}

const tariff = (party: string, id: string) => ({
  country_code: 'CH',
  party_id: party,
  id,
  currency: 'CHF',
  tax_included: 'NO',
  elements: [{ price_components: [{ type: 'ENERGY', price: 0.68, vat: 8.1 }] }],
  last_updated: '2026-11-30T10:13:55Z',
});

function load(locations: unknown[], tariffs: unknown[]) {
  fakeFetch({
    '/locations': { body: { data: locations } },
    '/tariffs': { body: { data: tariffs } },
  });
  return loadOcpiData(BASE, 1000);
}

afterEach(() => vi.unstubAllGlobals());

describe('loadOcpiData', () => {
  it('maps an EVSE to a charge point with cleaned address and power in kW', async () => {
    const { chargePoints } = await load([location()], []);
    expect(chargePoints).toEqual([
      {
        key: 'CHGFSEERNST2',
        evseId: 'CH*GFS*E*Ernst*2',
        operator: 'JOYA (swisscharge)',
        name: 'JOYA Walterswil',
        address: { street: 'Walterswilerstrasse 32', postalCode: '5746', city: 'Walterswil' },
        coordinates: { lat: 47.321794, lng: 7.964556 },
        connectorTypes: ['CCS'],
        powerType: 'DC',
        maxPowerKw: 300,
        ocpiRef: 'CH/GFS/101331/331176',
      },
    ]);
  });

  it('links tariffs through the CPO of the location, not the tariff id alone', async () => {
    const { tariffsByKey } = await load(
      [location()],
      [tariff('XYZ', '270212'), tariff('GFS', '270212')],
    );
    const linked = tariffsByKey.get('CHGFSEERNST2');
    expect(linked).toHaveLength(1);
    expect(linked?.[0]).toMatchObject({ id: '270212', currency: 'CHF' });
  });

  it('keeps the snapshot status per EVSE', async () => {
    const { snapshotStatusByRef } = await load([location()], []);
    expect(snapshotStatusByRef.get('CH/GFS/101331/331176')).toBe('occupied');
  });

  it('ignores removed EVSEs and locations outside Switzerland', async () => {
    const removed = location({ evses: [{ ...location().evses[0], status: 'REMOVED' }] });
    const abroad = location({ id: 'X', coordinates: { latitude: '53.55', longitude: '9.96' } });
    const { chargePoints } = await load([removed, abroad], []);
    expect(chargePoints).toEqual([]);
  });

  it('falls back to the party id when no operator name is given', async () => {
    const { chargePoints } = await load([location({ operator: null })], []);
    expect(chargePoints[0]?.operator).toBe('CH*GFS');
  });

  it('follows the Link header through all pages', async () => {
    const page2 = `${BASE}/locations?offset=1000&limit=1000`;
    const fetchMock = fakeFetch({
      'offset=1000': { body: { data: [location({ id: '2' })] } },
      '/locations': {
        body: { data: [location({ id: '1' })] },
        headers: { Link: `<${page2}>; rel="next"` },
      },
      '/tariffs': { body: { data: [] } },
    });
    const { chargePoints } = await loadOcpiData(BASE, 1000);
    expect(chargePoints.map((p) => p.ocpiRef)).toEqual(['CH/GFS/1/331176', 'CH/GFS/2/331176']);
    expect(fetchMock.mock.calls.map(([url]) => String(url))).toContain(page2);
  });
});

describe('nextPageUrl', () => {
  it.each([
    [
      '<https://x.test/a?offset=1000&limit=1000>; rel="next"',
      'https://x.test/a?offset=1000&limit=1000',
    ],
    ['<https://x.test/a?offset=1000>; rel=next', 'https://x.test/a?offset=1000'],
    ['<https://x.test/a>; rel="prev"', null],
    [null, null],
  ])('%s -> %s', (header, expected) => {
    expect(nextPageUrl(header)).toBe(expected);
  });
});

describe('createOcpiStatusPoller', () => {
  const record = (status: string) => ({
    country_code: 'CH',
    party_id: 'SUI',
    location_id: '43555',
    evse_uid: '147930',
    status,
    last_updated: '2026-12-04T14:49:27Z',
  });

  it('asks for the last 30 minutes first, then for changes since the previous poll with overlap', async () => {
    let now = Date.parse('2026-12-04T15:00:00Z');
    const fetchMock = fakeFetch({ '/status': { body: { data: [] } } });
    const poll = createOcpiStatusPoller(BASE, 1000, () => now);

    await poll();
    now += 60_000;
    await poll();

    const urls = fetchMock.mock.calls.map(([url]) => decodeURIComponent(String(url)));
    expect(urls[0]).toContain('date_from=2026-12-04T14:30:00.000Z');
    expect(urls[1]).toContain('date_from=2026-12-04T14:58:00.000Z');
  });

  it('keeps the latest status per EVSE across polls', async () => {
    const poll = createOcpiStatusPoller(BASE, 1000, () => Date.now());
    fakeFetch({ '/status': { body: { data: [record('CHARGING')] } } });
    await poll();
    fakeFetch({ '/status': { body: { data: [record('AVAILABLE')] } } });
    const statuses = await poll();
    expect(statuses.get('CH/SUI/43555/147930')).toBe('available');
  });
});
