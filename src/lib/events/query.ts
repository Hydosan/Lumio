import { z } from 'zod';
import { resolveChinaCity } from '@/lib/cities';

export const EVENT_TYPE_FILTERS = ['all', 'livehouse', 'concert', 'festival'] as const;
export const DATE_PRESETS = ['all', 'tonight', 'weekend', '30d'] as const;
export const PRICE_PRESETS = ['all', 'free', '150', '300'] as const;

export type EventTypeFilter = (typeof EVENT_TYPE_FILTERS)[number];
export type DatePreset = (typeof DATE_PRESETS)[number];
export type PricePreset = (typeof PRICE_PRESETS)[number];

export const eventsQuerySchema = z.object({
  city: z.string().trim().max(40).optional(),
  type: z.enum(EVENT_TYPE_FILTERS).default('all'),
  date: z.enum(DATE_PRESETS).default('all'),
  price: z.enum(PRICE_PRESETS).default('all'),
  from: z.string().trim().optional(),
  to: z.string().trim().optional(),
  q: z.string().trim().max(120).optional(),
  bbox: z.string().trim().optional(),
  includePast: z
    .enum(['true', 'false', '1', '0'])
    .optional()
    .transform((v) => v === 'true' || v === '1'),
});

export type ParsedEventsQuery = z.infer<typeof eventsQuerySchema>;

export interface BboxBounds {
  minLng: number;
  minLat: number;
  maxLng: number;
  maxLat: number;
}

export function parseBbox(raw: string | undefined): BboxBounds | null {
  if (!raw) return null;
  const parts = raw.split(',').map((n) => Number(n.trim()));
  if (parts.length !== 4 || parts.some((n) => !Number.isFinite(n))) {
    return null;
  }
  const [minLng, minLat, maxLng, maxLat] = parts;
  if (minLng > maxLng || minLat > maxLat) return null;
  return { minLng, minLat, maxLng, maxLat };
}

function getCstCalendarParts(date: Date): {
  year: number;
  month: number;
  day: number;
  weekday: number; // 0 = Sun, 5 = Fri, 6 = Sat
} {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Shanghai',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    weekday: 'short',
  }).formatToParts(date);

  const year = Number(parts.find((p) => p.type === 'year')?.value ?? '2026');
  const month = Number(parts.find((p) => p.type === 'month')?.value ?? '1');
  const day = Number(parts.find((p) => p.type === 'day')?.value ?? '1');
  const wdStr = parts.find((p) => p.type === 'weekday')?.value ?? 'Mon';
  const map: Record<string, number> = {
    Sun: 0,
    Mon: 1,
    Tue: 2,
    Wed: 3,
    Thu: 4,
    Fri: 5,
    Sat: 6,
  };
  return { year, month, day, weekday: map[wdStr] ?? 1 };
}

function makeCstDate(year: number, month: number, day: number, hh = 0, mm = 0, ss = 0): Date {
  const m = String(month).padStart(2, '0');
  const d = String(day).padStart(2, '0');
  const h = String(hh).padStart(2, '0');
  const min = String(mm).padStart(2, '0');
  const s = String(ss).padStart(2, '0');
  return new Date(`${year}-${m}-${d}T${h}:${min}:${s}+08:00`);
}

function addDaysCst(
  base: { year: number; month: number; day: number },
  offsetDays: number,
): { year: number; month: number; day: number } {
  const noon = makeCstDate(base.year, base.month, base.day, 12, 0, 0);
  const shifted = new Date(noon.getTime() + offsetDays * 24 * 60 * 60 * 1000);
  const next = getCstCalendarParts(shifted);
  return { year: next.year, month: next.month, day: next.day };
}

/**
 * Computes exact UTC start/end bounds for China Standard Time (Asia/Shanghai) presets.
 */
export function computeCstDateWindow(
  preset: DatePreset,
  now?: Date,
): { from: Date | null; to: Date | null } {
  if (preset === 'all') {
    return { from: null, to: null };
  }

  const cst = getCstCalendarParts(now ?? new Date());

  if (preset === 'tonight') {
    const endTomorrow = addDaysCst(cst, 1);
    return {
      from: makeCstDate(cst.year, cst.month, cst.day, 0, 0, 0),
      to: makeCstDate(endTomorrow.year, endTomorrow.month, endTomorrow.day, 4, 0, 0),
    };
  }

  if (preset === 'weekend') {
    // If Fri/Sat/Sun -> current weekend through Sunday 23:59:59 CST;
    // If Mon-Thu -> upcoming Friday 17:00 CST through Sunday 23:59:59 CST.
    let friOffset = 5 - cst.weekday;
    if (cst.weekday === 0) friOffset = -2;
    if (cst.weekday === 6) friOffset = -1;

    const fri = addDaysCst(cst, friOffset);
    const sun = addDaysCst(fri, 2);

    const startOfWeekend =
      cst.weekday === 5 || cst.weekday === 6 || cst.weekday === 0
        ? makeCstDate(cst.year, cst.month, cst.day, 0, 0, 0)
        : makeCstDate(fri.year, fri.month, fri.day, 17, 0, 0);

    return {
      from: startOfWeekend,
      to: makeCstDate(sun.year, sun.month, sun.day, 23, 59, 59),
    };
  }

  // 30d
  const plus30 = addDaysCst(cst, 30);
  return {
    from: makeCstDate(cst.year, cst.month, cst.day, 0, 0, 0),
    to: makeCstDate(plus30.year, plus30.month, plus30.day, 23, 59, 59),
  };
}

export function normalizeCityFilter(cityInput: string | undefined): string | null {
  if (!cityInput) return null;
  const trimmed = cityInput.trim();
  if (!trimmed || trimmed === 'all' || trimmed === '全国') return null;
  const matched = resolveChinaCity(trimmed);
  return matched ? matched.cityZh : trimmed;
}

/**
 * Parses `YYYY-MM-DD` (or full ISO timestamp) as China Standard Time (`+08:00`)
 * start-of-day (`00:00:00`) or end-of-day (`23:59:59`).
 */
export function parseCstDateBound(
  raw: string | undefined,
  bound: 'start' | 'end',
): Date | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  const ymd = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (ymd) {
    const suffix = bound === 'start' ? 'T00:00:00+08:00' : 'T23:59:59+08:00';
    const d = new Date(`${trimmed}${suffix}`);
    return Number.isNaN(d.getTime()) ? null : d;
  }

  const parsed = new Date(trimmed);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}
