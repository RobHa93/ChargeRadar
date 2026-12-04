import { describe, expect, it } from 'vitest';
import { evaluateTariff, type OcpiTariff, type OcpiTariffElement } from './tariff.ts';

// Monday 7 December 2026. Zurich is UTC+1 in winter.
const MONDAY_NOON = new Date('2026-12-07T11:00:00Z');

function tariff(elements: OcpiTariffElement[], extra: Partial<OcpiTariff> = {}): OcpiTariff {
  return {
    currency: 'CHF',
    tax_included: 'NO',
    elements,
    last_updated: '2026-11-01T00:00:00Z',
    ...extra,
  };
}

const energy = (price: number) => ({ type: 'ENERGY', price, vat: 8.1 });
/** Energy component without a VAT rate, as some operators publish it. */
const netEnergy = (price: number) => ({ type: 'ENERGY', price });

describe('evaluateTariff – energy price and VAT', () => {
  it('adds the published VAT rate to the net price', () => {
    // Shell Recharge, BFE data 12/2026: 0.8141 excl. VAT = 0.88 incl. 8.1 %
    const price = evaluateTariff(tariff([{ price_components: [energy(0.8141)] }]), MONDAY_NOON);
    expect(price?.energyPerKwh).toBeCloseTo(0.88, 4);
    expect(price?.vatIncluded).toBe(true);
  });

  it('keeps the net price and flags it when the VAT rate is missing', () => {
    const price = evaluateTariff(tariff([{ price_components: [netEnergy(0.4163)] }]), MONDAY_NOON);
    expect(price?.energyPerKwh).toBe(0.4163);
    expect(price?.vatIncluded).toBe(false);
  });

  it('shows every amount excl. VAT when only some components carry a rate', () => {
    const price = evaluateTariff(
      tariff([{ price_components: [energy(0.5), { type: 'FLAT', price: 1, vat: undefined }] }]),
      MONDAY_NOON,
    );
    expect(price).toMatchObject({ energyPerKwh: 0.5, sessionFee: 1, vatIncluded: false });
  });

  it('does not add VAT again when the source says it is included', () => {
    const price = evaluateTariff(
      tariff([{ price_components: [energy(0.6)] }], { tax_included: 'YES' }),
      MONDAY_NOON,
    );
    expect(price).toMatchObject({ energyPerKwh: 0.6, vatIncluded: true });
  });
});

describe('evaluateTariff – validity', () => {
  it.each([
    ['a currency other than CHF', { currency: 'EUR' }],
    ['a tariff that ended', { end_date_time: '2026-12-01T00:00:00Z' }],
    ['a tariff that has not started', { start_date_time: '2027-01-01T00:00:00Z' }],
  ])('returns null for %s', (_case, extra) => {
    expect(
      evaluateTariff(tariff([{ price_components: [energy(0.5)] }], extra), MONDAY_NOON),
    ).toBeNull();
  });

  it('returns null when no element applies', () => {
    const weekendOnly = {
      price_components: [energy(0.5)],
      restrictions: { day_of_week: ['SATURDAY'] },
    };
    expect(evaluateTariff(tariff([weekendOnly]), MONDAY_NOON)).toBeNull();
  });
});

