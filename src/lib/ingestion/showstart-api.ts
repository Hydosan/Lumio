import { createHash } from 'node:crypto';
import { resolveChinaCity } from '@/lib/cities';
import { bd09ToGcj02 } from '@/lib/geo/coord-transform';
import {
  decodeHtmlEntities,
  parseShowstartPrice,
  parseShowstartTimeRange,
  type ParsedShowstartEvent,
} from './rsshub-showstart';

/**
 * Direct client for showstart.com's public web API: the same signed calls its
 * own website makes. Replaces the public RSSHub mirrors, which went down.
 *
 * Every outbound request goes through `fetchImpl`, so callers can count them
 * against the Workers subrequest limit.
 */

const HOST = 'https://www.showstart.com';
const APP_VERSION = '999';
const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';

const DEVICE_INFO = encodeURIComponent(
  JSON.stringify({
    vendorName: '',
    deviceMode: '',
    deviceName: '',
    systemName: '',
    systemVersion: '',
    cpuMode: ' ',
    cpuCores: '',
    cpuArch: '',
    memerySize: '',
    diskSize: '',
    network: '',
    resolution: '1920*1080',
    pixelResolution: '',
  }),
);

export interface ShowstartActivity {
  id: number | string;
  title: string;
  poster?: string;
  showTime?: string;
  cityName?: string;
  siteName?: string;
  performers?: string;
  price?: string;
}

export interface ShowstartListParams {
  cityCode: string;
  showStyle?: string;
  keyword?: string;
}

export interface ShowstartSite {
  siteId: string | null;
  name: string | null;
  cityName: string | null;
  address: string | null;
  /** GCJ-02, converted from the BD-09 coordinates the site publishes. */
  lng: number;
  lat: number;
}

function md5(input: string): string {
  return createHash('md5').update(input).digest('hex');
}

function randomId(length: number): string {
  const chars = '0123456789abcdefghijklmnopqrstuvwxyz';
  let out = '';
  for (let i = 0; i < length; i++) out += chars[Math.floor(Math.random() * chars.length)];
  return out;
}

/**
 * Turns a feed's stored route path (the old RSSHub form) into list params:
 * `/showstart/event/:cityCode/:showStyle?` or `/showstart/search/event/:keyword`.
 */
export function routePathToListParams(routePath: string): ShowstartListParams | null {
  const path = routePath.trim();
  const byCity = path.match(/^\/?showstart\/event\/(\d+)(?:\/(\d+))?\/?$/);
  if (byCity) {
    return { cityCode: String(Number(byCity[1])), showStyle: byCity[2] ? String(Number(byCity[2])) : undefined };
  }
  const search = path.match(/^\/?showstart\/search\/event\/([^/]+)\/?$/);
  if (search) {
    let keyword = search[1];
    try {
      keyword = decodeURIComponent(keyword);
    } catch {
      // keep the raw segment
    }
    keyword = keyword.trim();
    return keyword ? { cityCode: '0', keyword } : null;
  }
  return null;
}

export class ShowstartClient {
  private readonly deviceNo = randomId(32);
  private accessToken: string | null = null;
  private idToken: string | null = null;

  constructor(
    private readonly fetchImpl: typeof fetch = fetch,
    private readonly timeoutMs = 12_000,
  ) {}

  private cookie(): string {
    const parts = [`token=${this.deviceNo}`];
    if (this.accessToken) parts.push(`accessToken=${this.accessToken}`);
    if (this.idToken) parts.push(`idToken=${this.idToken}`);
    return parts.join('; ');
  }

