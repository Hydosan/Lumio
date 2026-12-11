import { NextRequest, NextResponse } from 'next/server';
import { isDatabaseConfigured } from '@/db';
import { emptyEventsResponse, queryEventsSnapshot } from '@/lib/events/load-initial';
import { eventsQuerySchema } from '@/lib/events/query';
import type { EventsApiResponse } from '@/lib/events/types';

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

  const snapshot = await queryEventsSnapshot(parsed.data);
  return NextResponse.json(snapshot);
}
