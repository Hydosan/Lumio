import crypto from 'crypto';
import { metric } from '@vercel/functions';
import { and, eq, gt, sql } from 'drizzle-orm';
import { NextRequest, NextResponse } from 'next/server';
import { getDb, isDatabaseConfigured } from '@/db';
import { eventSubmissions } from '@/db/schema';
import { parseSubmissionPayload } from '@/lib/submissions/schema';

function hashIp(request: NextRequest): string {
  const forwarded = request.headers.get('x-forwarded-for') ?? 'unknown';
  const ip = forwarded.split(',')[0]?.trim() || 'unknown';
  return crypto.createHash('sha256').update(ip).digest('hex').slice(0, 32);
}

export async function POST(request: NextRequest): Promise<NextResponse> {
  if (!isDatabaseConfigured()) {
    return NextResponse.json({ error: 'DATABASE_NOT_CONFIGURED' }, { status: 503 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'INVALID_JSON' }, { status: 400 });
  }

  const parsed = parseSubmissionPayload(body);
  if (!parsed.ok) {
    return NextResponse.json({ error: parsed.error }, { status: 400 });
  }

  const db = getDb();
  const ipHash = hashIp(request);
  const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000);

  const recentCountRows = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(eventSubmissions)
    .where(and(eq(eventSubmissions.ipHash, ipHash), gt(eventSubmissions.createdAt, oneHourAgo)));

  if ((recentCountRows[0]?.count ?? 0) >= 10) {
    return NextResponse.json({ error: 'RATE_LIMITED' }, { status: 429 });
  }

  const [created] = await db
    .insert(eventSubmissions)
    .values({
      title: parsed.data.title,
      artists: parsed.data.artists,
      eventType: parsed.data.eventType,
      startTime: parsed.data.startTime,
      cityZh: parsed.data.cityZh,
      venueName: parsed.data.venueName,
      address: parsed.data.address,
      priceMin: parsed.data.priceMin,
      priceMax: parsed.data.priceMax,
      sourcePlatform: parsed.data.sourcePlatform,
      ticketUrl: parsed.data.ticketUrl,
      posterUrl: parsed.data.posterUrl,
      notes: parsed.data.notes,
      status: 'pending',
      ipHash,
    })
    .returning({ id: eventSubmissions.id, status: eventSubmissions.status });

  metric('submission.created', 1, { platform: parsed.data.sourcePlatform });

  return NextResponse.json(
    { id: created.id, status: created.status },
    { status: 201 },
  );
}
