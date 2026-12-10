import { resolveChinaCity } from '@/lib/cities';
import { extractKnownRapArtists, isRapEvent } from './rap-classifier';

export const EVERYINFRA_SOCIAL_ENDPOINT = 'https://api.everyinfra.com/api/v1/social';

export const DEFAULT_XIAOHONGSHU_KEYWORDS = [
  '中文说唱 演出 livehouse',
  '说唱巡演 官宣',
  '说唱专场 livehouse',
  '地下说唱 派对 演出',
  'hiphop livehouse 演出',
  '说唱音乐节 阵容',
];

export function getXiaohongshuKeywords(envValue = process.env.XIAOHONGSHU_KEYWORDS): string[] {
  if (!envValue?.trim()) {
    return DEFAULT_XIAOHONGSHU_KEYWORDS;
  }
  const parsed = envValue
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  return parsed.length > 0 ? parsed : DEFAULT_XIAOHONGSHU_KEYWORDS;
}

export type EveryInfraXhsAction = 'search' | 'note' | 'comments' | 'profile' | 'user_posts';

export interface EveryInfraSocialResponse<T = XiaohongshuNoteRaw> {
  results?: T[] | T | null;
  next_page_token?: string | null;
  billing?: {
    charged_usd?: number | null;
  } | null;
  error?: {
    code?: string;
    message?: string;
    next_steps?: string[];
  };
}

export interface XiaohongshuTopic {
  name?: string | null;
  topic_id?: string | null;
}

export interface XiaohongshuNoteRaw {
  id: string;
  url: string;
  title?: string | null;
  text?: string | null;
  posted_at?: string | null;
  image_url?: string | null;
  images?: string[] | null;
  author_name?: string | null;
  author_id?: string | null;
  ip_location?: string | null;
  tags?: string[] | null;
  topics?: XiaohongshuTopic[] | null;
  is_video?: boolean | null;
  is_goods_note?: boolean | null;
}

export interface ParsedXiaohongshuEvent {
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

export interface EveryInfraCallResult<T> {
  rows: T[];
  nextPageToken: string | null;
  chargedUsd: number;
}

export interface EveryInfraClientOptions {
  apiKey?: string;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
}

export async function callEveryInfraXiaohongshu<T = XiaohongshuNoteRaw>(
  action: EveryInfraXhsAction,
  params: Record<string, unknown>,
  options: EveryInfraClientOptions = {},
): Promise<EveryInfraCallResult<T>> {
  const apiKey = options.apiKey?.trim() || process.env.EVERYINFRA_API_KEY?.trim();
  if (!apiKey) {
    throw new Error('EVERYINFRA_API_KEY is missing');
  }

  const fetchImpl = options.fetchImpl ?? fetch;
  const timeoutMs = options.timeoutMs ?? 45_000;

  const res = await fetchImpl(EVERYINFRA_SOCIAL_ENDPOINT, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      platform: 'xiaohongshu',
      action,
      params,
    }),
    signal: AbortSignal.timeout(timeoutMs),
  });

  const data = (await res.json()) as EveryInfraSocialResponse<T>;

  if (!res.ok || res.status >= 400) {
    const code = data?.error?.code ? `${data.error.code}: ` : '';
    const msg = data?.error?.message || `HTTP ${res.status}`;
    const steps = data?.error?.next_steps?.length ? ` (${data.error.next_steps.join(' ')})` : '';
    throw new Error(`EveryInfra XHS ${action} failed [${res.status}] ${code}${msg}${steps}`);
  }

  const rawResults = data.results;
  const rows: T[] = Array.isArray(rawResults)
    ? rawResults
    : rawResults && typeof rawResults === 'object'
      ? [rawResults]
      : [];

  return {
    rows,
    nextPageToken: data.next_page_token ?? null,
    chargedUsd: Number(data.billing?.charged_usd ?? 0) || 0,
  };
}

export async function searchXiaohongshuNotes(
  keyword: string,
  options: EveryInfraClientOptions & {
    sort?: 'relevance' | 'newest' | 'most_liked' | 'most_commented' | 'most_collected';
    pageToken?: string;
  } = {},
): Promise<EveryInfraCallResult<XiaohongshuNoteRaw>> {
  const params: Record<string, unknown> = {
    keyword,
    sort: options.sort ?? 'newest',
  };
  if (options.pageToken) {
    params.page_token = options.pageToken;
  }
  return callEveryInfraXiaohongshu<XiaohongshuNoteRaw>('search', params, options);
}

