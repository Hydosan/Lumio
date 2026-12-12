/** Builds a one-event iCalendar (.ics) file for a show. */
export interface CalendarShow {
  slug: string;
  title: string;
  startTime: string;
  endTime: string | null;
  venueName: string;
  cityZh: string;
  address: string | null;
  url: string;
}

function icsDate(d: Date): string {
  return d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
}

function escapeText(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/([,;])/g, '\\$1');
}

/** Lines longer than 75 octets are folded, as RFC 5545 requires. */
function fold(line: string): string {
  const bytes = new TextEncoder().encode(line);
  if (bytes.length <= 75) return line;
  const out: string[] = [];
  let current = '';
  let size = 0;
  for (const ch of line) {
    const len = new TextEncoder().encode(ch).length;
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

export function buildShowIcs(show: CalendarShow, now = new Date()): string {
  const start = new Date(show.startTime);
  const end = show.endTime ? new Date(show.endTime) : new Date(start.getTime() + 3 * 60 * 60 * 1000);
  const location = [show.cityZh, show.venueName, show.address].filter(Boolean).join(' ');
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//LUMIO//Shows//ZH',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${show.slug}@lumio`,
    `DTSTAMP:${icsDate(now)}`,
    `DTSTART:${icsDate(start)}`,
    `DTEND:${icsDate(end)}`,
    `SUMMARY:${escapeText(show.title)}`,
    `LOCATION:${escapeText(location)}`,
    `URL:${show.url}`,
    `DESCRIPTION:${escapeText(show.url)}`,
    'END:VEVENT',
    'END:VCALENDAR',
  ];
  return lines.map(fold).join('\r\n') + '\r\n';
}
