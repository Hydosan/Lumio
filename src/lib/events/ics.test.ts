import { describe, expect, it } from 'vitest';
import { buildEventIcsContent } from '@/lib/events/ics';
import type { EventListItem } from '@/lib/events/types';

function makeEvent(overrides: Partial<EventListItem> = {}): EventListItem {
  return {
    id: 'evt-1',
    slug: 'pharaoh-chengdu-2026',
    title: 'Pharaoh 2026 Tour, Chengdu; Stop',
    titleEn: 'Pharaoh 2026 Tour',
    artists: ['Pharaoh', '秃子2Z'],
    eventType: 'livehouse',
    status: 'upcoming',
    startTime: '2026-08-15T12:00:00.000Z',
    endTime: null,
    cityZh: '成都',
    cityEn: 'Chengdu',
    venueId: 'v-1',
    venueName: 'MAO Livehouse, Chengdu',
    address: '东郊记忆 8 号馆',
    lng: 104.122,
    lat: 30.668,
    coordPrecision: 'venue_exact',
    priceMin: 180,
    priceMax: 260,
    posterUrl: null,
    description: 'Line 1\nLine 2; Special',
    source: 'showstart_rss',
    sourcePlatform: 'showstart',
    ticketUrl: 'https://www.showstart.com/event/123',
    lastSeenAt: '2026-08-01T00:00:00.000Z',
    ...overrides,
  };
}

describe('buildEventIcsContent', () => {
  it('generates valid RFC 5545 VCALENDAR/VEVENT with escaped text and 2h fallback end', () => {
    const ics = buildEventIcsContent(makeEvent(), new Date('2026-08-01T00:00:00.000Z'));

    expect(ics).toContain('BEGIN:VCALENDAR\r\n');
    expect(ics).toContain('VERSION:2.0\r\n');
    expect(ics).toContain('BEGIN:VEVENT\r\n');
    expect(ics).toContain('UID:pharaoh-chengdu-2026@lumio.rapmap\r\n');
    expect(ics).toContain('DTSTART:20260815T120000Z\r\n');
    expect(ics).toContain('DTEND:20260815T140000Z\r\n');
    expect(ics).toContain('SUMMARY:Pharaoh 2026 Tour\\, Chengdu\\; Stop\r\n');
    expect(ics).toContain('LOCATION:成都 · MAO Livehouse\\, Chengdu · 东郊记忆 8 号馆\r\n');
    expect(ics).toContain('DESCRIPTION:Lineup: Pharaoh / 秃子2Z\\nPrice: ¥180-¥260');
    expect(ics).toContain('Line 1\\nLine 2\\; Special\r\n');
    expect(ics).toContain('URL:https://www.showstart.com/event/123\r\n');
    expect(ics.endsWith('END:VCALENDAR\r\n')).toBe(true);
  });

  it('uses explicit endTime when it is after startTime', () => {
    const ics = buildEventIcsContent(
      makeEvent({ endTime: '2026-08-15T15:30:00.000Z' }),
      new Date('2026-08-01T00:00:00.000Z'),
    );
    expect(ics).toContain('DTEND:20260815T153000Z\r\n');
  });
});
