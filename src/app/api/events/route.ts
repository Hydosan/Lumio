import { NextRequest, NextResponse } from 'next/server';
import { isDatabaseConfigured } from '@/db';
import { emptyEventsResponse, queryEventsSnapshot } from '@/lib/events/load-initial';
import { eventsQuerySchema } from '@/lib/events/query';
import type { EventsApiResponse } from '@/lib/events/types';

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
    return NextResponse.json(emptyEventsResponse(false, 'DATABASE_NOT_CONFIGURED'), {
      status: 503,
    });
  }

  const parsed = eventsQuerySchema.safeParse(rawParams);
  if (!parsed.success) {
    return NextResponse.json(emptyEventsResponse(true, 'INVALID_QUERY_PARAMS'), {
      status: 400,
    });
  }

  const cacheKey = new URLSearchParams(
    [...request.nextUrl.searchParams.entries()].sort(([a], [b]) => a.localeCompare(b)),
  ).toString();
  const hit = responseCache.get(cacheKey);
  if (hit && Date.now() - hit.at < CACHE_TTL_MS) {
    return cachedJson(hit.body);
  }

  const body = await queryEventsSnapshot(parsed.data);
  if (responseCache.size >= CACHE_MAX) {
    const oldest = responseCache.keys().next().value;
    if (oldest !== undefined) responseCache.delete(oldest);
  }
  responseCache.set(cacheKey, { at: Date.now(), body });
  return cachedJson(body);
}
