import { NextResponse } from 'next/server';
import { getDb, isDatabaseConfigured } from '@/db';
import { requireAdmin } from '@/lib/admin/auth';
import { getMapboxUsageSummary, summarizeMapboxUsage } from '@/lib/mapbox/usage';

export async function GET(): Promise<NextResponse> {
  const unauth = await requireAdmin();
  if (unauth) return unauth;

  const tokenConfigured = Boolean(process.env.NEXT_PUBLIC_MAPBOX_ACCESS_TOKEN?.trim());

  if (!isDatabaseConfigured()) {
    return NextResponse.json({
      usage: summarizeMapboxUsage([], new Date()),
      tokenConfigured,
      databaseConfigured: false,
    });
  }

  try {
    const usage = await getMapboxUsageSummary(getDb());
    return NextResponse.json({ usage, tokenConfigured, databaseConfigured: true });
  } catch (err) {
    console.error('[admin/mapbox-usage] query failed', err);
    return NextResponse.json({ error: 'USAGE_QUERY_FAILED' }, { status: 500 });
  }
}
