import { metric } from '@vercel/functions';
import { and, eq, sql } from 'drizzle-orm';
import { getDb } from '@/db';
import { venues, type CoordPrecision, type VenueRow, type VenueType } from '@/db/schema';
import { resolveChinaCity } from '@/lib/cities';

export interface GeocodeResolveInput {
  venueName: string;
  cityZh: string;
  address?: string | null;
  venueTypeHint?: VenueType;
  /** Coordinates (GCJ-02) the source already published for this venue. */
  knownLocation?: { lng: number; lat: number; address?: string | null } | null;
}

export interface ResolvedVenueLocation {
  venueId: string;
  venueName: string;
  cityZh: string;
  cityEn: string;
  address: string | null;
  lng: number;
  lat: number;
  coordPrecision: CoordPrecision;
  amapPoiId: string | null;
}

export interface VenueGeocodeDeps {
  findCachedVenue?: (cityZh: string, normalizedName: string) => Promise<VenueRow | null>;
  saveVenue?: (record: {
    nameZh: string;
    normalizedName: string;
    cityZh: string;
    cityEn: string;
    provinceZh: string | null;
    address: string | null;
    lng: number;
    lat: number;
    coordPrecision: CoordPrecision;
    amapPoiId: string | null;
    venueType: VenueType;
  }) => Promise<VenueRow>;
  fetchImpl?: typeof fetch;
  amapWebServiceKey?: string;
}

