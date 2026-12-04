import type { Price } from '@chargeradar/shared';
import { describe, expect, it } from 'vitest';
import {
  describeFees,
  formatDistance,
  formatEnergyPrice,
  formatPower,
  formatTimestamp,
} from './format';

const price = (overrides: Partial<Price> = {}): Price => ({
  currency: 'CHF',
  energyPerKwh: 0.5297,
  vatIncluded: true,
  sessionFee: null,
  timeFees: [],
  updatedAt: '2026-11-01T00:00:00Z',
  ...overrides,
});

describe('formatEnergyPrice', () => {
  it('rounds to Rappen', () => {
    expect(formatEnergyPrice(price())).toBe('CHF 0.53/kWh');
  });

  it('says so when the amount is excl. VAT', () => {
    expect(formatEnergyPrice(price({ energyPerKwh: 0.4163, vatIncluded: false }))).toBe(
      'CHF 0.42/kWh exkl. MwSt.',
    );
  });

  it('returns null without an energy price', () => {
    expect(formatEnergyPrice(price({ energyPerKwh: null }))).toBeNull();
  });
});

describe('describeFees', () => {
  it('describes session, blocking and parking fees in plain words', () => {
    expect(
      describeFees(
        price({
          sessionFee: 0.5,
          timeFees: [
            { kind: 'charging', perHour: 5.9996, afterMinutes: 240 },
            { kind: 'parking', perHour: 3, afterMinutes: 30 },
          ],
        }),
      ),
    ).toEqual([
      'Startgebühr CHF 0.50',
      'Zeitgebühr CHF 6.00/h ab 4 h',
      'Parkgebühr CHF 3.00/h ab 30 Min.',
    ]);
  });

  it('omits "ab" for fees from the first minute and marks amounts excl. VAT', () => {
    expect(
      describeFees(
        price({
          vatIncluded: false,
          timeFees: [{ kind: 'charging', perHour: 2, afterMinutes: 0 }],
        }),
      ),
    ).toEqual(['Zeitgebühr CHF 2.00/h exkl. MwSt.']);
  });

  it('is empty when there are no fees', () => {
    expect(describeFees(price())).toEqual([]);
  });
});

describe('formatDistance and formatPower', () => {
  it.each([
    [0.53, '530 m'],
    [0.999, '999 m'],
    [1, '1 km'],
    [12.345, '12.3 km'],
  ])('%s km -> %s', (km, expected) => {
    expect(formatDistance(km)).toBe(expected);
  });

  it('marks unknown power as not available', () => {
    expect(formatPower(null)).toBe('nicht verfügbar');
    expect(formatPower(22)).toBe('22 kW');
  });
});

describe('formatTimestamp', () => {
  const now = new Date('2026-12-04T15:00:00Z');

  it('shows only the time for today', () => {
    expect(formatTimestamp('2026-12-04T13:58:00Z', now)).toBe('14:58');
  });

  it('adds the date for other days', () => {
    expect(formatTimestamp('2026-11-02T08:28:00Z', now)).toBe('2.11.2026, 09:28');
  });
});
