import { asc, eq } from 'drizzle-orm';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getDb, isDatabaseConfigured } from '@/db';
import { feedSources } from '@/db/schema';
import { requireAdmin } from '@/lib/admin/auth';

const createFeedSchema = z.object({
  name: z.string().trim().min(2).max(120),
  routePath: z
    .string()
    .trim()
    .startsWith('/showstart/')
    .max(200),
  cityHintZh: z.string().trim().max(40).optional().nullable(),
  trustedHipHop: z.boolean().default(true),
});

const patchFeedSchema = z.object({
  id: z.string().uuid(),
  enabled: z.boolean(),
});

export async function GET(): Promise<NextResponse> {
  const unauth = await requireAdmin();
  if (unauth) return unauth;

  if (!isDatabaseConfigured()) {
    return NextResponse.json({ feeds: [] });
  }

  const db = getDb();
  const feeds = await db.select().from(feedSources).orderBy(asc(feedSources.name));
  return NextResponse.json({ feeds });
}

export async function POST(request: NextRequest): Promise<NextResponse> {
  const unauth = await requireAdmin();
  if (unauth) return unauth;

  if (!isDatabaseConfigured()) {
    return NextResponse.json({ error: 'DATABASE_NOT_CONFIGURED' }, { status: 503 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'INVALID_JSON' }, { status: 400 });
  }

  const parsed = createFeedSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'INVALID_FEED_INPUT' }, { status: 400 });
  }

  const db = getDb();
  const [feed] = await db
    .insert(feedSources)
    .values({
      name: parsed.data.name,
      routePath: parsed.data.routePath,
      cityHintZh: parsed.data.cityHintZh || null,
      trustedHipHop: parsed.data.trustedHipHop,
      enabled: true,
    })
    .returning();

  return NextResponse.json({ feed }, { status: 201 });
}

export async function PATCH(request: NextRequest): Promise<NextResponse> {
  const unauth = await requireAdmin();
  if (unauth) return unauth;

  if (!isDatabaseConfigured()) {
    return NextResponse.json({ error: 'DATABASE_NOT_CONFIGURED' }, { status: 503 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'INVALID_JSON' }, { status: 400 });
  }

  const parsed = patchFeedSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'INVALID_FEED_INPUT' }, { status: 400 });
  }

  const db = getDb();
  const [updated] = await db
    .update(feedSources)
    .set({ enabled: parsed.data.enabled, updatedAt: new Date() })
    .where(eq(feedSources.id, parsed.data.id))
    .returning();

  if (!updated) {
    return NextResponse.json({ error: 'FEED_NOT_FOUND' }, { status: 404 });
  }

  return NextResponse.json({ feed: updated });
}