export async function fetchXiaohongshuNoteDetail(
  url: string,
  options: EveryInfraClientOptions = {},
): Promise<{ note: XiaohongshuNoteRaw | null; chargedUsd: number }> {
  // Pass url verbatim with xsec_token query parameter preserved
  const result = await callEveryInfraXiaohongshu<XiaohongshuNoteRaw>(
    'note',
    { url: url.trim() },
    options,
  );
  return {
    note: result.rows[0] ?? null,
    chargedUsd: result.chargedUsd,
  };
}

const RESALE_NOISE_REGEX =
  /出票|求票|转票|收票|让票|低价出|原价出|打折出|代抢|代拍|黄牛|闲置票|转让门票/;

const RECAP_OR_LIFESTYLE_REGEX =
  /回顾|repo|直拍|穿搭|ootd|歌单|盘点|拼车|找搭子|求搭子|现场vlog|reaction|开箱|测评|仿妆/i;

const LIVE_SHOW_INTENT_REGEX =
  /livehouse|巡演|专场|音乐节|演唱会|开票|售票|购票|票价|演出时间|演出日期|早鸟|预售|全价|vip|showstart|秀动|大麦|猫眼|派对|party|站\b/i;

export function isLikelyXiaohongshuShowNote(note: XiaohongshuNoteRaw): boolean {
  if (!note.id || !note.url) return false;
  if (note.is_goods_note) return false;

  const title = (note.title ?? '').trim();
  const text = (note.text ?? '').trim();
  const tagsText = (note.tags ?? []).join(' ');
  const combined = `${title} ${text} ${tagsText}`.trim();
  if (!combined) return false;

  if (RESALE_NOISE_REGEX.test(combined)) {
    return false;
  }

  const hasExplicitBookingSignal = /开票|售票|购票|票价|早鸟|预售|演出时间|秀动|大麦|巡演|专场/.test(
    combined,
  );
  if (RECAP_OR_LIFESTYLE_REGEX.test(combined) && !hasExplicitBookingSignal) {
    return false;
  }

  if (!LIVE_SHOW_INTENT_REGEX.test(combined)) {
    return false;
  }

  return isRapEvent(
    {
      title: title || text.slice(0, 60),
      artists: extractKnownRapArtists(combined),
      rawDescription: combined,
    },
    { trustedHipHop: false },
  );
}

function toCstDateParts(date: Date): { year: number; month: number; day: number } {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Shanghai',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  return {
    year: Number(parts.find((p) => p.type === 'year')?.value ?? '2026'),
    month: Number(parts.find((p) => p.type === 'month')?.value ?? '1'),
    day: Number(parts.find((p) => p.type === 'day')?.value ?? '1'),
  };
}

