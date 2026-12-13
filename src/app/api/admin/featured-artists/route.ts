import { asc, eq, sql } from 'drizzle-orm';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getDb, isDatabaseConfigured } from '@/db';
import { featuredArtists } from '@/db/schema';
import { requireAdmin } from '@/lib/admin/auth';
import { clearHotArtistsCache, getHotArtists } from '@/lib/events/hot-server';

const addSchema = z.object({ name: z.string().trim().min(1).max(80) });
const removeSchema = z.object({ id: z.string().uuid() });

/** The featured list, plus the full hot list it currently produces. */
export async function GET(): Promise<NextResponse> {
  const unauth = await requireAdmin();
  if (unauth) return unauth;
  if (!isDatabaseConfigured()) return NextResponse.json({ featured: [], hot: [] });

  clearHotArtistsCache();
  const [featured, hot] = await Promise.all([
    getDb().select().from(featuredArtists).orderBy(asc(featuredArtists.name)),
    getHotArtists(),
  ]);
  return NextResponse.json({ featured, hot: hot.names });
}

export async function POST(request: NextRequest): Promise<NextResponse> {
  const unauth = await requireAdmin();
  if (unauth) return unauth;
  if (!isDatabaseConfigured()) return NextResponse.json({ error: 'DATABASE_NOT_CONFIGURED' }, { status: 503 });

  const parsed = addSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'INVALID_NAME' }, { status: 400 });

  const db = getDb();
  const name = parsed.data.name.replace(/\s+/g, ' ');
  const existing = await db
    .select({ id: featuredArtists.id })
    .from(featuredArtists)
    .where(sql`lower(${featuredArtists.name}) = lower(${name})`)
    .limit(1);
  if (existing.length > 0) return NextResponse.json({ error: 'ALREADY_FEATURED' }, { status: 409 });

  const [row] = await db.insert(featuredArtists).values({ name }).returning();
  clearHotArtistsCache();
  return NextResponse.json({ featured: row }, { status: 201 });
}

export async function DELETE(request: NextRequest): Promise<NextResponse> {
  const unauth = await requireAdmin();
  if (unauth) return unauth;
  if (!isDatabaseConfigured()) return NextResponse.json({ error: 'DATABASE_NOT_CONFIGURED' }, { status: 503 });

  const parsed = removeSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'INVALID_ID' }, { status: 400 });

  const deleted = await getDb().delete(featuredArtists).where(eq(featuredArtists.id, parsed.data.id)).returning({ id: featuredArtists.id });
  if (deleted.length === 0) return NextResponse.json({ error: 'NOT_FOUND' }, { status: 404 });
  clearHotArtistsCache();
  return NextResponse.json({ ok: true });
}
