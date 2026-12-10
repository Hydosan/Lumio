import { XMLParser } from 'fast-xml-parser';
import { resolveChinaCity } from '@/lib/cities';

export interface ParsedShowstartEvent {
  sourceEventId: string;
  title: string;
  artists: string[];
  startTime: Date;
  endTime: Date | null;
  cityZh: string;
  cityEn: string;
  venueName: string;
  priceMin: number | null;
  priceMax: number | null;
  posterUrl: string | null;
  ticketUrl: string;
  rawDescription: string;
}

export interface FetchFeedResult {
  mirrorUsed: string;
  xml: string;
}

export function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/&#(\d+);/g, (_, num: string) => {
      const code = Number(num);
      return Number.isFinite(code) ? String.fromCodePoint(code) : _;
    });
}

function stripTags(html: string): string {
  return decodeHtmlEntities(html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim());
}

function parseCstDateTime(dateStr: string, timeStr?: string): Date | null {
  const m = dateStr.match(/(\d{4})[./-](\d{1,2})[./-](\d{1,2})/);
  if (!m) return null;
  const year = m[1];
  const month = m[2].padStart(2, '0');
  const day = m[3].padStart(2, '0');

  let hour = '19';
  let minute = '30';
  if (timeStr) {
    const tm = timeStr.match(/(\d{1,2}):(\d{2})/);
    if (tm) {
      hour = tm[1].padStart(2, '0');
      minute = tm[2].padStart(2, '0');
    }
  }
  const iso = `${year}-${month}-${day}T${hour}:${minute}:00+08:00`;
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? null : d;
}

export function parseShowstartTimeRange(raw: string): { startTime: Date; endTime: Date | null } | null {
  const cleaned = raw.trim();
  const fullMatch = cleaned.match(
    /(\d{4}[./-]\d{1,2}[./-]\d{1,2})(?:\s+(\d{1,2}:\d{2}))?(?:\s*[-~至]\s*(?:(\d{4}[./-]\d{1,2}[./-]\d{1,2})\s*)?(?:(\d{1,2}[./-]\d{1,2})\s*)?(\d{1,2}:\d{2})?)?/,
  );
  if (!fullMatch) return null;

  const startDatePart = fullMatch[1];
  const startTimePart = fullMatch[2];
  const startTime = parseCstDateTime(startDatePart, startTimePart);
  if (!startTime) return null;

  const endFullDate = fullMatch[3];
  const endMonthDay = fullMatch[4];
  const endTimePart = fullMatch[5];

  let endTime: Date | null = null;
  if (endFullDate) {
    endTime = parseCstDateTime(endFullDate, endTimePart ?? '22:30');
  } else if (endMonthDay) {
    const year = startDatePart.slice(0, 4);
    endTime = parseCstDateTime(`${year}/${endMonthDay}`, endTimePart ?? '22:30');
  } else if (endTimePart) {
    endTime = parseCstDateTime(startDatePart, endTimePart);
  }

  if (endTime && endTime.getTime() < startTime.getTime()) {
    endTime = null;
  }

  return { startTime, endTime };
}

export function parseShowstartPrice(raw: string): { priceMin: number | null; priceMax: number | null } {
  if (!raw) return { priceMin: null, priceMax: null };
  if (/免费|free/i.test(raw)) {
    return { priceMin: 0, priceMax: 0 };
  }
  const nums = Array.from(raw.matchAll(/(\d+(?:\.\d+)?)/g)).map((m) => Math.round(Number(m[1])));
  if (nums.length === 0) return { priceMin: null, priceMax: null };
  if (nums.length === 1) return { priceMin: nums[0], priceMax: null };
  const min = Math.min(...nums);
  const max = Math.max(...nums);
  return { priceMin: min, priceMax: max > min ? max : null };
}

function parseArtists(raw: string): string[] {
  if (!raw) return [];
  return raw
    .split(/[/、，,]/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0 && s !== '待定' && s !== '未知');
}

function extractShowstartEventId(link: string, guid: string): string | null {
  for (const candidate of [link, guid]) {
    const m = candidate.match(/\/event\/(\d+)/);
    if (m) return m[1];
  }
  return null;
}

