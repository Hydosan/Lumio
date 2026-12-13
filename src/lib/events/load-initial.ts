import {
  and,
  asc,
  desc,
  eq,
  gte,
  inArray,
  lte,
  ne,
  or,
  sql,
  type SQL,
} from 'drizzle-orm';
import { getDb, isDatabaseConfigured } from '@/db';
import { events, syncRuns, type EventRow } from '@/db/schema';
import {
  computeCstDateWindow,
  eventsQuerySchema,
  normalizeCityFilter,
  parseBbox,
  parseCstDateBound,
} from '@/lib/events/query';
import { markHot } from '@/lib/events/hot-server';
import type { EventListItem, EventsApiResponse } from '@/lib/events/types';
import { z } from 'zod';

export type EventsQuery = z.infer<typeof eventsQuerySchema>;

export function emptyEventsResponse(dbConfigured: boolean, error?: string): EventsApiResponse {
  return {
    ...(error ? { error } : {}),
    events: [],
    meta: {
      total: 0,
      lastSyncedAt: null,
      lastSyncStatus: null,
      cityCounts: [],
      dbConfigured,
    },
  };
}

export function mapEventRowToListItem(row: EventRow): EventListItem {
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

export async function queryEventsSnapshot(q: EventsQuery): Promise<EventsApiResponse> {
  const db = getDb();

  const conditions: SQL[] = [eq(events.isPublished, true)];
  if (!q.includePast) {
    conditions.push(ne(events.status, 'past'));
  }

  const cityZh = normalizeCityFilter(q.city);
  if (cityZh) {
    conditions.push(eq(events.cityZh, cityZh));
  }

  if (q.type !== 'all') {
    conditions.push(eq(events.eventType, q.type));
  }

  // Shows listing only a top price are judged by that price
  const lowestPrice = sql`coalesce(${events.priceMin}, ${events.priceMax})`;
  if (q.price === 'free') {
    conditions.push(sql`${lowestPrice} = 0`);
  } else if (q.price === '150') {
    conditions.push(sql`${lowestPrice} <= 150`);
  } else if (q.price === '300') {
    conditions.push(sql`${lowestPrice} <= 300`);
  }

  const hasCustomRange = Boolean(q.from || q.to);
  const dateWindow = hasCustomRange ? { from: null, to: null } : computeCstDateWindow(q.date);
  const fromDate = parseCstDateBound(q.from, 'start') ?? dateWindow.from;
  const toDate = parseCstDateBound(q.to, 'end') ?? dateWindow.to;

  if (fromDate) {
    conditions.push(gte(events.startTime, fromDate));
  }
  if (toDate) {
    conditions.push(lte(events.startTime, toDate));
  }

  const bbox = parseBbox(q.bbox);
  if (bbox) {
    conditions.push(gte(events.lng, bbox.minLng));
    conditions.push(lte(events.lng, bbox.maxLng));
    conditions.push(gte(events.lat, bbox.minLat));
    conditions.push(lte(events.lat, bbox.maxLat));
  }

  if (q.q) {
    const pattern = `%${q.q}%`;
    conditions.push(
      or(
        sql`${events.title} ILIKE ${pattern}`,
        sql`${events.venueNameSnapshot} ILIKE ${pattern}`,
        sql`${events.cityZh} ILIKE ${pattern}`,
        sql`${events.cityEn} ILIKE ${pattern}`,
        sql`CAST(${events.artists} AS TEXT) ILIKE ${pattern}`,
      )!,
    );
  }

  const [rows, latestSync, cityCountRows] = await Promise.all([
    db
      .select()
      .from(events)
      .where(and(...conditions))
      .orderBy(asc(events.startTime))
      .limit(500),
    db
      .select({
        finishedAt: syncRuns.finishedAt,
        startedAt: syncRuns.startedAt,
        status: syncRuns.status,
      })
      .from(syncRuns)
      .where(inArray(syncRuns.status, ['success', 'partial']))
      .orderBy(desc(syncRuns.startedAt))
      .limit(1),
    db
      .select({
        cityZh: events.cityZh,
        cityEn: events.cityEn,
        count: sql<number>`count(*)::int`,
      })
      .from(events)
      .where(and(eq(events.isPublished, true), ne(events.status, 'past')))
      .groupBy(events.cityZh, events.cityEn)
      .orderBy(desc(sql`count(*)`)),
  ]);

  const items = await markHot(rows.map(mapEventRowToListItem));
  const latestSyncRow = latestSync[0];
  const lastSyncedAt = latestSyncRow?.finishedAt
    ? latestSyncRow.finishedAt.toISOString()
    : latestSyncRow?.startedAt
      ? latestSyncRow.startedAt.toISOString()
      : null;

  return {
    events: items,
    meta: {
      total: items.length,
      lastSyncedAt,
      lastSyncStatus: latestSyncRow?.status ?? null,
      cityCounts: cityCountRows,
      dbConfigured: true,
    },
  };
}

// Shows change only when a sync runs (a few times a day), so identical queries
// within half a minute are answered from this isolate's memory instead of
// another round trip to the database. Shared by the API and the home page.
const CACHE_TTL_MS = 30_000;
const CACHE_MAX = 64;
const snapshotCache = new Map<string, { at: number; body: EventsApiResponse }>();

/** `queryEventsSnapshot`, cached for 30 seconds per `cacheKey`. */
export async function cachedEventsSnapshot(q: EventsQuery, cacheKey: string): Promise<EventsApiResponse> {
  const hit = snapshotCache.get(cacheKey);
  if (hit && Date.now() - hit.at < CACHE_TTL_MS) return hit.body;
  const body = await queryEventsSnapshot(q);
  if (snapshotCache.size >= CACHE_MAX) {
    const oldest = snapshotCache.keys().next().value;
    if (oldest !== undefined) snapshotCache.delete(oldest);
  }
  snapshotCache.set(cacheKey, { at: Date.now(), body });
  return body;
}

/**
 * Loads the initial unfiltered catalog on the server so SSR renders real pins and shows
 * without an empty loading flash. Gracefully degrades if the DB is unavailable.
 */
export async function loadInitialEventsSnapshot(): Promise<EventsApiResponse | undefined> {
  if (!isDatabaseConfigured()) {
    return emptyEventsResponse(false, 'DATABASE_NOT_CONFIGURED');
  }
  try {
    return await cachedEventsSnapshot(eventsQuerySchema.parse({}), '');
  } catch (error) {
    console.warn('[SSR] Failed to preload events snapshot:', error);
    return undefined;
  }
}
