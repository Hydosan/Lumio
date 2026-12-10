import { desc, eq } from 'drizzle-orm';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getDb, isDatabaseConfigured } from '@/db';
import { eventSubmissions, events } from '@/db/schema';
import { requireAdmin } from '@/lib/admin/auth';
import { resolveVenueLocation } from '@/lib/amap/geocode';
import { buildDedupeKey, buildEventSlug } from '@/lib/ingestion/dedupe';
import { findDuplicateEventInDb } from '@/lib/ingestion/duplicate-check';

const patchSubmissionSchema = z.object({
  id: z.string().uuid(),
  action: z.enum(['approve', 'reject']),
  reviewerNote: z.string().trim().max(300).optional(),
  overrides: z
    .object({
      title: z.string().trim().min(2).max(140).optional(),
      cityZh: z.string().trim().min(1).max(40).optional(),
      venueName: z.string().trim().min(2).max(120).optional(),
      address: z.string().trim().max(200).optional(),
    })
    .optional(),
});

export async function GET(): Promise<NextResponse> {
  const unauth = await requireAdmin();
  if (unauth) return unauth;

  if (!isDatabaseConfigured()) {
    return NextResponse.json({ submissions: [] });
  }

  const db = getDb();
  const rows = await db
    .select()
    .from(eventSubmissions)
    .orderBy(desc(eventSubmissions.createdAt))
    .limit(50);

  return NextResponse.json({ submissions: rows });
}

export async function PATCH(request: NextRequest): Promise<NextResponse> {
  const unauth = await requireAdmin();
  if (unauth) return unauth;

  if (!isDatabaseConfigured()) {
    return NextResponse.json({ error: 'DATABASE_NOT_CONFIGURED' }, { status: 503 });
  }

  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return NextResponse.json({ error: 'INVALID_JSON' }, { status: 400 });
  }

  const parsed = patchSubmissionSchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json({ error: 'INVALID_INPUT' }, { status: 400 });
  }

  const { id, action, reviewerNote, overrides } = parsed.data;
  const db = getDb();

  const existing = await db
    .select()
    .from(eventSubmissions)
    .where(eq(eventSubmissions.id, id))
    .limit(1);

  if (existing.length === 0) {
    return NextResponse.json({ error: 'SUBMISSION_NOT_FOUND' }, { status: 404 });
  }

  const sub = existing[0];
  if (sub.status !== 'pending') {
    return NextResponse.json({ error: 'ALREADY_REVIEWED' }, { status: 409 });
  }

  if (action === 'reject') {
    const [updated] = await db
      .update(eventSubmissions)
      .set({
        status: 'rejected',
        reviewerNote: reviewerNote ?? null,
        reviewedAt: new Date(),
      })
      .where(eq(eventSubmissions.id, id))
      .returning();

    return NextResponse.json({ submission: updated });
  }

  // Approve & publish: geocode venue via 3-tier Amap pipeline and insert/merge into events
  const finalTitle = overrides?.title ?? sub.title;
  const finalCity = overrides?.cityZh ?? sub.cityZh;
  const finalVenue = overrides?.venueName ?? sub.venueName;
  const finalAddress = overrides?.address ?? sub.address;

  const venueTypeHint =
    sub.eventType === 'festival' ? 'outdoor' : sub.eventType === 'concert' ? 'arena' : 'livehouse';

  const venue = await resolveVenueLocation({
    venueName: finalVenue,
    cityZh: finalCity,
    address: finalAddress,
    venueTypeHint,
  });

  const dedupeKey = buildDedupeKey({
    cityZh: venue.cityZh,
    startTime: sub.startTime,
    venueName: venue.venueName,
    title: finalTitle,
  });

  const slug = buildEventSlug({
    title: finalTitle,
    cityEn: venue.cityEn,
    dedupeKey,
  });

  const existingEvent = await db
    .select()
    .from(events)
    .where(eq(events.dedupeKey, dedupeKey))
    .limit(1);

  const fuzzyMatch =
    existingEvent.length === 0
      ? await findDuplicateEventInDb({
          title: finalTitle,
          artists: sub.artists,
          startTime: sub.startTime,
          endTime: sub.endTime,
          cityZh: venue.cityZh,
          venueId: venue.venueId,
          venueName: venue.venueName,
          lng: venue.lng,
          lat: venue.lat,
          coordPrecision: venue.coordPrecision,
          source: 'community',
          dedupeKey,
          posterUrl: sub.posterUrl,
          ticketUrl: sub.ticketUrl,
          priceMin: sub.priceMin,
          priceMax: sub.priceMax,
          addressSnapshot: venue.address,
          description: sub.notes,
        })
      : null;

  const matchedRow = existingEvent[0] ?? fuzzyMatch?.match ?? null;

  let publishedEventId: string;
  if (matchedRow) {
    publishedEventId = matchedRow.id;
    const mergedArtists = Array.from(new Set([...sub.artists, ...matchedRow.artists]));
    await db
      .update(events)
      .set({
        title: matchedRow.source === 'showstart_rss' ? matchedRow.title : finalTitle,
        artists: mergedArtists,
        eventType: sub.eventType,
        startTime: sub.startTime,
        endTime: sub.endTime ?? matchedRow.endTime,
        cityZh: venue.cityZh,
        cityEn: venue.cityEn,
        venueId: venue.venueId,
        venueNameSnapshot: venue.venueName,
        addressSnapshot: venue.address ?? matchedRow.addressSnapshot,
        lng: venue.lng,
        lat: venue.lat,
        coordPrecision: venue.coordPrecision,
        priceMin: sub.priceMin ?? matchedRow.priceMin,
        priceMax: sub.priceMax ?? matchedRow.priceMax,
        posterUrl: sub.posterUrl ?? matchedRow.posterUrl,
        description: sub.notes ?? matchedRow.description,
        ticketUrl: matchedRow.ticketUrl ?? sub.ticketUrl,
        isPublished: true,
        lastSeenAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(events.id, publishedEventId));
  } else {
    const [inserted] = await db
      .insert(events)
      .values({
        slug,
        title: finalTitle,
        artists: sub.artists,
        eventType: sub.eventType,
        status: sub.startTime.getTime() < Date.now() - 6 * 3600 * 1000 ? 'past' : 'upcoming',
        startTime: sub.startTime,
        endTime: sub.endTime,
        cityZh: venue.cityZh,
        cityEn: venue.cityEn,
        venueId: venue.venueId,
        venueNameSnapshot: venue.venueName,
        addressSnapshot: venue.address,
        lng: venue.lng,
        lat: venue.lat,
        coordPrecision: venue.coordPrecision,
        priceMin: sub.priceMin,
        priceMax: sub.priceMax,
        posterUrl: sub.posterUrl,
        description: sub.notes,
        source: 'community',
        sourcePlatform: sub.sourcePlatform,
        ticketUrl: sub.ticketUrl,
        dedupeKey,
        isPublished: true,
        lastSeenAt: new Date(),
      })
      .returning({ id: events.id });
    publishedEventId = inserted.id;
  }

  const [updatedSub] = await db
    .update(eventSubmissions)
    .set({
      status: 'approved',
      reviewerNote: reviewerNote ?? null,
      publishedEventId,
      reviewedAt: new Date(),
    })
    .where(eq(eventSubmissions.id, id))
    .returning();

  return NextResponse.json({
    submission: updatedSub,
    publishedEventId,
    venuePrecision: venue.coordPrecision,
  });
}
