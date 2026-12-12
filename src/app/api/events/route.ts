import { NextRequest, NextResponse } from 'next/server';
import { isDatabaseConfigured } from '@/db';
import { cachedEventsSnapshot, emptyEventsResponse } from '@/lib/events/load-initial';
import { eventsQuerySchema } from '@/lib/events/query';
import type { EventsApiResponse } from '@/lib/events/types';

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

  // Same key for the same filters in any order ('' is the unfiltered catalog)
  const cacheKey = new URLSearchParams(
    [...request.nextUrl.searchParams.entries()].sort(([a], [b]) => a.localeCompare(b)),
  ).toString();
  return cachedJson(await cachedEventsSnapshot(parsed.data, cacheKey));
}
