import type { Locale } from '@/lib/i18n';

/**
 * Public contact address shown in the footer and legal pages. Leave empty
 * until there is a real inbox; the pages then point people to the
 * submission form instead.
 */
export const CONTACT_EMAIL = '';

export const LEGAL_UPDATED = '2026-12-11';

/** Appends ?lang=en for English; Chinese is the default and needs no param. */
export function withLang(path: string, locale: Locale): string {
  if (locale !== 'en') return path;
  return `${path}${path.includes('?') ? '&' : '?'}lang=en`;
}

export function langFromSearchParams(sp: Record<string, string | string[] | undefined>): Locale {
  const raw = Array.isArray(sp.lang) ? sp.lang[0] : sp.lang;
  return raw === 'en' ? 'en' : 'zh';
}

export type PageSearchParams = Promise<Record<string, string | string[] | undefined>>;

/** The site's public address, for links that leave the page (share cards, structured data). */
export const SITE_URL = 'https://lumio.lumio-live.workers.dev';
