import { describe, expect, it } from 'vitest';
import { buildShowIcs } from './calendar';

const show = {
  slug: 'abc-123',
  title: '说唱专场; 巡演, 上海站',
  startTime: '2026-12-20T12:00:00.000Z',
  endTime: null,
  venueName: 'MAO Livehouse',
  cityZh: '上海',
  address: '黄浦区重庆南路308号',
  url: 'https://example.test/shows/abc-123',
};

describe('buildShowIcs', () => {
  const ics = buildShowIcs(show, new Date('2026-12-01T00:00:00Z'));

  it('writes a single VEVENT with CRLF line ends', () => {
    expect(ics.startsWith('BEGIN:VCALENDAR\r\n')).toBe(true);
    expect(ics.endsWith('END:VCALENDAR\r\n')).toBe(true);
    expect(ics.match(/BEGIN:VEVENT/g)).toHaveLength(1);
  });

  it('uses UTC times and a three-hour default length', () => {
    expect(ics).toContain('DTSTART:20261220T120000Z');
    expect(ics).toContain('DTEND:20261220T150000Z');
    expect(ics).toContain('DTSTAMP:20261201T000000Z');
  });

  it('escapes commas and semicolons in text', () => {
    const unfolded = ics.replace(/\r\n /g, '');
    expect(unfolded).toContain('SUMMARY:说唱专场\\; 巡演\\, 上海站');
  });

  it('folds lines to at most 75 octets', () => {
    const long = buildShowIcs({ ...show, title: '很长的演出名字'.repeat(12) });
    for (const line of long.split('\r\n')) {
      expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75);
    }
    expect(long.replace(/\r\n /g, '')).toContain(`SUMMARY:${'很长的演出名字'.repeat(12)}`);
  });
});
