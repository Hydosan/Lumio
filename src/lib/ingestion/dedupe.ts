import crypto from 'crypto';
import type { CoordPrecision, EventSource } from '@/db/schema';
import { normalizeVenueName } from '@/lib/amap/geocode';
import { extractKnownRapArtists } from './rap-classifier';

export function formatCstDateKey(date: Date): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Shanghai',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const year = parts.find((p) => p.type === 'year')?.value ?? '2026';
  const month = parts.find((p) => p.type === 'month')?.value ?? '01';
  const day = parts.find((p) => p.type === 'day')?.value ?? '01';
  return `${year}-${month}-${day}`;
}

export function buildDedupeKey(input: {
  cityZh: string;
  startTime: Date;
  venueName: string;
  title: string;
}): string {
  const dateKey = formatCstDateKey(input.startTime);
  const venueKey = normalizeVenueName(input.venueName);
  const titleKey = input.title
    .trim()
    .toLowerCase()
    .replace(/[\s【】[\]()（）·•.,!！?？:：\-—_]+/g, '')
    .slice(0, 24);
  return `${input.cityZh}|${dateKey}|${venueKey}|${titleKey}`;
}

export function buildEventSlug(input: {
  title: string;
  cityEn: string;
  sourceEventId?: string | null;
  dedupeKey: string;
  sourcePrefix?: 'ss' | 'xhs';
}): string {
  const cityPart = input.cityEn
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  const asciiTitle = input.title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 32);

  if (input.sourceEventId) {
    const prefix = input.sourcePrefix ?? 'ss';
    return [cityPart || 'cn', asciiTitle || 'rap-live', `${prefix}-${input.sourceEventId}`]
      .filter(Boolean)
      .join('-');
  }

  const hash = crypto.createHash('sha1').update(input.dedupeKey).digest('hex').slice(0, 8);
  return [cityPart || 'cn', asciiTitle || 'rap-live', hash].filter(Boolean).join('-');
}

const GENERIC_ARTIST_TOKENS = new Set([
  '说唱派对',
  '说唱专场',
  'hiphop',
  'rap',
  'rapper',
  'livehouse',
  'cypher',
  'freestyle',
  'underground',
  '嘉宾待定',
  '待定',
]);

