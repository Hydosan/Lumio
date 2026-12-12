import { NextRequest, NextResponse } from 'next/server';
import { getDb, isDatabaseConfigured } from '@/db';
import { isSameOriginRequest, recordMapLoad } from '@/lib/mapbox/usage';

/** Beacon from MapboxCanvas each time a Mapbox map is initialised. */
export async function POST(request: NextRequest): Promise<NextResponse> {
  if (!isSameOriginRequest(request.headers, request.nextUrl.host)) {
    return new NextResponse(null, { status: 403 });
  }
  if (!isDatabaseConfigured()) {
    return new NextResponse(null, { status: 204 });
  }
  try {
    await recordMapLoad(getDb());
  } catch (err) {
    console.error('[telemetry/map-load] failed to record', err);
    return new NextResponse(null, { status: 500 });
  }
  return new NextResponse(null, { status: 204 });
}