describe('evaluateTariff – time of day (Europe/Zurich)', () => {
  // swisscharge pattern: 0.42 from 06:00 to 22:00, 0.37 from 22:00 to 06:00
  const dayAndNight = tariff([
    {
      price_components: [netEnergy(0.42)],
      restrictions: { start_time: '06:00', end_time: '22:00' },
    },
    {
      price_components: [netEnergy(0.37)],
      restrictions: { start_time: '22:00', end_time: '06:00' },
    },
  ]);

  it.each([
    ['05:59', '2026-12-07T04:59:00Z', 0.37],
    ['06:00 (start is inclusive)', '2026-12-07T05:00:00Z', 0.42],
    ['21:59', '2026-12-07T20:59:00Z', 0.42],
    ['22:00 (end is exclusive)', '2026-12-07T21:00:00Z', 0.37],
    ['23:30, window past midnight', '2026-12-07T22:30:00Z', 0.37],
  ])('at %s local time', (_label, iso, expected) => {
    expect(evaluateTariff(dayAndNight, new Date(iso))?.energyPerKwh).toBe(expected);
  });

  it('uses local summer time (UTC+2)', () => {
    // 20:30 UTC on 1 July is 22:30 in Zurich: night tariff
    expect(evaluateTariff(dayAndNight, new Date('2026-07-01T20:30:00Z'))?.energyPerKwh).toBe(0.37);
  });

  it('applies the day_of_week restriction', () => {
    const weekdays = tariff([
      {
        price_components: [netEnergy(0.3)],
        restrictions: { day_of_week: ['SATURDAY', 'SUNDAY'] },
      },
      { price_components: [netEnergy(0.5)] },
    ]);
    expect(evaluateTariff(weekdays, MONDAY_NOON)?.energyPerKwh).toBe(0.5);
    expect(evaluateTariff(weekdays, new Date('2026-12-05T11:00:00Z'))?.energyPerKwh).toBe(0.3);
  });
});

describe('evaluateTariff – session and time fees', () => {
  it('lists a blocking fee from the duration where it starts', () => {
    // Energie 360 pattern: free for 4 h, then 5.55/h excl. VAT
    const price = evaluateTariff(
      tariff([
        {
          price_components: [{ type: 'TIME', price: 0, vat: 8.1 }],
          restrictions: { min_duration: 0, max_duration: 14400 },
        },
        { price_components: [{ type: 'TIME', price: 5.55, vat: 8.1 }, energy(0.49)] },
      ]),
      MONDAY_NOON,
    );
    expect(price?.energyPerKwh).toBeCloseTo(0.5297, 4);
    expect(price?.timeFees).toEqual([
      { kind: 'charging', perHour: expect.closeTo(5.9996, 3), afterMinutes: 240 },
    ]);
  });

  it('lists an hourly fee that applies from the start', () => {
    const price = evaluateTariff(
      tariff([{ price_components: [netEnergy(0.5), { type: 'TIME', price: 2, vat: undefined }] }]),
      MONDAY_NOON,
    );
    expect(price?.timeFees).toEqual([{ kind: 'charging', perHour: 2, afterMinutes: 0 }]);
  });

  it('reports parking fees separately from charging fees', () => {
    const price = evaluateTariff(
      tariff([
        {
          price_components: [netEnergy(0.5), { type: 'PARKING_TIME', price: 3, vat: undefined }],
        },
      ]),
      MONDAY_NOON,
    );
    expect(price?.timeFees).toEqual([{ kind: 'parking', perHour: 3, afterMinutes: 0 }]);
  });

  it('reports a session fee, but not a zero one', () => {
    const withFee = tariff([
      { price_components: [netEnergy(0.57), { type: 'FLAT', price: 0.5, vat: undefined }] },
    ]);
    const zeroFee = tariff([
      { price_components: [{ type: 'FLAT', price: 0, vat: 8.1 }] },
      { price_components: [energy(0.51)] },
    ]);
    expect(evaluateTariff(withFee, MONDAY_NOON)?.sessionFee).toBe(0.5);
    expect(evaluateTariff(zeroFee, MONDAY_NOON)?.sessionFee).toBeNull();
  });

  it('takes the energy price valid at session start, not one that needs a minimum energy', () => {
    const price = evaluateTariff(
      tariff([
        { price_components: [netEnergy(0.2)], restrictions: { min_kwh: 20 } },
        { price_components: [netEnergy(0.5)] },
      ]),
      MONDAY_NOON,
    );
    expect(price?.energyPerKwh).toBe(0.5);
  });

  it('skips elements that depend on the charging power', () => {
    const price = evaluateTariff(
      tariff([
        { price_components: [netEnergy(0.7)], restrictions: { min_power: 50 } },
        { price_components: [netEnergy(0.5)] },
      ]),
      MONDAY_NOON,
    );
    expect(price?.energyPerKwh).toBe(0.5);
  });
});