function buildValidatedCstDate(
  year: number,
  month: number,
  day: number,
  hour = 20,
  minute = 0,
): Date | null {
  if (month < 1 || month > 12 || day < 1 || day > 31 || hour < 0 || hour > 23 || minute < 0 || minute > 59) {
    return null;
  }
  const iso = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}T${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}:00+08:00`;
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return null;

  // Guard calendar overflow (e.g. Feb 30 rolling into March)
  const check = toCstDateParts(parsed);
  if (check.year !== year || check.month !== month || check.day !== day) {
    return null;
  }
  return parsed;
}

export function parseChineseEventDateTime(
  text: string,
  referenceDate: Date = new Date(),
): { startTime: Date; endTime: Date | null } | null {
  if (!text) return null;

  const refCst = toCstDateParts(referenceDate);
  let year: number | null = null;
  let month: number | null = null;
  let day: number | null = null;
  let dateMatchIndex = -1;
  let dateMatchEnd = 0;

  const fullMatch = text.match(/(\d{4})\s*[年./-]\s*(\d{1,2})\s*[月./-]\s*(\d{1,2})\s*日?/);
  if (fullMatch) {
    year = Number(fullMatch[1]);
    month = Number(fullMatch[2]);
    day = Number(fullMatch[3]);
    dateMatchIndex = fullMatch.index ?? 0;
    dateMatchEnd = dateMatchIndex + fullMatch[0].length;
  } else {
    const mdZh = text.match(/(\d{1,2})\s*月\s*(\d{1,2})\s*日/);
    if (mdZh) {
      month = Number(mdZh[1]);
      day = Number(mdZh[2]);
      dateMatchIndex = mdZh.index ?? 0;
      dateMatchEnd = dateMatchIndex + mdZh[0].length;
    } else {
      const mdSlash = text.match(/(?:^|[\s|·@：(（])(\d{1,2})[./](\d{1,2})(?=[\s|·)：）~至,-]|$)/);
      if (mdSlash) {
        month = Number(mdSlash[1]);
        day = Number(mdSlash[2]);
        dateMatchIndex = mdSlash.index ?? 0;
        dateMatchEnd = dateMatchIndex + mdSlash[0].length;
      }
    }
  }

  if (month === null || day === null) {
    return null;
  }

  if (year === null) {
    year = refCst.year;
    const tentative = buildValidatedCstDate(year, month, day, 20, 0);
    if (tentative && tentative.getTime() < referenceDate.getTime() - 60 * 24 * 60 * 60 * 1000) {
      year += 1;
    }
  }

  // Look for HH:MM or HH:MM-HH:MM within 48 chars after date match
  const nearby = text.slice(dateMatchEnd, dateMatchEnd + 48);
  const timeMatch = nearby.match(/(\d{1,2})[：:](\d{2})(?:\s*[-~至]\s*(\d{1,2})[：:](\d{2}))?/);

  const startHour = timeMatch ? Number(timeMatch[1]) : 20;
  const startMinute = timeMatch ? Number(timeMatch[2]) : 0;
  const startTime = buildValidatedCstDate(year, month, day, startHour, startMinute);
  if (!startTime) return null;

  let endTime: Date | null = null;
  if (timeMatch && timeMatch[3] && timeMatch[4]) {
    const candidateEnd = buildValidatedCstDate(
      year,
      month,
      day,
      Number(timeMatch[3]),
      Number(timeMatch[4]),
    );
    if (candidateEnd && candidateEnd.getTime() > startTime.getTime()) {
      endTime = candidateEnd;
    }
  }

  return { startTime, endTime };
}

const KNOWN_VENUE_PATTERN =
  /([^\s，,。：:【】[\]()（）「」|]{2,22}(?:Livehouse|LIVEHOUSE|livehouse|Live House|MAO|疆进酒|瓦肆|VAS|育音堂|正火艺术中心|小酒馆|声音共和|太空间|乐空间|福浪|NuSpace|CH8|CH8冇独|EchoPark|大麦66|Modernsky|MODERN SKY LAB|体育馆|体育场|演艺中心|大舞台|奥体中心|Club|CLUB|club))/i;

function extractVenueName(text: string, cityZh: string, hasShowBookingSignal: boolean): string | null {
  const labeled = text.match(/(?:场地|场馆|地点|演出地点|地址)\s*[：:]\s*([^\n\r|｜]{2,40})/);
  if (labeled) {
    const raw = labeled[1]
      .trim()
      .replace(/^[\u4e00-\u9fa5]{2,4}\s*[-－—·]\s*/, '')
      .split(/[（(]/)[0]
      .trim();
    if (raw.length >= 2) {
      return raw.slice(0, 60);
    }
  }

  const venueMatch = text.match(KNOWN_VENUE_PATTERN);
  if (venueMatch) {
    return venueMatch[1].trim().slice(0, 60);
  }

  if (hasShowBookingSignal) {
    return `${cityZh} Livehouse`;
  }

  return null;
}

function extractCity(text: string): ReturnType<typeof resolveChinaCity> {
  const cityStation = text.match(/([\u4e00-\u9fa5]{2,5})\s*站/);
  if (cityStation) {
    const found = resolveChinaCity(cityStation[1]);
    if (found) return found;
  }

  const bracketed = text.match(/[【\[]([^【】\[\]]{2,8})[】\]]/);
  if (bracketed) {
    const found = resolveChinaCity(bracketed[1]);
    if (found) return found;
  }

  const labeledCity = text.match(/(?:城市|坐标|地点)\s*[：:]\s*([^\s\n\r,，|·]{2,12})/);
  if (labeledCity) {
    const found = resolveChinaCity(labeledCity[1]);
    if (found) return found;
  }

  return resolveChinaCity(text);
}

function extractArtistsFromText(title: string, text: string): string[] {
  const collected: string[] = [];
  const labeled = text.match(/(?:艺人|嘉宾|阵容|Lineup|参演|演出阵容)\s*[：:]\s*([^\n\r]{1,140})/i);
  if (labeled) {
    for (const part of labeled[1].split(/[/、，,|｜]/)) {
      const cleaned = part.trim();
      if (cleaned && cleaned !== '待定' && cleaned !== '未知' && cleaned.length <= 40) {
        collected.push(cleaned);
      }
    }
  }

  for (const known of extractKnownRapArtists(`${title} ${text}`)) {
    if (!collected.some((existing) => existing.toLowerCase() === known.toLowerCase())) {
      collected.push(known);
    }
  }

  return collected.slice(0, 12);
}

function extractPriceRange(text: string): { priceMin: number | null; priceMax: number | null } {
  if (/免费|free entry|免票/i.test(text)) {
    return { priceMin: 0, priceMax: 0 };
  }

  const nums: number[] = [];
  const priceLine = text.match(/(?:票价|门票|早鸟|预售|全价|VIP)[^\n\r]{0,80}/i)?.[0] ?? text;
  const currencyMatches = priceLine.matchAll(/(?:¥|￥|RMB\s*)(\d{2,5})|(\d{2,5})\s*元/gi);
  for (const m of currencyMatches) {
    const val = Number(m[1] ?? m[2]);
    if (Number.isFinite(val) && val >= 20 && val <= 15000) {
      nums.push(val);
    }
  }

  if (nums.length === 0) return { priceMin: null, priceMax: null };
  if (nums.length === 1) return { priceMin: nums[0], priceMax: null };
  const min = Math.min(...nums);
  const max = Math.max(...nums);
  return { priceMin: min, priceMax: max > min ? max : null };
}

function pickPosterUrl(note: XiaohongshuNoteRaw): string | null {
  const candidates = [...(note.images ?? []), ...(note.image_url ? [note.image_url] : [])];
  for (const candidate of candidates) {
    if (!candidate) continue;
    try {
      const parsed = new URL(candidate.trim());
      if (parsed.protocol === 'https:') {
        return candidate.trim();
      }
    } catch {
      // skip invalid URL
    }
  }
  return null;
}

export function parseXiaohongshuNoteToEvent(
  note: XiaohongshuNoteRaw,
  options: { now?: Date } = {},
): ParsedXiaohongshuEvent | null {
  if (!note.id || !note.url || note.is_goods_note) return null;

  const title = (note.title ?? '').trim() || (note.text ?? '').split(/[\n\r]/)[0]?.trim() || '';
  const body = (note.text ?? '').trim();
  const tags = (note.tags ?? []).join(' ');
  const combined = `${title}\n${body}\n${tags}`.trim();
  if (!title || !combined) return null;

  if (RESALE_NOISE_REGEX.test(combined)) return null;
  if (!LIVE_SHOW_INTENT_REGEX.test(combined)) return null;

  const artists = extractArtistsFromText(title, body);
  if (
    !isRapEvent(
      {
        title,
        artists,
        rawDescription: combined,
      },
      { trustedHipHop: false },
    )
  ) {
    return null;
  }

  const now = options.now ?? new Date();
  const parsedDates = parseChineseEventDateTime(combined, now);
  if (!parsedDates) return null;

  const minMs = now.getTime() - 24 * 60 * 60 * 1000;
  const maxMs = now.getTime() + 18 * 30 * 24 * 60 * 60 * 1000;
  const startMs = parsedDates.startTime.getTime();
  if (startMs < minMs || startMs > maxMs) {
    return null;
  }

  const cityMeta = extractCity(`${title}\n${body}`);
  if (!cityMeta) return null;

  const hasShowBookingSignal = /票价|早鸟|预售|全价|购票|开票|售票|演出时间|阵容|Lineup|专场|巡演/i.test(
    combined,
  );
  const venueName = extractVenueName(combined, cityMeta.cityZh, hasShowBookingSignal);
  if (!venueName) return null;

  const { priceMin, priceMax } = extractPriceRange(body || combined);

  return {
    sourceEventId: note.id,
    title: title.slice(0, 140),
    artists,
    startTime: parsedDates.startTime,
    endTime: parsedDates.endTime,
    cityZh: cityMeta.cityZh,
    cityEn: cityMeta.cityEn,
    venueName,
    priceMin,
    priceMax,
    posterUrl: pickPosterUrl(note),
    ticketUrl: note.url.trim(),
    rawDescription: body.slice(0, 1000) || title,
  };
}