export function normalizeVenueName(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[\u3000\s]+/g, '')
    .replace(/[()（）【】[\]·•・\-—_.,，。'"“”‘’!！?？]/g, '');
}

export function inferVenueType(venueName: string, fallback: VenueType = 'livehouse'): VenueType {
  const lower = venueName.toLowerCase();
  if (/体育场|体育馆|竞技场|奥体|大舞台|会展|演艺中心|arena|stadium|dome/.test(lower)) {
    return 'arena';
  }
  if (/公园|广场|草坪|营地|露营|沙滩|谷|park|camp|festival/.test(lower)) {
    return 'outdoor';
  }
  if (/club|夜店|酒吧|bar|lounge/.test(lower)) {
    return 'club';
  }
  if (/livehouse|live house|空间|lab|现场|剧场|中心|box|vox|mao|vas/.test(lower)) {
    return 'livehouse';
  }
  return fallback;
}

function parseAmapLngLat(location: unknown): { lng: number; lat: number } | null {
  if (typeof location !== 'string') return null;
  const parts = location.split(',');
  if (parts.length !== 2) return null;
  const lng = Number(parts[0]);
  const lat = Number(parts[1]);
  if (!Number.isFinite(lng) || !Number.isFinite(lat)) return null;
  if (lng < 70 || lng > 140 || lat < 15 || lat > 56) return null;
  return { lng, lat };
}

async function queryAmapPlaceText(
  keywords: string,
  cityZh: string,
  key: string,
  fetchImpl: typeof fetch,
): Promise<{
  lng: number;
  lat: number;
  address: string | null;
  amapPoiId: string | null;
  matchedName: string | null;
} | null> {
  const params = new URLSearchParams({
    key,
    keywords,
    city: cityZh,
    citylimit: 'true',
    offset: '3',
  });
  const res = await fetchImpl(`https://restapi.amap.com/v3/place/text?${params.toString()}`, {
    signal: AbortSignal.timeout(4_500),
  });
  if (!res.ok) return null;
  const data = (await res.json()) as {
    status?: string;
    infocode?: string;
    pois?: Array<{
      id?: string;
      name?: string;
      address?: string | unknown[];
      location?: string;
    }>;
  };
  if (data.status !== '1' || !Array.isArray(data.pois) || data.pois.length === 0) {
    return null;
  }
  for (const poi of data.pois) {
    const coords = parseAmapLngLat(poi.location);
    if (!coords) continue;
    const address = typeof poi.address === 'string' && poi.address.trim() ? poi.address.trim() : null;
    return {
      ...coords,
      address,
      amapPoiId: typeof poi.id === 'string' ? poi.id : null,
      matchedName: typeof poi.name === 'string' ? poi.name : null,
    };
  }
  return null;
}

async function queryAmapGeocode(
  addressQuery: string,
  cityZh: string,
  key: string,
  fetchImpl: typeof fetch,
): Promise<{
  lng: number;
  lat: number;
  formattedAddress: string | null;
} | null> {
  const params = new URLSearchParams({
    key,
    address: addressQuery,
    city: cityZh,
  });
  const res = await fetchImpl(`https://restapi.amap.com/v3/geocode/geo?${params.toString()}`, {
    signal: AbortSignal.timeout(4_500),
  });
  if (!res.ok) return null;
  const data = (await res.json()) as {
    status?: string;
    geocodes?: Array<{
      location?: string;
      formatted_address?: string;
    }>;
  };
  if (data.status !== '1' || !Array.isArray(data.geocodes) || data.geocodes.length === 0) {
    return null;
  }
  const first = data.geocodes[0];
  const coords = parseAmapLngLat(first?.location);
  if (!coords) return null;
  return {
    ...coords,
    formattedAddress:
      typeof first.formatted_address === 'string' && first.formatted_address.trim()
        ? first.formatted_address.trim()
        : null,
  };
}

async function defaultFindCachedVenue(
  cityZh: string,
  normalizedName: string,
): Promise<VenueRow | null> {
  const db = getDb();
  const rows = await db
    .select()
    .from(venues)
    .where(and(eq(venues.cityZh, cityZh), eq(venues.normalizedName, normalizedName)))
    .limit(1);
  return rows[0] ?? null;
}

async function defaultSaveVenue(record: {
  nameZh: string;
  normalizedName: string;
  cityZh: string;
  cityEn: string;
  provinceZh: string | null;
  address: string | null;
  lng: number;
  lat: number;
  coordPrecision: CoordPrecision;
  amapPoiId: string | null;
  venueType: VenueType;
}): Promise<VenueRow> {
  const db = getDb();
  const [saved] = await db
    .insert(venues)
    .values({
      nameZh: record.nameZh,
      normalizedName: record.normalizedName,
      cityZh: record.cityZh,
      cityEn: record.cityEn,
      provinceZh: record.provinceZh,
      address: record.address,
      lng: record.lng,
      lat: record.lat,
      coordPrecision: record.coordPrecision,
      amapPoiId: record.amapPoiId,
      venueType: record.venueType,
    })
    .onConflictDoUpdate({
      target: [venues.cityZh, venues.normalizedName],
      set: {
        address: sql`COALESCE(excluded.address, ${venues.address})`,
        lng: sql`CASE WHEN ${venues.coordPrecision} = 'city_fallback' THEN excluded.lng ELSE ${venues.lng} END`,
        lat: sql`CASE WHEN ${venues.coordPrecision} = 'city_fallback' THEN excluded.lat ELSE ${venues.lat} END`,
        coordPrecision: sql`CASE WHEN ${venues.coordPrecision} = 'city_fallback' THEN excluded.coord_precision ELSE ${venues.coordPrecision} END`,
        amapPoiId: sql`COALESCE(${venues.amapPoiId}, excluded.amap_poi_id)`,
        updatedAt: new Date(),
      },
    })
    .returning();
  return saved;
}

/**
 * Resolves a venue's GCJ-02 coordinates via a quota-safe 3-tier pipeline:
 * 1) Postgres `venues` cache
 * 2) Amap `v3/geocode/geo` (when street address given) or `v3/place/text` POI search (cached permanently)
 * 3) City centroid GCJ-02 fallback
 */
export async function resolveVenueLocation(
  input: GeocodeResolveInput,
  deps: VenueGeocodeDeps = {},
): Promise<ResolvedVenueLocation> {
  const cityMeta = resolveChinaCity(input.cityZh);
  const cityZh = cityMeta?.cityZh ?? input.cityZh.trim();
  const cityEn = cityMeta?.cityEn ?? input.cityZh.trim();
  const provinceZh = cityMeta?.provinceZh ?? null;
  const cleanVenueName = input.venueName.trim() || `${cityZh} Livehouse`;
  const normalizedName = normalizeVenueName(cleanVenueName);
  const venueType = inferVenueType(cleanVenueName, input.venueTypeHint ?? 'livehouse');

  const findCached = deps.findCachedVenue ?? defaultFindCachedVenue;
  const saveVenue = deps.saveVenue ?? defaultSaveVenue;
  const fetchImpl = deps.fetchImpl ?? fetch;
  const amapKey = (deps.amapWebServiceKey ?? process.env.AMAP_WEB_SERVICE_KEY ?? '').trim();

  // Tier 1: Postgres cache hit
  const cached = await findCached(cityZh, normalizedName);
  if (cached && cached.coordPrecision !== 'city_fallback') {
    metric('geocode.lookup', 1, { tier: 'db_cache', outcome: 'hit' });
    return {
      venueId: cached.id,
      venueName: cached.nameZh,
      cityZh: cached.cityZh,
      cityEn: cached.cityEn,
      address: cached.address,
      lng: cached.lng,
      lat: cached.lat,
      coordPrecision: cached.coordPrecision,
      amapPoiId: cached.amapPoiId,
    };
  }

  let resolvedLng: number | null = null;
  let resolvedLat: number | null = null;
  let resolvedAddress: string | null = input.address?.trim() || null;
  let resolvedPrecision: CoordPrecision = 'city_fallback';
  let amapPoiId: string | null = null;

  // Tier 2a: coordinates published by the source itself (no API call)
  const known = input.knownLocation;
  if (known && Number.isFinite(known.lng) && Number.isFinite(known.lat)) {
    resolvedLng = known.lng;
    resolvedLat = known.lat;
    resolvedAddress = known.address?.trim() || resolvedAddress;
    resolvedPrecision = 'venue_exact';
    metric('geocode.lookup', 1, { tier: 'source_coords', outcome: 'hit' });
  }

  // Tier 2b: Live Amap Web Service v3 lookup
  if (amapKey && (resolvedLng === null || resolvedLat === null)) {
    try {
      if (resolvedAddress) {
        const geo = await queryAmapGeocode(resolvedAddress, cityZh, amapKey, fetchImpl);
        if (geo) {
          resolvedLng = geo.lng;
          resolvedLat = geo.lat;
          resolvedAddress = geo.formattedAddress ?? resolvedAddress;
          resolvedPrecision = 'address_geocode';
          metric('geocode.lookup', 1, { tier: 'amap_geocode', outcome: 'hit' });
        }
      }

      if (resolvedLng === null || resolvedLat === null) {
        const poi = await queryAmapPlaceText(cleanVenueName, cityZh, amapKey, fetchImpl);
        if (poi) {
          resolvedLng = poi.lng;
          resolvedLat = poi.lat;
          resolvedAddress = poi.address ?? resolvedAddress;
          amapPoiId = poi.amapPoiId;
          resolvedPrecision = 'venue_exact';
          metric('geocode.lookup', 1, { tier: 'amap_place_text', outcome: 'hit' });
        }
      }

      if (resolvedLng === null || resolvedLat === null) {
        const geoByName = await queryAmapGeocode(
          `${cityZh}${cleanVenueName}`,
          cityZh,
          amapKey,
          fetchImpl,
        );
        if (geoByName) {
          resolvedLng = geoByName.lng;
          resolvedLat = geoByName.lat;
          resolvedAddress = geoByName.formattedAddress ?? resolvedAddress;
          resolvedPrecision = 'address_geocode';
          metric('geocode.lookup', 1, { tier: 'amap_geocode_name', outcome: 'hit' });
        }
      }
    } catch (error) {
      console.warn('[Geocode] Amap lookup failed, falling back:', error);
      metric('geocode.lookup', 1, { tier: 'amap_api', outcome: 'error' });
    }
  }

  // Tier 3: City GCJ-02 centroid fallback (or existing cached city fallback)
  if (resolvedLng === null || resolvedLat === null) {
    if (cached) {
      metric('geocode.lookup', 1, { tier: 'db_cache', outcome: 'fallback_hit' });
      return {
        venueId: cached.id,
        venueName: cached.nameZh,
        cityZh: cached.cityZh,
        cityEn: cached.cityEn,
        address: cached.address,
        lng: cached.lng,
        lat: cached.lat,
        coordPrecision: cached.coordPrecision,
        amapPoiId: cached.amapPoiId,
      };
    }

    const fallbackLng = cityMeta?.lng ?? 116.407526;
    const fallbackLat = cityMeta?.lat ?? 39.90403;
    resolvedLng = fallbackLng;
    resolvedLat = fallbackLat;
    resolvedPrecision = 'city_fallback';
    metric('geocode.lookup', 1, { tier: 'city_fallback', outcome: 'fallback' });
  }

  const saved = await saveVenue({
    nameZh: cleanVenueName,
    normalizedName,
    cityZh,
    cityEn,
    provinceZh,
    address: resolvedAddress,
    lng: resolvedLng,
    lat: resolvedLat,
    coordPrecision: resolvedPrecision,
    amapPoiId,
    venueType,
  });

  return {
    venueId: saved.id,
    venueName: saved.nameZh,
    cityZh: saved.cityZh,
    cityEn: saved.cityEn,
    address: saved.address,
    lng: saved.lng,
    lat: saved.lat,
    coordPrecision: saved.coordPrecision,
    amapPoiId: saved.amapPoiId,
  };
}
