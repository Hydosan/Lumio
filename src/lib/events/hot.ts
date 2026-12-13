import { artistKeys, isBrandName, titleNamesArtist } from './display';
import type { EventListItem } from './types';

/**
 * Which shows get the HOT tag.
 *
 * A show is hot when it features an artist who is either
 * - featured: on the list kept in the admin dashboard, or
 * - top: headlining their own tour (named in the title of a tour, solo show or
 *   concert) in at least `MIN_TOUR_CITIES` cities. Only the `TOP_LIMIT`
 *   biggest tours count, so the tag stays rare.
 *
 * Counting every artist by number of shows would crown party brands and
 * resident DJs, who appear on dozens of bills without headlining any.
 */

export const MIN_TOUR_CITIES = 3;
export const TOP_LIMIT = 10;

const TOUR_WORDS = /巡演|巡回|巡迴|tour|个人专场|个人演唱会|演唱会|专辑首唱/i;
const GUEST_TAIL = /(?:特邀)?嘉宾.*$/;

type HotInput = Pick<EventListItem, 'title' | 'artists' | 'cityZh' | 'priceMin' | 'priceMax'>;

export interface HotArtists {
  /** Lower-case lookup keys of every hot artist. */
  keys: Set<string>;
  /** Hot artists for display: featured first, then the biggest tours. */
  names: Array<{ name: string; reason: 'featured' | 'top'; cities: number }>;
}

/** Ranks the touring headliners and merges in the featured list. */
export function rankHotArtists(shows: HotInput[], featured: string[] = []): HotArtists {
  const tours = new Map<string, { name: string; cities: Set<string>; topPrice: number }>();
  for (const show of shows) {
    const title = show.title.replace(GUEST_TAIL, '');
    if (!TOUR_WORDS.test(title)) continue;
    for (const raw of show.artists) {
      const name = raw.replace(/\s+/g, ' ').trim();
      if (!name || isBrandName(name) || !titleNamesArtist(title, name)) continue;
      const key = name.toLowerCase();
      const entry = tours.get(key) ?? { name, cities: new Set<string>(), topPrice: 0 };
      entry.cities.add(show.cityZh);
      entry.topPrice = Math.max(entry.topPrice, show.priceMax ?? show.priceMin ?? 0);
      tours.set(key, entry);
    }
  }

  const top = [...tours.values()]
    .filter((t) => t.cities.size >= MIN_TOUR_CITIES)
    .sort((a, b) => b.cities.size - a.cities.size || b.topPrice - a.topPrice || a.name.localeCompare(b.name))
    .slice(0, TOP_LIMIT);

  const keys = new Set<string>();
  const names: HotArtists['names'] = [];
  const featuredClean = [...new Set(featured.map((f) => f.replace(/\s+/g, ' ').trim()).filter(Boolean))];
  for (const name of featuredClean) {
    names.push({ name, reason: 'featured', cities: 0 });
    for (const k of artistKeys(name)) keys.add(k);
  }
  for (const t of top) {
    if (names.some((n) => n.name.toLowerCase() === t.name.toLowerCase())) continue;
    names.push({ name: t.name, reason: 'top', cities: t.cities.size });
    // The whole name only: a tour by "陈苛铭DiorGoFlex" should not tag every "陈" show
    keys.add(t.name.toLowerCase());
  }
  return { keys, names };
}

/** The hot artist on a show's bill, if any (the first one listed). */
export function hotArtistFor(show: Pick<EventListItem, 'artists'>, hot: Pick<HotArtists, 'keys'>): string | null {
  if (hot.keys.size === 0) return null;
  for (const raw of show.artists) {
    const keys = artistKeys(raw);
    // A featured name matches by its Latin or Chinese part, so "GAI" tags "GAI周延"
    if (keys.some((k) => hot.keys.has(k))) return raw.replace(/\s+/g, ' ').trim();
  }
  return null;
}

/** Marks each show with its hot artist (or null). Returns new objects. */
export function withHot<T extends Pick<EventListItem, 'artists'>>(shows: T[], hot: Pick<HotArtists, 'keys'>): Array<T & { hotArtist: string | null }> {
  return shows.map((s) => ({ ...s, hotArtist: hotArtistFor(s, hot) }));
}
