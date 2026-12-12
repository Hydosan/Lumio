import { NextRequest, NextResponse } from 'next/server';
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
import { events, syncRuns } from '@/db/schema';
import {
  computeCstDateWindow,
  eventsQuerySchema,
  normalizeCityFilter,
  parseBbox,
  parseCstDateBound,
} from '@/lib/events/query';
import type { EventListItem, EventsApiResponse } from '@/lib/events/types';

// Shows change only when a sync runs (a few times a day), so identical queries
// within half a minute are answered from this isolate's memory instead of
// another round trip to the database.
const CACHE_TTL_MS = 30_000;
const CACHE_MAX = 64;
const responseCache = new Map<string, { at: number; body: EventsApiResponse }>();

function cachedJson(body: EventsApiResponse): NextResponse<EventsApiResponse> {
  return NextResponse.json(body, {
    headers: { 'cache-control': 'public, max-age=30, stale-while-revalidate=60' },
  });
}

export async function GET(request: NextRequest): Promise<NextResponse<EventsApiResponse>> {
  const rawParams = Object.fromEntries(request.nextUrl.searchParams.entries());

  if (!isDatabaseConfigured()) {
    return NextResponse.json(
      {
        error: 'DATABASE_NOT_CONFIGURED',
        events: [],
        meta: {
          total: 0,
          lastSyncedAt: null,
          lastSyncStatus: null,
          cityCounts: [],
          dbConfigured: false,
        },
      },
      { status: 503 },
    );
  }

  const parsed = eventsQuerySchema.safeParse(rawParams);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: 'INVALID_QUERY_PARAMS',
        events: [],
        meta: {
          total: 0,
          lastSyncedAt: null,
          lastSyncStatus: null,
          cityCounts: [],
          dbConfigured: true,
        },
      },
      { status: 400 },
    );
  }

  const q = parsed.data;
  const cacheKey = new URLSearchParams(
    [...request.nextUrl.searchParams.entries()].sort(([a], [b]) => a.localeCompare(b)),
  ).toString();
  const hit = responseCache.get(cacheKey);
  if (hit && Date.now() - hit.at < CACHE_TTL_MS) {
    return cachedJson(hit.body);
  }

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

  const items: EventListItem[] = rows.map((row) => ({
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
  }));

  const latestSyncRow = latestSync[0];
  const lastSyncedAt = latestSyncRow?.finishedAt
    ? latestSyncRow.finishedAt.toISOString()
    : latestSyncRow?.startedAt
      ? latestSyncRow.startedAt.toISOString()
      : null;

  const body: EventsApiResponse = {
    events: items,
    meta: {
      total: items.length,
      lastSyncedAt,
      lastSyncStatus: latestSyncRow?.status ?? null,
      cityCounts: cityCountRows,
      dbConfigured: true,
    },
  };
  if (responseCache.size >= CACHE_MAX) {
    const oldest = responseCache.keys().next().value;
    if (oldest !== undefined) responseCache.delete(oldest);
  }
  responseCache.set(cacheKey, { at: Date.now(), body });
  return cachedJson(body);
}
