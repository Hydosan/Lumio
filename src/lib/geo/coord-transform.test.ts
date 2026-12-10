import { describe, expect, it } from 'vitest';
import { gcj02ToWgs84, wgs84ToGcj02 } from './coord-transform';

describe('coord-transform (GCJ-02 <-> WGS-84)', () => {
  it('converts Shanghai MAO Livehouse GCJ-02 to WGS-84 with sub-meter round-trip precision', () => {
    const gcj = { lng: 121.472075, lat: 31.209942 };
    const wgs = gcj02ToWgs84(gcj.lng, gcj.lat);
    expect(wgs.lng).not.toBe(gcj.lng);
    expect(wgs.lat).not.toBe(gcj.lat);
    expect(Math.abs(wgs.lng - gcj.lng)).toBeLessThan(0.01);
    expect(Math.abs(wgs.lat - gcj.lat)).toBeLessThan(0.01);

    const roundTrip = wgs84ToGcj02(wgs.lng, wgs.lat);
    expect(Math.abs(roundTrip.lng - gcj.lng)).toBeLessThan(1e-5);
    expect(Math.abs(roundTrip.lat - gcj.lat)).toBeLessThan(1e-5);
  });

  it('round-trips Beijing and Chengdu coordinates cleanly', () => {
    for (const pt of [
      { lng: 116.407526, lat: 39.90403 },
      { lng: 104.066541, lat: 30.572269 },
    ]) {
      const wgs = gcj02ToWgs84(pt.lng, pt.lat);
      const back = wgs84ToGcj02(wgs.lng, wgs.lat);
      expect(Math.abs(back.lng - pt.lng)).toBeLessThan(1e-5);
      expect(Math.abs(back.lat - pt.lat)).toBeLessThan(1e-5);
    }
  });

  it('passes through coordinates outside China untouched', () => {
    const la = { lng: -118.243683, lat: 34.052235 };
    expect(gcj02ToWgs84(la.lng, la.lat)).toEqual(la);
  });
});
