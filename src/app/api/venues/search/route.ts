import { NextRequest, NextResponse } from 'next/server';
import { and, asc, eq, or, sql, type SQL } from 'drizzle-orm';
import { getDb, isDatabaseConfigured } from '@/db';
import { venues } from '@/db/schema';
import { normalizeCityFilter } from '@/lib/events/query';
import type { VenueSearchItem } from '@/lib/events/types';

export async function GET(
  request: NextRequest,
): Promise<NextResponse<{ venues: VenueSearchItem[] }>> {
  const q = request.nextUrl.searchParams.get('q')?.trim() ?? '';
  const cityZh = normalizeCityFilter(request.nextUrl.searchParams.get('city') ?? undefined);

  if (!isDatabaseConfigured()) {
    return NextResponse.json({ venues: [] });
  }

  const conditions: SQL[] = [];
  if (cityZh) {
    conditions.push(eq(venues.cityZh, cityZh));
  }
  if (q) {
    const pattern = `%${q}%`;
    conditions.push(
      or(
        sql`${venues.nameZh} ILIKE ${pattern}`,
        sql`${venues.nameEn} ILIKE ${pattern}`,
        sql`${venues.address} ILIKE ${pattern}`,
      )!,
    );
  }

  const db = getDb();
  const rows = await db
    .select({
      id: venues.id,
      nameZh: venues.nameZh,
      cityZh: venues.cityZh,
      cityEn: venues.cityEn,
      address: venues.address,
      lng: venues.lng,
      lat: venues.lat,
      coordPrecision: venues.coordPrecision,
    })
    .from(venues)
    .where(conditions.length > 0 ? and(...conditions) : undefined)
    .orderBy(
      sql`CASE ${venues.coordPrecision} WHEN 'venue_exact' THEN 0 WHEN 'address_geocode' THEN 1 ELSE 2 END`,
      asc(venues.nameZh),
    )
    .limit(10);

  return NextResponse.json({ venues: rows });
}
