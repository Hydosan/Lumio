import { and, eq, ne } from 'drizzle-orm';
import { getDb, isDatabaseConfigured } from '@/db';
import { events, featuredArtists } from '@/db/schema';
import { rankHotArtists, withHot, type HotArtists } from './hot';
import type { EventListItem } from './types';

/**
 * The hot-artist list, worked out from all upcoming shows and the featured
 * list. Shows only change when a sync runs, so it is kept for five minutes
 * per isolate; an admin change shows up within that time.
 */
const TTL_MS = 5 * 60_000;
let cache: { at: number; value: Promise<HotArtists> } | null = null;
const EMPTY: HotArtists = { keys: new Set(), names: [] };

async function loadHotArtists(): Promise<HotArtists> {
  const db = getDb();
  const [shows, featured] = await Promise.all([
    db
      .select({
        title: events.title,
        artists: events.artists,
        cityZh: events.cityZh,
        priceMin: events.priceMin,
        priceMax: events.priceMax,
      })
      .from(events)
      .where(and(eq(events.isPublished, true), ne(events.status, 'past'))),
    db.select({ name: featuredArtists.name }).from(featuredArtists),
  ]);
  return rankHotArtists(shows, featured.map((f) => f.name));
}

export async function getHotArtists(): Promise<HotArtists> {
  if (!isDatabaseConfigured()) return EMPTY;
  if (cache && Date.now() - cache.at < TTL_MS) return cache.value;
  const value = loadHotArtists().catch((error) => {
    console.warn('[hot] Could not work out hot artists:', error);
    cache = null;
    return EMPTY;
  });
  cache = { at: Date.now(), value };
  return value;
}

/** Forget the cached list (after an admin edit in this isolate). */
export function clearHotArtistsCache(): void {
  cache = null;
}

/** Adds `hotArtist` to each show. */
export async function markHot<T extends EventListItem>(shows: T[]): Promise<T[]> {
  if (shows.length === 0) return shows;
  return withHot(shows, await getHotArtists());
}
