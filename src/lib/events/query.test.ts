import { describe, expect, it } from 'vitest';
import {
  computeCstDateWindow,
  eventsQuerySchema,
  normalizeCityFilter,
  parseBbox,
  parseCstDateBound,
} from './query';

describe('events query & CST date windows', () => {
  it('computes CST tonight window including early next-day club shows up to 04:00 CST', () => {
    // 2026-12-11 20:00 CST = 2026-12-11T12:00:00Z (Friday)
    const now = new Date('2026-12-11T12:00:00.000Z');
    const win = computeCstDateWindow('tonight', now);
    expect(win.from?.toISOString()).toBe('2026-12-10T16:00:00.000Z');
    expect(win.to?.toISOString()).toBe('2026-12-11T20:00:00.000Z');
  });

  it('computes upcoming weekend window from Wednesday in Asia/Shanghai', () => {
    // 2026-12-09 14:00 CST (Wednesday)
    const wed = new Date('2026-12-09T06:00:00.000Z');
    const win = computeCstDateWindow('weekend', wed);
    // Friday Dec 11 17:00 CST -> Sunday Dec 13 23:59:59 CST
    expect(win.from?.toISOString()).toBe('2026-12-11T09:00:00.000Z');
    expect(win.to?.toISOString()).toBe('2026-12-13T15:59:59.000Z');
  });

  it('parses bbox and normalizes city filters across Chinese/English', () => {
    expect(parseBbox('103.5,30.1,104.5,31.0')).toEqual({
      minLng: 103.5,
      minLat: 30.1,
      maxLng: 104.5,
      maxLat: 31.0,
    });
    expect(parseBbox('invalid')).toBeNull();
    expect(normalizeCityFilter('chengdu')).toBe('成都');
    expect(normalizeCityFilter('全国')).toBeNull();

    const parsed = eventsQuerySchema.parse({ type: 'livehouse', date: 'weekend', price: '150' });
    expect(parsed.type).toBe('livehouse');
    expect(parsed.date).toBe('weekend');
    expect(parsed.price).toBe('150');
    expect(eventsQuerySchema.parse({}).price).toBe('all');
    expect(() => eventsQuerySchema.parse({ price: '999' })).toThrow();
  });

  it('parses YYYY-MM-DD bounds cleanly in Asia/Shanghai (+08:00)', () => {
    expect(parseCstDateBound('2026-12-12', 'start')?.toISOString()).toBe(
      '2026-12-11T16:00:00.000Z',
    );
    expect(parseCstDateBound('2026-12-20', 'end')?.toISOString()).toBe(
      '2026-12-20T15:59:59.000Z',
    );
    expect(parseCstDateBound('not-a-date', 'start')).toBeNull();
  });
});