export function normalizeArtistName(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/[\s【】[\]()（）·•.,!！?？:：\-—_/@#&+'"`~～]+/g, '');
}

export function normalizeEventTitle(title: string): string {
  return title
    .replace(/\p{Extended_Pictographic}/gu, '')
    .replace(/【[^】]*(?:秀动|呈献|官宣|早鸟|加场|售罄|巡演|专场|live|tour)[^】]*】/gi, '')
    .replace(/\b202[4-9]\b/g, '')
    .toLowerCase()
    .replace(/[\s【】[\]()（）「」『』《》·•.,!！?？:：\-—_/@#&+'"`~～]+/g, '');
}

export function computeBigramsDice(a: string, b: string): number {
  if (!a || !b) return 0;
  if (a === b) return 1;
  if (a.length < 2 || b.length < 2) return a === b ? 1 : 0;

  const bigramsA = new Map<string, number>();
  for (let i = 0; i < a.length - 1; i++) {
    const gram = a.slice(i, i + 2);
    bigramsA.set(gram, (bigramsA.get(gram) ?? 0) + 1);
  }

  let intersection = 0;
  for (let i = 0; i < b.length - 1; i++) {
    const gram = b.slice(i, i + 2);
    const count = bigramsA.get(gram) ?? 0;
    if (count > 0) {
      intersection += 1;
      bigramsA.set(gram, count - 1);
    }
  }

  return (2 * intersection) / (a.length - 1 + (b.length - 1));
}

export function haversineMeters(lng1: number, lat1: number, lng2: number, lat2: number): number {
  const R = 6_371_000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export interface DuplicateComparableEvent {
  id?: string;
  title: string;
  artists: string[];
  startTime: Date;
  endTime?: Date | null;
  cityZh: string;
  venueId?: string | null;
  venueName: string;
  lng?: number | null;
  lat?: number | null;
  coordPrecision?: CoordPrecision;
  source: EventSource;
  sourceEventId?: string | null;
  dedupeKey?: string;
  posterUrl?: string | null;
  ticketUrl?: string | null;
  priceMin?: number | null;
  priceMax?: number | null;
  addressSnapshot?: string | null;
  description?: string | null;
  createdAt?: Date;
}

export interface DuplicateMatchResult {
  isDuplicate: boolean;
  confidence: number;
  reason: string;
}

function collectComparableArtists(ev: DuplicateComparableEvent): Set<string> {
  const out = new Set<string>();
  for (const raw of [...ev.artists, ...extractKnownRapArtists(ev.title)]) {
    const norm = normalizeArtistName(raw);
    if (norm.length >= 2 && !GENERIC_ARTIST_TOKENS.has(norm)) {
      out.add(norm);
    }
  }
  return out;
}

function isGenericVenue(normalizedVenue: string, cityZh: string): boolean {
  if (!normalizedVenue || normalizedVenue.length < 2) return true;
  const normCity = normalizeVenueName(cityZh);
  return normalizedVenue === 'livehouse' || normalizedVenue === `${normCity}livehouse`;
}

export function scoreDuplicateMatch(
  a: DuplicateComparableEvent,
  b: DuplicateComparableEvent,
): DuplicateMatchResult {
  if (
    a.source === b.source &&
    a.sourceEventId &&
    b.sourceEventId &&
    a.sourceEventId === b.sourceEventId
  ) {
    return { isDuplicate: true, confidence: 1.0, reason: 'same_source_event_id' };
  }

  if (a.dedupeKey && b.dedupeKey && a.dedupeKey === b.dedupeKey) {
    return { isDuplicate: true, confidence: 0.99, reason: 'exact_dedupe_key' };
  }

  if (a.cityZh !== b.cityZh || formatCstDateKey(a.startTime) !== formatCstDateKey(b.startTime)) {
    return { isDuplicate: false, confidence: 0, reason: 'different_city_or_day' };
  }

  const normVenueA = normalizeVenueName(a.venueName);
  const normVenueB = normalizeVenueName(b.venueName);
  const venuesNonGeneric =
    !isGenericVenue(normVenueA, a.cityZh) && !isGenericVenue(normVenueB, b.cityZh);
  const sameVenueName =
    venuesNonGeneric &&
    (normVenueA === normVenueB ||
      (normVenueA.length >= 3 &&
        normVenueB.length >= 3 &&
        (normVenueA.includes(normVenueB) || normVenueB.includes(normVenueA))));

  const sameExactCoords =
    Boolean(a.coordPrecision && b.coordPrecision) &&
    a.coordPrecision !== 'city_fallback' &&
    b.coordPrecision !== 'city_fallback' &&
    a.lng != null &&
    a.lat != null &&
    b.lng != null &&
    b.lat != null &&
    haversineMeters(a.lng, a.lat, b.lng, b.lat) <= 300;

  const sameVenue = Boolean(a.venueId && b.venueId && a.venueId === b.venueId) || sameVenueName || sameExactCoords;

  const artistsA = collectComparableArtists(a);
  const artistsB = collectComparableArtists(b);
  let sharedArtists = 0;
  for (const artist of artistsA) {
    if (artistsB.has(artist)) {
      sharedArtists += 1;
    }
  }

  const normTitleA = normalizeEventTitle(a.title);
  const normTitleB = normalizeEventTitle(b.title);
  const titleSim = computeBigramsDice(normTitleA, normTitleB);
  const shorterTitle = normTitleA.length <= normTitleB.length ? normTitleA : normTitleB;
  const longerTitle = normTitleA.length <= normTitleB.length ? normTitleB : normTitleA;
  const titleContains = shorterTitle.length >= 4 && longerTitle.includes(shorterTitle);

  if (sameVenue && (sharedArtists >= 1 || titleSim >= 0.45 || titleContains)) {
    return { isDuplicate: true, confidence: 0.92, reason: 'same_venue_and_content' };
  }
  if (sharedArtists >= 2) {
    return { isDuplicate: true, confidence: 0.9, reason: 'same_city_day_multi_artist' };
  }
  if (sharedArtists >= 1 && (titleSim >= 0.35 || titleContains)) {
    return { isDuplicate: true, confidence: 0.85, reason: 'same_city_day_artist_and_title' };
  }
  if (titleSim >= 0.72) {
    return { isDuplicate: true, confidence: 0.82, reason: 'same_city_day_high_title_similarity' };
  }

  return { isDuplicate: false, confidence: Number(titleSim.toFixed(3)), reason: 'below_threshold' };
}

export const SOURCE_PRIORITY: Record<EventSource, number> = {
  admin: 4,
  showstart_rss: 3,
  community: 2,
  xiaohongshu: 1,
};

function precisionRank(p?: CoordPrecision): number {
  if (p === 'venue_exact') return 3;
  if (p === 'address_geocode') return 2;
  return 1;
}

export function chooseCanonicalEvent<T extends DuplicateComparableEvent>(
  a: T,
  b: T,
): { canonical: T; secondary: T } {
  const sourceDiff = SOURCE_PRIORITY[a.source] - SOURCE_PRIORITY[b.source];
  if (sourceDiff !== 0) {
    return sourceDiff > 0 ? { canonical: a, secondary: b } : { canonical: b, secondary: a };
  }

  const precDiff = precisionRank(a.coordPrecision) - precisionRank(b.coordPrecision);
  if (precDiff !== 0) {
    return precDiff > 0 ? { canonical: a, secondary: b } : { canonical: b, secondary: a };
  }

  const posterDiff = Number(Boolean(a.posterUrl)) - Number(Boolean(b.posterUrl));
  if (posterDiff !== 0) {
    return posterDiff > 0 ? { canonical: a, secondary: b } : { canonical: b, secondary: a };
  }

  const priceDiff = Number(a.priceMin !== null && a.priceMin !== undefined) -
    Number(b.priceMin !== null && b.priceMin !== undefined);
  if (priceDiff !== 0) {
    return priceDiff > 0 ? { canonical: a, secondary: b } : { canonical: b, secondary: a };
  }

  const timeA = a.createdAt?.getTime() ?? Number.MAX_SAFE_INTEGER;
  const timeB = b.createdAt?.getTime() ?? Number.MAX_SAFE_INTEGER;
  return timeA <= timeB ? { canonical: a, secondary: b } : { canonical: b, secondary: a };
}

export function buildMergedEventFields(
  canonical: DuplicateComparableEvent,
  secondary: DuplicateComparableEvent,
): {
  artists: string[];
  posterUrl: string | null;
  priceMin: number | null;
  priceMax: number | null;
  addressSnapshot: string | null;
  description: string | null;
  endTime: Date | null;
  ticketUrl: string | null;
  upgradeCoords: boolean;
} {
  const artistMap = new Map<string, string>();
  for (const name of [...canonical.artists, ...secondary.artists]) {
    const trimmed = name.trim();
    const norm = normalizeArtistName(trimmed);
    if (norm && !artistMap.has(norm)) {
      artistMap.set(norm, trimmed);
    }
  }

  const upgradeCoords =
    canonical.coordPrecision === 'city_fallback' &&
    secondary.coordPrecision !== undefined &&
    secondary.coordPrecision !== 'city_fallback' &&
    secondary.lng != null &&
    secondary.lat != null;

  return {
    artists: Array.from(artistMap.values()),
    posterUrl: canonical.posterUrl || secondary.posterUrl || null,
    priceMin: canonical.priceMin ?? secondary.priceMin ?? null,
    priceMax: canonical.priceMax ?? secondary.priceMax ?? null,
    addressSnapshot: canonical.addressSnapshot || secondary.addressSnapshot || null,
    description: canonical.description || secondary.description || null,
    endTime: canonical.endTime ?? secondary.endTime ?? null,
    ticketUrl: canonical.ticketUrl || secondary.ticketUrl || null,
    upgradeCoords,
  };
}
