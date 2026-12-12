import { after, NextRequest, NextResponse } from 'next/server';
import {
  buildOptimizedShowstartUrl,
  isAllowedPosterUrl,
  isXiaohongshuPosterHost,
  normalizePosterWidth,
  type PosterWidthBucket,
} from '@/lib/posters/proxy';

interface CachedPoster {
  bytes: ArrayBuffer;
  contentType: string;
  cachedAt: number;
  /** The CDN's resize failed and this is the full-size original. */
  fallback?: boolean;
}

const MAX_CACHE_ENTRIES = 500;
const CACHE_TTL_MS = 30 * 60 * 1000;
const posterCache = new Map<string, CachedPoster>();
const inFlightRequests = new Map<string, Promise<CachedPoster | null>>();

function getFromCache(cacheKey: string): CachedPoster | null {
  const hit = posterCache.get(cacheKey);
  if (!hit) return null;
  if (Date.now() - hit.cachedAt > CACHE_TTL_MS) {
    posterCache.delete(cacheKey);
    return null;
  }
  posterCache.delete(cacheKey);
  posterCache.set(cacheKey, hit);
  return hit;
}

function setInCache(cacheKey: string, entry: CachedPoster): void {
  if (posterCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = posterCache.keys().next().value;
    if (oldestKey) posterCache.delete(oldestKey);
  }
  posterCache.set(cacheKey, entry);
}

async function fetchUpstreamPoster(url: string, referer: string, timeoutMs: number): Promise<Response> {
  return fetch(url, {
    headers: {
      Referer: referer,
      'User-Agent':
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
      Accept: 'image/webp,image/avif,image/apng,image/*,*/*;q=0.8',
    },
    signal: AbortSignal.timeout(timeoutMs),
  });
}

async function loadAndCachePoster(
  cacheKey: string,
  targetUrl: string,
  width: PosterWidthBucket,
  isXhs: boolean,
): Promise<CachedPoster | null> {
  const referer = isXhs ? 'https://www.xiaohongshu.com/' : 'https://www.showstart.com/';
  // Requested size, then the common 360 px copy, and only then the original
  const candidates = isXhs
    ? [targetUrl]
    : [...new Set([buildOptimizedShowstartUrl(targetUrl, width), buildOptimizedShowstartUrl(targetUrl, 360), targetUrl])];

  for (const candidateUrl of candidates) {
    // The CDN's first resize of a multi-megabyte original can take several
    // seconds; giving up early meant serving (and caching) the original.
    const resized = candidateUrl !== targetUrl;
    try {
      const upstream = await fetchUpstreamPoster(candidateUrl, referer, resized ? 12_000 : 8_000);
      if (!upstream.ok) continue;

      const contentType = upstream.headers.get('content-type') ?? '';
      if (!contentType.toLowerCase().startsWith('image/')) continue;

      const bytes = await upstream.arrayBuffer();
      const fallback = !isXhs && !resized;
      const entry: CachedPoster = { bytes, contentType, cachedAt: Date.now(), fallback };
      // A fallback original is served once but not kept, so the next request retries the resize
      if (!fallback) setInCache(cacheKey, entry);
      return entry;
    } catch {
      // Try next candidate
    }
  }

  return null;
}

const CACHE_HEADERS = 'public, max-age=604800, s-maxage=604800, immutable';
const FALLBACK_CACHE_HEADERS = 'public, max-age=600';

/** Cloudflare's per-colo cache: survives isolate restarts, unlike the Map above. */
function edgeCache(): Cache | null {
  const store = (globalThis as { caches?: CacheStorage & { default?: Cache } }).caches;
  return store?.default ?? null;
}

export async function GET(request: NextRequest): Promise<Response> {
  const targetUrl = request.nextUrl.searchParams.get('url')?.trim();
  const width = normalizePosterWidth(request.nextUrl.searchParams.get('w'));

  if (!targetUrl || !isAllowedPosterUrl(targetUrl)) {
    return NextResponse.json({ error: 'INVALID_POSTER_URL' }, { status: 400 });
  }

  let parsedHost = '';
  try {
    parsedHost = new URL(targetUrl).hostname;
  } catch {
    return NextResponse.json({ error: 'INVALID_POSTER_URL' }, { status: 400 });
  }

  const cacheKey = `${width}|${targetUrl}`;
  const edge = edgeCache();
  const edgeKey = new Request(`https://poster-cache.lumio/${width}/${encodeURIComponent(targetUrl)}`);
  const cached = getFromCache(cacheKey);
  if (cached) {
    return new NextResponse(cached.bytes, {
      status: 200,
      headers: {
        'content-type': cached.contentType,
        'cache-control': CACHE_HEADERS,
        'x-poster-cache': 'HIT',
      },
    });
  }

  if (edge) {
    try {
      let hit = await edge.match(edgeKey);
      // Resized ShowStart posters are always WebP; anything else is a full-size
      // original cached by an older version after a failed resize. Drop it.
      if (hit && !isXiaohongshuPosterHost(parsedHost) && !(hit.headers.get('content-type') ?? '').includes('webp')) {
        await edge.delete(edgeKey).catch(() => false);
        hit = undefined;
      }
      if (hit) {
        const bytes = await hit.arrayBuffer();
        const contentType = hit.headers.get('content-type') ?? 'image/webp';
        setInCache(cacheKey, { bytes, contentType, cachedAt: Date.now() });
        return new NextResponse(bytes, {
          status: 200,
          headers: { 'content-type': contentType, 'cache-control': CACHE_HEADERS, 'x-poster-cache': 'EDGE' },
        });
      }
    } catch {
      // Cache unavailable: fetch upstream
    }
  }

  let pending = inFlightRequests.get(cacheKey);
  if (!pending) {
    pending = loadAndCachePoster(
      cacheKey,
      targetUrl,
      width,
      isXiaohongshuPosterHost(parsedHost),
    ).finally(() => {
      inFlightRequests.delete(cacheKey);
    });
    inFlightRequests.set(cacheKey, pending);
  }

  const loaded = await pending;
  if (!loaded) {
    return NextResponse.json({ error: 'POSTER_FETCH_TIMEOUT' }, { status: 504 });
  }

  if (loaded.fallback) {
    return new NextResponse(loaded.bytes, {
      status: 200,
      headers: { 'content-type': loaded.contentType, 'cache-control': FALLBACK_CACHE_HEADERS, 'x-poster-cache': 'FALLBACK' },
    });
  }

  if (edge) {
    const copy = new Response(loaded.bytes.slice(0), {
      headers: { 'content-type': loaded.contentType, 'cache-control': CACHE_HEADERS },
    });
    // Stored after the response goes out
    try {
      after(() => edge.put(edgeKey, copy).catch(() => {}));
    } catch {
      void edge.put(edgeKey, copy).catch(() => {});
    }
  }

  return new NextResponse(loaded.bytes, {
    status: 200,
    headers: {
      'content-type': loaded.contentType,
      'cache-control': CACHE_HEADERS,
      'x-poster-cache': 'MISS',
    },
  });
}
