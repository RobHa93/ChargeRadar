import { describe, expect, it } from 'vitest';
import { boundingBox, haversineKm, isInBox, isInSwitzerland } from './geo.ts';

describe('haversineKm', () => {
  it('is zero for the same point', () => {
    expect(haversineKm({ lat: 47.5, lng: 8 }, { lat: 47.5, lng: 8 })).toBe(0);
  });

  it('gives 111.195 km for one degree along a meridian', () => {
    expect(haversineKm({ lat: 46, lng: 8 }, { lat: 47, lng: 8 })).toBeCloseTo(111.195, 3);
  });

  it('is symmetric', () => {
    const frick = { lat: 47.5079, lng: 8.012 };
    const bern = { lat: 46.949, lng: 7.4385 };
    expect(haversineKm(frick, bern)).toBeCloseTo(haversineKm(bern, frick), 9);
  });
});

describe('boundingBox', () => {
  const center = { lat: 47.5, lng: 8 };

  it.each([
    ['north', { lat: 47.5 + 9.99 / 111.195, lng: 8 }],
    ['east', { lat: 47.5, lng: 8 + 9.99 / (111.195 * Math.cos((47.5 * Math.PI) / 180)) }],
  ])('contains a point just inside the radius to the %s', (_direction, point) => {
    expect(haversineKm(center, point)).toBeLessThan(10);
    expect(isInBox(point, boundingBox(center, 10))).toBe(true);
  });

  it('excludes a point clearly outside the radius', () => {
    expect(isInBox({ lat: 47.7, lng: 8 }, boundingBox(center, 10))).toBe(false);
  });
});

describe('isInSwitzerland', () => {
  it.each([
    [{ lat: 47.3769, lng: 8.5417 }, true],
    [{ lat: 47.141, lng: 9.521 }, true], // Vaduz, Liechtenstein
    [{ lat: 1, lng: 1 }, false],
    [{ lat: 53.55, lng: 9.96 }, false], // Hamburg, seen in the OCPI data
  ])('%o -> %s', (point, expected) => {
    expect(isInSwitzerland(point)).toBe(expected);
  });
});
