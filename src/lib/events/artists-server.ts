import { isBrandName } from './display';
import { listUpcomingShows } from './server';
import type { EventListItem } from './types';

export interface ArtistSummary {
  name: string;
  shows: number;
  cities: number;
  nextStart: string;
  hot: boolean;
  posterUrl: string | null;
}

const norm = (name: string) => name.replace(/\s+/g, ' ').trim();

function summarize(all: EventListItem[]): Map<string, { name: string; shows: EventListItem[] }> {
  const byKey = new Map<string, { name: string; shows: EventListItem[] }>();
  for (const show of all) {
    const seen = new Set<string>();
    for (const raw of show.artists) {
      const name = norm(raw);
      const key = name.toLowerCase();
      if (!name || seen.has(key)) continue;
      seen.add(key);
      const entry = byKey.get(key) ?? { name, shows: [] };
      entry.shows.push(show);
      byKey.set(key, entry);
    }
  }
  return byKey;
}

/** Artists with upcoming shows: the hot ones, and everyone playing two or more dates. */
export async function listTouringArtists(): Promise<{ hot: ArtistSummary[]; touring: ArtistSummary[] }> {
  const all = await listUpcomingShows();
  const summaries: ArtistSummary[] = [];
  for (const { name, shows } of summarize(all).values()) {
    if (isBrandName(name)) continue;
    const key = name.toLowerCase();
    summaries.push({
      name,
      shows: shows.length,
      cities: new Set(shows.map((s) => s.cityZh)).size,
      nextStart: shows[0].startTime,
      hot: shows.some((s) => s.hotArtist && norm(s.hotArtist).toLowerCase() === key),
      posterUrl: shows.find((s) => s.posterUrl)?.posterUrl ?? null,
    });
  }
  const byBusiest = (a: ArtistSummary, b: ArtistSummary) =>
    b.cities - a.cities || b.shows - a.shows || a.nextStart.localeCompare(b.nextStart);
  return {
    hot: summaries.filter((a) => a.hot).sort(byBusiest),
    touring: summaries.filter((a) => !a.hot && a.shows >= 2).sort(byBusiest),
  };
}

/** One artist's upcoming dates, soonest first (null when they have none). */
export async function getArtistTour(name: string): Promise<{ name: string; shows: EventListItem[]; hot: boolean } | null> {
  const key = norm(name).toLowerCase();
  if (!key) return null;
  const entry = summarize(await listUpcomingShows()).get(key);
  if (!entry) return null;
  return {
    name: entry.name,
    shows: entry.shows,
    hot: entry.shows.some((s) => s.hotArtist && norm(s.hotArtist).toLowerCase() === key),
  };
}
