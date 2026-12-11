import { and, asc, desc, eq, ne, sql } from 'drizzle-orm';
import { getDb, isDatabaseConfigured } from '@/db';
import { events } from '@/db/schema';
import type { CityCountItem, EventListItem } from './types';

export function toEventListItem(row: typeof events.$inferSelect): EventListItem {
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    titleEn: row.titleEn,
    artists: row.artists,
    eventType: row.eventType,
    status: row.status,
    startTime: row.startTime.toISOString(),
    endTime: row.endTime ? row.endTime.toISOString() : null,
    cityZh: row.cityZh,
    cityEn: row.cityEn,
    venueId: row.venueId,
    venueName: row.venueNameSnapshot,
    address: row.addressSnapshot,
    lng: row.lng,
    lat: row.lat,
    coordPrecision: row.coordPrecision,
    priceMin: row.priceMin,
    priceMax: row.priceMax,
    posterUrl: row.posterUrl,
    description: row.description,
    source: row.source,
    sourcePlatform: row.sourcePlatform,
    ticketUrl: row.ticketUrl,
    lastSeenAt: row.lastSeenAt.toISOString(),
  };
}

const upcoming = () => and(eq(events.isPublished, true), ne(events.status, 'past'));

/** Published, not-yet-past shows, soonest first; optionally in one city. */
export async function listUpcomingShows(options: { cityZh?: string; limit?: number } = {}): Promise<EventListItem[]> {
  if (!isDatabaseConfigured()) return [];
  const where = options.cityZh ? and(upcoming(), eq(events.cityZh, options.cityZh)) : upcoming();
  const rows = await getDb()
    .select()
    .from(events)
    .where(where)
    .orderBy(asc(events.startTime))
    .limit(options.limit ?? 500);
  return rows.map(toEventListItem);
}

/** Upcoming show counts per city, busiest first. */
export async function listCityCounts(): Promise<CityCountItem[]> {
  if (!isDatabaseConfigured()) return [];
  return getDb()
    .select({ cityZh: events.cityZh, cityEn: events.cityEn, count: sql<number>`count(*)::int` })
    .from(events)
    .where(upcoming())
    .groupBy(events.cityZh, events.cityEn)
    .orderBy(desc(sql`count(*)`));
}

/** One published show, with other upcoming shows at its venue and in its city. */
export async function getShowBySlug(slug: string): Promise<{
  show: EventListItem;
  atVenue: EventListItem[];
  inCity: EventListItem[];
} | null> {
  if (!isDatabaseConfigured()) return null;
  const db = getDb();
  const found = await db
    .select()
    .from(events)
    .where(and(eq(events.slug, slug), eq(events.isPublished, true)))
    .limit(1);
  const row = found[0];
  if (!row) return null;

  const [atVenue, inCity] = await Promise.all([
    db
      .select()
      .from(events)
      .where(and(upcoming(), eq(events.venueId, row.venueId), ne(events.id, row.id)))
      .orderBy(asc(events.startTime))
      .limit(6),
    db
      .select()
      .from(events)
      .where(and(upcoming(), eq(events.cityZh, row.cityZh), ne(events.venueId, row.venueId)))
      .orderBy(asc(events.startTime))
      .limit(8),
  ]);
  return { show: toEventListItem(row), atVenue: atVenue.map(toEventListItem), inCity: inCity.map(toEventListItem) };
}
