import { describe, expect, it } from 'vitest';
import type { ChargePoint } from '../domain/chargePoint.ts';
import { mergeChargePoints } from './stationService.ts';

const point = (key: string) => ({ key }) as ChargePoint;

describe('mergeChargePoints', () => {
  it('adds OCPI charge points that OICP does not know', () => {
    const merged = mergeChargePoints({ chargePoints: [point('A')], knownKeys: new Set(['A']) }, [
      point('A'),
      point('B'),
    ]);
    expect(merged.map((p) => p.key)).toEqual(['A', 'B']);
  });

  it('does not re-add charge points that OICP filtered out as restricted', () => {
    const merged = mergeChargePoints({ chargePoints: [], knownKeys: new Set(['RESTRICTED']) }, [
      point('RESTRICTED'),
    ]);
    expect(merged).toEqual([]);
  });
});
