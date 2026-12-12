import type { EventListItem } from '@/lib/events/types';

const DEFAULT_DURATION_MS = 2 * 60 * 60 * 1000;

/** What a calendar entry needs; the rest of a show's fields are optional extras. */
export type IcsEvent = Pick<
  EventListItem,
  'slug' | 'title' | 'startTime' | 'endTime' | 'cityZh' | 'venueName' | 'address'
> &
  Partial<Pick<EventListItem, 'id' | 'artists' | 'priceMin' | 'priceMax' | 'ticketUrl' | 'description'>>;

export interface IcsOptions {
  /** The show's page on this site; used as the entry's link when given. */
  pageUrl?: string;
  now?: Date;
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function formatIcsUtc(date: Date): string {
  return `${date.getUTCFullYear()}${pad2(date.getUTCMonth() + 1)}${pad2(date.getUTCDate())}T${pad2(date.getUTCHours())}${pad2(date.getUTCMinutes())}${pad2(date.getUTCSeconds())}Z`;
}

function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/\r?\n/g, '\\n')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;');
}

/** Lines longer than 75 octets are folded (CRLF + space), as RFC 5545 requires. */
function foldIcsLine(line: string): string {
  const encoder = new TextEncoder();
  if (encoder.encode(line).length <= 75) return line;
  const out: string[] = [];
  let current = '';
  let size = 0;
  for (const ch of line) {
    const len = encoder.encode(ch).length;
    // Continuation lines start with a space, which counts toward their 75
    if (size + len > (out.length === 0 ? 75 : 74)) {
      out.push(current);
      current = '';
      size = 0;
    }
    current += ch;
    size += len;
  }
  out.push(current);
  return out.join('\r\n ');
}

/**
 * Generates an RFC 5545 calendar invite for a live rap show so fans can save
 * reminders directly into Apple Calendar, Google Calendar, or Outlook.
 */
export function buildEventIcsContent(event: IcsEvent, options: IcsOptions | Date = {}): string {
  const { pageUrl, now = new Date() } = options instanceof Date ? { now: options } : options;
  const parsedStart = new Date(event.startTime);
  const start = Number.isNaN(parsedStart.getTime()) ? now : parsedStart;
  const parsedEnd = event.endTime ? new Date(event.endTime) : null;
  const end =
    parsedEnd && !Number.isNaN(parsedEnd.getTime()) && parsedEnd.getTime() > start.getTime()
      ? parsedEnd
      : new Date(start.getTime() + DEFAULT_DURATION_MS);

  const location = [event.cityZh, event.venueName, event.address].filter(Boolean).join(' · ');
  const artists = event.artists ?? [];
  const descParts = [
    artists.length > 0 ? `Lineup: ${artists.join(' / ')}` : null,
    event.priceMin != null
      ? `Price: ¥${event.priceMin}${event.priceMax && event.priceMax > event.priceMin ? `-¥${event.priceMax}` : ''}`
      : null,
    event.ticketUrl ? `Tickets: ${event.ticketUrl}` : null,
    pageUrl ? `LUMIO: ${pageUrl}` : null,
    event.description ? event.description : null,
  ].filter(Boolean);
  const link = pageUrl ?? event.ticketUrl;

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//LUMIO//China Rap Live Map//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${escapeIcsText(event.slug || event.id || 'lumio-show')}@lumio.rapmap`,
    `DTSTAMP:${formatIcsUtc(now)}`,
    `DTSTART:${formatIcsUtc(start)}`,
    `DTEND:${formatIcsUtc(end)}`,
    `SUMMARY:${escapeIcsText(event.title)}`,
    ...(location ? [`LOCATION:${escapeIcsText(location)}`] : []),
    ...(descParts.length > 0 ? [`DESCRIPTION:${escapeIcsText(descParts.join('\n'))}`] : []),
    ...(link ? [`URL:${link}`] : []),
    'END:VEVENT',
    'END:VCALENDAR',
  ];

  return `${lines.map(foldIcsLine).join('\r\n')}\r\n`;
}

export function downloadEventIcs(event: IcsEvent, options: IcsOptions = {}): void {
  const ics = buildEventIcsContent(event, options);
  const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  const safeName = (event.slug || 'lumio-show').replace(/[^a-zA-Z0-9_-]+/g, '-');
  anchor.href = url;
  anchor.download = `${safeName}.ics`;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
