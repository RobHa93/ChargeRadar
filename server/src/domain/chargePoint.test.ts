import { describe, expect, it } from 'vitest';
import {
  aggregateStatus,
  cleanText,
  combinePowerTypes,
  normalizeEvseId,
  positiveKw,
  toPowerType,
} from './chargePoint.ts';

describe('normalizeEvseId', () => {
  it('matches OICP and OCPI spellings of the same EVSE', () => {
    expect(normalizeEvseId('CH*CCI*E22078')).toBe(normalizeEvseId('chccie22078'));
  });
});

describe('cleanText', () => {
  it('removes tabs and trailing blanks found in OCPI addresses', () => {
    expect(cleanText('Luegetenstrasse 5\t')).toBe('Luegetenstrasse 5');
    expect(cleanText('Luegetenstrasse 5\t6313\tMenzingen')).toBe(
      'Luegetenstrasse 5 6313 Menzingen',
    );
  });

  it('turns null into an empty string', () => {
    expect(cleanText(null)).toBe('');
  });
});

describe('positiveKw', () => {
  it.each([
    [22, 22],
    ['22.0', 22],
    ['3.7', 3.7],
    [0, null],
    ['0', null],
    [-5, null],
    [null, null],
    [undefined, null],
    ['n/a', null],
  ])('%o -> %o', (input, expected) => {
    expect(positiveKw(input)).toBe(expected);
  });
});

describe('power types', () => {
  it.each([
    ['AC_1_PHASE', 'AC'],
    ['AC_3_PHASE', 'AC'],
    ['DC', 'DC'],
    [null, null],
    ['UNKNOWN', null],
  ])('toPowerType(%o) -> %o', (input, expected) => {
    expect(toPowerType(input)).toBe(expected);
  });

  it('reports DC when a charge point offers AC and DC', () => {
    expect(combinePowerTypes(['AC', 'DC'])).toBe('DC');
    expect(combinePowerTypes(['AC', null])).toBe('AC');
    expect(combinePowerTypes([null])).toBeNull();
  });
});

describe('aggregateStatus', () => {
  it.each([
    [['occupied', 'available', 'unknown'], 'available'],
    [['outOfService', 'occupied'], 'occupied'],
    [['unknown', 'outOfService'], 'outOfService'],
    [['unknown', 'unknown'], 'unknown'],
    [[], 'unknown'],
  ] as const)('%o -> %s', (statuses, expected) => {
    expect(aggregateStatus([...statuses])).toBe(expected);
  });
});
