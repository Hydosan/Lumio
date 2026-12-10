import { NextRequest, NextResponse } from 'next/server';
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

async function fetchUpstreamPoster(url: string, referer: string): Promise<Response> {
  return fetch(url, {
    headers: {
      Referer: referer,
      'User-Agent':
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
      Accept: 'image/webp,image/avif,image/apng,image/*,*/*;q=0.8',
    },
    signal: AbortSignal.timeout(5_000),
  });
}

async function loadAndCachePoster(
  cacheKey: string,
  targetUrl: string,
  width: PosterWidthBucket,
  isXhs: boolean,
): Promise<CachedPoster | null> {
  const referer = isXhs ? 'https://www.xiaohongshu.com/' : 'https://www.showstart.com/';
  const candidates = isXhs
    ? [targetUrl]
    : [buildOptimizedShowstartUrl(targetUrl, width), targetUrl];

  for (const candidateUrl of candidates) {
    try {
      const upstream = await fetchUpstreamPoster(candidateUrl, referer);
      if (!upstream.ok) continue;

      const contentType = upstream.headers.get('content-type') ?? '';
      if (!contentType.toLowerCase().startsWith('image/')) continue;

      const bytes = await upstream.arrayBuffer();
      const entry: CachedPoster = { bytes, contentType, cachedAt: Date.now() };
      setInCache(cacheKey, entry);
      return entry;
    } catch {
      // Try next candidate
    }
  }

  return null;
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
  const cached = getFromCache(cacheKey);
  if (cached) {
    return new NextResponse(cached.bytes, {
      status: 200,
      headers: {
        'content-type': cached.contentType,
        'cache-control': 'public, max-age=604800, s-maxage=604800, immutable',
        'x-poster-cache': 'HIT',
      },
    });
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

  return new NextResponse(loaded.bytes, {
    status: 200,
    headers: {
      'content-type': loaded.contentType,
      'cache-control': 'public, max-age=604800, s-maxage=604800, immutable',
      'x-poster-cache': 'MISS',
    },
  });
}