  private async post<T>(path: string, payload?: Record<string, string>): Promise<T> {
    const token = this.accessToken ?? md5(String(Date.now()));
    const traceId = randomId(32) + Date.now();
    const body = payload ? JSON.stringify(payload) : '';
    const sign = md5(token + 'web' + this.deviceNo + body + path + APP_VERSION + 'web' + traceId);
    const res = await this.fetchImpl(`${HOST}/api${path}`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'user-agent': UA,
        cdeviceinfo: DEVICE_INFO,
        cdeviceno: this.deviceNo,
        cookie: this.cookie(),
        crpsign: sign,
        crtraceid: traceId,
        csappid: 'web',
        cterminal: 'web',
        cusat: token,
        cusid: '',
        cusit: '',
        cusname: '',
        cusut: '',
        cversion: APP_VERSION,
      },
      body: body || undefined,
      signal: AbortSignal.timeout(this.timeoutMs),
    });
    if (!res.ok) throw new Error(`Showstart ${path} -> HTTP ${res.status}`);
    const json = (await res.json()) as { state?: string; msg?: string; result?: unknown };
    if (json.state !== '1') {
      throw new Error(`Showstart ${path} -> state ${json.state ?? '?'} ${json.msg ?? ''}`.trim());
    }
    return json.result as T;
  }

  private async ensureToken(): Promise<void> {
    if (this.accessToken) return;
    const result = await this.post<{
      accessToken?: { access_token?: string };
      idToken?: { id_token?: string };
    }>('/waf/gettoken');
    const access = result?.accessToken?.access_token;
    if (!access) throw new Error('Showstart token response had no access token');
    this.accessToken = access;
    this.idToken = result?.idToken?.id_token ?? null;
  }

  /** One page of activities. `pageSize` up to 100 is accepted. */
  async listPage(
    params: ShowstartListParams,
    pageNo: number,
    pageSize = 100,
  ): Promise<{ items: ShowstartActivity[]; totalPage: number }> {
    await this.ensureToken();
    const payload: Record<string, string> = {
      pageNo: String(pageNo),
      pageSize: String(pageSize),
      cityCode: params.cityCode,
    };
    if (params.showStyle) payload.showStyle = params.showStyle;
    if (params.keyword) payload.keyword = params.keyword;
    const result = await this.post<{ result?: ShowstartActivity[]; totalPage?: number }>(
      '/web/activity/list',
      payload,
    );
    return {
      items: Array.isArray(result?.result) ? result.result : [],
      totalPage: Number(result?.totalPage) || 1,
    };
  }

  /** Walks pages until the last one or `maxPages`. */
  async listAll(params: ShowstartListParams, maxPages: number): Promise<ShowstartActivity[]> {
    const all: ShowstartActivity[] = [];
    for (let page = 1; page <= maxPages; page++) {
      const { items, totalPage } = await this.listPage(params, page);
      all.push(...items);
      if (items.length === 0 || page >= totalPage) break;
    }
    return all;
  }

  /** Venue block (coordinates and street address) from a public event page. */
  async fetchEventSite(eventId: string): Promise<ShowstartSite | null> {
    const res = await this.fetchImpl(`${HOST}/event/${encodeURIComponent(eventId)}`, {
      headers: { 'user-agent': UA, accept: 'text/html' },
      signal: AbortSignal.timeout(this.timeoutMs),
    });
    if (!res.ok) throw new Error(`Showstart event page ${eventId} -> HTTP ${res.status}`);
    return parseShowstartEventSite(await res.text());
  }
}

function unescapeJsString(raw: string): string {
  try {
    return JSON.parse(`"${raw}"`) as string;
  } catch {
    return raw;
  }
}

/**
 * Pulls the `site:{...}` object out of the event page's inline Nuxt state.
 * Values that the page hoists into function arguments (null, shared strings)
 * show up as bare identifiers and are treated as missing.
 */
export function parseShowstartEventSite(html: string): ShowstartSite | null {
  const start = html.indexOf('site:{');
  if (start < 0) return null;
  const end = html.indexOf('}', start);
  if (end < 0) return null;
  const block = html.slice(start + 6, end);

  const num = (key: string) => {
    const m = block.match(new RegExp(`(?:^|,)${key}:(-?\\d+(?:\\.\\d+)?)`));
    return m ? Number(m[1]) : null;
  };
  const str = (key: string) => {
    const m = block.match(new RegExp(`(?:^|,)${key}:"((?:[^"\\\\]|\\\\.)*)"`));
    return m ? unescapeJsString(m[1]).trim() || null : null;
  };

  const bdLng = num('longitude');
  const bdLat = num('latitude');
  if (bdLng === null || bdLat === null) return null;
  if (bdLng < 70 || bdLng > 140 || bdLat < 15 || bdLat > 56) return null;
  const { lng, lat } = bd09ToGcj02(bdLng, bdLat);
  const id = num('id');

  return {
    siteId: id === null ? null : String(id),
    name: str('name'),
    cityName: str('cityName'),
    address: str('address'),
    lng,
    lat,
  };
}

function splitArtists(raw?: string): string[] {
  if (!raw) return [];
  return decodeHtmlEntities(raw)
    .split(/[/、，,]/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0 && s !== '待定' && s !== '未知');
}

/** Maps a list item into the shape the sync pipeline already handles. */
export function activityToParsedEvent(
  item: ShowstartActivity,
  options: { cityHintZh?: string | null } = {},
): ParsedShowstartEvent | null {
  const id = String(item.id ?? '').trim();
  const title = decodeHtmlEntities(String(item.title ?? '')).trim();
  if (!/^\d+$/.test(id) || !title) return null;

  const times = parseShowstartTimeRange(String(item.showTime ?? ''));
  if (!times) return null;

  const cityMeta = resolveChinaCity(item.cityName ?? '') ?? resolveChinaCity(options.cityHintZh ?? '');
  if (!cityMeta) return null;

  const venueName = decodeHtmlEntities(String(item.siteName ?? '')).trim() || `${cityMeta.cityZh} Livehouse`;
  const priceText = decodeHtmlEntities(String(item.price ?? ''));
  const artists = splitArtists(item.performers);
  const { priceMin, priceMax } = parseShowstartPrice(priceText);

  const lines = [
    item.showTime ? `演出时间：${item.showTime}` : '',
    `地址：${cityMeta.cityZh} - ${venueName}`,
    artists.length ? `艺人：${artists.join('/')}` : '',
    priceText ? `票价：${priceText}` : '',
  ].filter(Boolean);

  return {
    sourceEventId: id,
    title,
    artists,
    startTime: times.startTime,
    endTime: times.endTime,
    cityZh: cityMeta.cityZh,
    cityEn: cityMeta.cityEn,
    venueName,
    priceMin,
    priceMax,
    posterUrl: item.poster?.trim() || null,
    ticketUrl: `${HOST}/event/${id}`,
    rawDescription: lines.join(' | '),
  };
}
