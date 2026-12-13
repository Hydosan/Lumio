export type PosterWidthBucket = 120 | 180 | 360 | 720 | 1080;

export const DEFAULT_POSTER_URL = '/default-poster-cn.webp';

export function normalizePosterWidth(raw: string | number | null | undefined): PosterWidthBucket {
  const n = typeof raw === 'number' ? raw : Number(raw);
  if (n <= 160 && Number.isFinite(n) && n > 0) return 120;
  if (n <= 240 && Number.isFinite(n) && n > 0) return 180;
  if (n >= 900 && Number.isFinite(n)) return 1080;
  if (n >= 540 && Number.isFinite(n)) return 720;
  return 360;
}

export function isShowstartPosterHost(host: string): boolean {
  const lower = host.toLowerCase();
  return lower === 'showstart.com' || lower.endsWith('.showstart.com');
}

export function isXiaohongshuPosterHost(host: string): boolean {
  const lower = host.toLowerCase();
  return (
    lower === 'xhscdn.com' ||
    lower.endsWith('.xhscdn.com') ||
    lower === 'xiaohongshu.com' ||
    lower.endsWith('.xiaohongshu.com')
  );
}

export function isAllowedPosterUrl(rawUrl: string | null | undefined): boolean {
  if (!rawUrl) return false;
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    return isShowstartPosterHost(host) || isXiaohongshuPosterHost(host);
  } catch {
    return false;
  }
}

/**
 * Appends Qiniu imageView2 WebP resizing parameters to ShowStart CDN URLs,
 * shrinking 2–6MB original posters down to ~10–70KB fast WebP images.
 * Non-ShowStart CDN URLs (e.g. Xiaohongshu signed images) are returned verbatim.
 */
export function buildOptimizedShowstartUrl(rawUrl: string, width: PosterWidthBucket): string {
  const trimmed = rawUrl.trim();
  try {
    const parsed = new URL(trimmed);
    if (!isShowstartPosterHost(parsed.hostname)) {
      return trimmed;
    }
  } catch {
    return trimmed;
  }
  if (!trimmed.includes('?')) {
    const quality = width <= 120 ? 75 : 80;
    return `${trimmed}?imageView2/2/w/${width}/q/${quality}/format/webp`;
  }
  return trimmed;
}

export function getDisplayPosterUrl(
  posterUrl: string | null | undefined,
  width: PosterWidthBucket = 360,
): string | null {
  if (!posterUrl) return null;
  const trimmed = posterUrl.trim();
  if (!trimmed) return null;
  if (isAllowedPosterUrl(trimmed)) {
    return `/api/poster-proxy?url=${encodeURIComponent(trimmed)}&w=${width}`;
  }
  return trimmed;
}

const warmedPosters = new Set<string>();

/**
 * Starts downloading a poster at low priority so it's in the browser cache
 * by the time it's shown (e.g. the big detail poster of the card a phone
 * user has centred). Each URL is fetched at most once per page.
 */
export function warmPoster(posterUrl: string | null | undefined, width: PosterWidthBucket): void {
  if (typeof window === 'undefined') return;
  const src = getDisplayPosterUrl(posterUrl, width);
  if (!src || warmedPosters.has(src)) return;
  warmedPosters.add(src);
  const img = new Image();
  img.decoding = 'async';
  img.fetchPriority = 'low';
  img.src = src;
}
