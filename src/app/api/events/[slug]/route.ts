import { NextRequest, NextResponse } from 'next/server';
import { and, asc, eq, ne } from 'drizzle-orm';
import { getDb, isDatabaseConfigured } from '@/db';
import { events } from '@/db/schema';
import { markHot } from '@/lib/events/hot-server';
import type { EventDetailResponse, EventListItem } from '@/lib/events/types';

function toEventListItem(row: typeof events.$inferSelect): EventListItem {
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

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ slug: string }> },
): Promise<NextResponse<EventDetailResponse | { error: string }>> {
  if (!isDatabaseConfigured()) {
    return NextResponse.json({ error: 'DATABASE_NOT_CONFIGURED' }, { status: 503 });
  }

  const { slug } = await context.params;
  const db = getDb();

  const found = await db
    .select()
    .from(events)
    .where(and(eq(events.slug, slug), eq(events.isPublished, true)))
    .limit(1);

  if (found.length === 0) {
    return NextResponse.json({ error: 'EVENT_NOT_FOUND' }, { status: 404 });
  }

  const row = found[0];
  const related = await db
    .select()
    .from(events)
    .where(
      and(
        eq(events.venueId, row.venueId),
        eq(events.isPublished, true),
        ne(events.id, row.id),
        ne(events.status, 'past'),
      ),
    )
    .orderBy(asc(events.startTime))
    .limit(5);

  const [event, ...relatedAtVenue] = await markHot([toEventListItem(row), ...related.map(toEventListItem)]);
  return NextResponse.json({ event, relatedAtVenue });
}
