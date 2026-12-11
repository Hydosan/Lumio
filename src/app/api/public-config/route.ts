import { NextResponse } from 'next/server';

/**
 * Public, browser-safe runtime config. Lets the Mapbox token be set as a
 * Worker variable/secret on Cloudflare instead of being baked in at build time.
 */
export async function GET() {
  return NextResponse.json(
    { mapboxToken: process.env.NEXT_PUBLIC_MAPBOX_ACCESS_TOKEN?.trim() ?? '' },
    { headers: { 'Cache-Control': 'public, max-age=300' } },
  );
}
