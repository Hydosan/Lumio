import type { EventListItem } from '@/lib/events/types';
import { getDisplayPosterUrl } from '@/lib/posters/proxy';
import { SITE_URL } from '@/lib/site';

function absolute(url: string): string {
  return url.startsWith('http') ? url : `${SITE_URL}${url}`;
}

/** The show's poster as the link preview image (proxied, so chat apps can load it). */
export function showOgImage(show: Pick<EventListItem, 'posterUrl'>): string | null {
  const url = getDisplayPosterUrl(show.posterUrl, 1080);
  return url ? absolute(url) : null;
}

const STATUS: Record<EventListItem['status'], string> = {
  upcoming: 'https://schema.org/EventScheduled',
  sold_out: 'https://schema.org/EventScheduled',
  cancelled: 'https://schema.org/EventCancelled',
  past: 'https://schema.org/EventScheduled',
};

/** schema.org MusicEvent for a show page, so search engines show date, place and line-up. */
export function showJsonLd(show: EventListItem, title: string): Record<string, unknown> {
  const image = showOgImage(show);
  const performers = [...new Set(show.artists.map((a) => a.replace(/\s+/g, ' ').trim()))].filter(Boolean);
  return {
    '@context': 'https://schema.org',
    '@type': 'MusicEvent',
    name: title,
    startDate: show.startTime,
    ...(show.endTime ? { endDate: show.endTime } : {}),
    eventStatus: STATUS[show.status],
    eventAttendanceMode: 'https://schema.org/OfflineEventAttendanceMode',
    url: `${SITE_URL}/shows/${encodeURIComponent(show.slug)}`,
    ...(image ? { image: [image] } : {}),
    location: {
      '@type': 'Place',
      name: show.venueName,
      address: {
        '@type': 'PostalAddress',
        addressLocality: show.cityZh,
        addressCountry: 'CN',
        ...(show.address ? { streetAddress: show.address } : {}),
      },
      geo: { '@type': 'GeoCoordinates', latitude: show.lat, longitude: show.lng },
    },
    ...(performers.length
      ? { performer: performers.map((name) => ({ '@type': 'MusicGroup', name })) }
      : {}),
    ...(show.ticketUrl
      ? {
          offers: {
            '@type': 'Offer',
            url: show.ticketUrl,
            priceCurrency: 'CNY',
            ...(show.priceMin !== null ? { price: show.priceMin } : {}),
            availability: show.status === 'sold_out' ? 'https://schema.org/SoldOut' : 'https://schema.org/InStock',
          },
        }
      : {}),
  };
}
