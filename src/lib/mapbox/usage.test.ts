import { describe, expect, it } from 'vitest';
import { isSameOriginRequest, summarizeMapboxUsage } from './usage';

describe('summarizeMapboxUsage', () => {
  it('zero-fills the month, totals it, and separates the previous month', () => {
    const now = new Date('2026-12-11T12:00:00Z');
    const s = summarizeMapboxUsage(
      [
        { day: '2026-11-30', mapLoads: 900 },
        { day: '2026-12-01', mapLoads: 100 },
        { day: '2026-12-05', mapLoads: 250 },
        { day: '2026-12-11', mapLoads: 40 },
      ],
      now,
    );
    expect(s.month).toBe('2026-12');
    expect(s.days).toHaveLength(11);
    expect(s.days[1]).toEqual({ day: '2026-12-02', mapLoads: 0 });
    expect(s.monthToDate).toBe(390);
    expect(s.todayLoads).toBe(40);
    expect(s.previousMonthTotal).toBe(900);
    expect(s.percentOfFreeTier).toBeCloseTo(0.78);
    // 390 loads over 10.5 of 31 days ≈ 1151
    expect(s.projectedMonthEnd).toBe(1151);
  });
});

describe('isSameOriginRequest', () => {
  it('trusts Sec-Fetch-Site when present', () => {
    expect(isSameOriginRequest(new Headers({ 'sec-fetch-site': 'same-origin' }), 'a.dev')).toBe(true);
    expect(isSameOriginRequest(new Headers({ 'sec-fetch-site': 'cross-site' }), 'a.dev')).toBe(false);
  });

  it('falls back to comparing the Origin host', () => {
    expect(isSameOriginRequest(new Headers({ origin: 'https://a.dev' }), 'a.dev')).toBe(true);
    expect(isSameOriginRequest(new Headers({ origin: 'https://evil.dev' }), 'a.dev')).toBe(false);
    expect(isSameOriginRequest(new Headers(), 'a.dev')).toBe(false);
  });
});