export function parseShowstartRssXml(
  xml: string,
  options: { cityHintZh?: string | null } = {},
): ParsedShowstartEvent[] {
  const parser = new XMLParser({
    ignoreAttributes: false,
    attributeNamePrefix: '@_',
    trimValues: true,
    processEntities: true,
  });

  const parsed = parser.parse(xml) as {
    rss?: {
      channel?: {
        item?: unknown;
      };
    };
  };

  const rawItems = parsed?.rss?.channel?.item;
  if (!rawItems) return [];
  const items = Array.isArray(rawItems) ? rawItems : [rawItems];

  const results: ParsedShowstartEvent[] = [];

  for (const item of items) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;

    const title = decodeHtmlEntities(String(rec.title ?? '').trim());
    const link = String(rec.link ?? '').trim();
    const guidRaw =
      typeof rec.guid === 'object' && rec.guid !== null
        ? String((rec.guid as Record<string, unknown>)['#text'] ?? '')
        : String(rec.guid ?? '');
    const sourceEventId = extractShowstartEventId(link, guidRaw);
    if (!title || !sourceEventId || !link) continue;

    const descriptionHtml = decodeHtmlEntities(String(rec.description ?? ''));
    const posterMatch = descriptionHtml.match(/<img[^>]+src=["']([^"']+)["']/i);
    const posterUrl = posterMatch?.[1]?.trim() || null;

    const paragraphMatches = Array.from(descriptionHtml.matchAll(/<p[^>]*>([\s\S]*?)<\/p>/gi)).map((m) =>
      stripTags(m[1]),
    );
    const lines = paragraphMatches.length > 0 ? paragraphMatches : [stripTags(descriptionHtml)];

    let timeText = '';
    let addrText = '';
    let artistText = '';
    let priceText = '';

    for (const line of lines) {
      if (line.startsWith('演出时间：') || line.startsWith('时间：')) {
        timeText = line.replace(/^(?:演出)?时间：/, '').trim();
      } else if (line.startsWith('地址：') || line.startsWith('场地：')) {
        addrText = line.replace(/^(?:地址|场地)：/, '').trim();
      } else if (line.startsWith('艺人：') || line.startsWith('音乐人：')) {
        artistText = line.replace(/^(?:艺人|音乐人)：/, '').trim();
      } else if (line.startsWith('票价：')) {
        priceText = line.replace(/^票价：/, '').trim();
      }
    }

    const parsedTimes = parseShowstartTimeRange(timeText);
    if (!parsedTimes) continue;

    let rawCity = options.cityHintZh ?? '';
    let venueName = '';
    if (addrText) {
      const dashMatch = addrText.match(/^([^-－—]+?)\s*[-－—]\s*(.+)$/);
      if (dashMatch) {
        rawCity = dashMatch[1].trim();
        venueName = dashMatch[2].trim();
      } else {
        const cityOnly = resolveChinaCity(addrText);
        if (cityOnly) {
          rawCity = cityOnly.cityZh;
        } else {
          venueName = addrText;
        }
      }
    }

    const cityMeta = resolveChinaCity(rawCity) ?? resolveChinaCity(options.cityHintZh);
    if (!cityMeta) continue;

    if (!venueName) {
      venueName = `${cityMeta.cityZh} Livehouse`;
    }

    const { priceMin, priceMax } = parseShowstartPrice(priceText);
    const artists = parseArtists(artistText);

    results.push({
      sourceEventId,
      title,
      artists,
      startTime: parsedTimes.startTime,
      endTime: parsedTimes.endTime,
      cityZh: cityMeta.cityZh,
      cityEn: cityMeta.cityEn,
      venueName,
      priceMin,
      priceMax,
      posterUrl,
      ticketUrl: link,
      rawDescription: lines.join(' | '),
    });
  }

  return results;
}

export function getRsshubBaseUrls(envValue = process.env.RSSHUB_BASE_URLS): string[] {
  const raw = envValue?.trim() || 'https://rsshub.rssforever.com,https://rsshub.app';
  return raw
    .split(',')
    .map((u) => u.trim().replace(/\/+$/, ''))
    .filter((u) => u.startsWith('http://') || u.startsWith('https://'));
}

export async function fetchShowstartFeed(
  routePath: string,
  options: { baseUrls?: string[]; fetchImpl?: typeof fetch; timeoutMs?: number } = {},
): Promise<FetchFeedResult> {
  const baseUrls = options.baseUrls ?? getRsshubBaseUrls();
  const fetchImpl = options.fetchImpl ?? fetch;
  const timeoutMs = options.timeoutMs ?? 12_000;
  const normalizedRoute = routePath.startsWith('/') ? routePath : `/${routePath}`;

  const errors: string[] = [];

  for (const base of baseUrls) {
    const url = `${base}${normalizedRoute}`;
    try {
      const res = await fetchImpl(url, {
        headers: {
          'User-Agent': 'RapMapCN/1.0 (+https://github.com/rapmap-cn)',
          Accept: 'application/rss+xml, application/xml, text/xml',
        },
        signal: AbortSignal.timeout(timeoutMs),
      });

      if (!res.ok) {
        errors.push(`${base} -> HTTP ${res.status}`);
        continue;
      }

      const xml = await res.text();
      if (!xml.includes('<rss') && !xml.includes('<feed')) {
        errors.push(`${base} -> non-RSS body`);
        continue;
      }

      return { mirrorUsed: base, xml };
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      errors.push(`${base} -> ${msg}`);
    }
  }

  throw new Error(`All RSSHub mirrors failed for ${normalizedRoute}: ${errors.join('; ')}`);
}
