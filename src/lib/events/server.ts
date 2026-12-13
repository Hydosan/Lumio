import { and, asc, desc, eq, gte, lte, ne, or, sql, type SQL } from 'drizzle-orm';
import { getDb, isDatabaseConfigured } from '@/db';
import { events } from '@/db/schema';
import { computeCstDateWindow, PRICE_PRESETS, type DatePreset, type EventTypeFilter, type PricePreset } from './query';
import { markHot } from './hot-server';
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
  return markHot(rows.map(toEventListItem));
}

/** Same price steps as the map's filter. */
export const PRICE_FILTERS = PRICE_PRESETS;
export type PriceFilter = PricePreset;

export interface ShowFilters {
  cityZh?: string | null;
  type?: EventTypeFilter;
  date?: DatePreset;
  price?: PriceFilter;
  q?: string;
}

/** Upcoming shows narrowed by the /shows page filters, soonest first. */
export async function listFilteredShows(filters: ShowFilters): Promise<EventListItem[]> {
  if (!isDatabaseConfigured()) return [];
  const conditions: SQL[] = [upcoming()!];
  if (filters.cityZh) conditions.push(eq(events.cityZh, filters.cityZh));
  if (filters.type && filters.type !== 'all') conditions.push(eq(events.eventType, filters.type));
  if (filters.date && filters.date !== 'all') {
    const { from, to } = computeCstDateWindow(filters.date);
    if (from) conditions.push(gte(events.startTime, from));
    if (to) conditions.push(lte(events.startTime, to));
  }
  const lowest = sql`coalesce(${events.priceMin}, ${events.priceMax})`;
  if (filters.price === 'free') conditions.push(sql`${lowest} = 0`);
  else if (filters.price && filters.price !== 'all') conditions.push(sql`${lowest} <= ${Number(filters.price)}`);
  const q = filters.q?.trim().slice(0, 120);
  if (q) {
    const pattern = `%${q}%`;
    conditions.push(
      or(
        sql`${events.title} ILIKE ${pattern}`,
        sql`${events.venueNameSnapshot} ILIKE ${pattern}`,
        sql`CAST(${events.artists} AS TEXT) ILIKE ${pattern}`,
      )!,
    );
  }
  const rows = await getDb()
    .select()
    .from(events)
    .where(and(...conditions))
    .orderBy(asc(events.startTime))
    .limit(500);
  return markHot(rows.map(toEventListItem));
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
  const [show, ...rest] = await markHot([toEventListItem(row), ...atVenue.map(toEventListItem), ...inCity.map(toEventListItem)]);
  return { show, atVenue: rest.slice(0, atVenue.length), inCity: rest.slice(atVenue.length) };
}
