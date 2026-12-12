import type { Locale } from '@/lib/i18n';

export const DEFAULT_TIME = '20:00';
export const MONTHS_EN = [
  'JAN',
  'FEB',
  'MAR',
  'APR',
  'MAY',
  'JUN',
  'JUL',
  'AUG',
  'SEP',
  'OCT',
  'NOV',
  'DEC',
] as const;

export function pad(n: number): string {
  return String(n).padStart(2, '0');
}

export function toDateKey(y: number, m: number, d: number): string {
  return `${y}-${pad(m + 1)}-${pad(d)}`;
}

export function parseDateKey(key: string): { y: number; m: number; d: number } | null {
  const match = key.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return null;
  const y = Number(match[1]);
  const m = Number(match[2]) - 1;
  const d = Number(match[3]);
  if (!Number.isFinite(y) || m < 0 || m > 11 || d < 1 || d > 31) return null;
  return { y, m, d };
}

/** Parses `HH:mm` into finite clamped hour/minute integers with a safe 20:00 fallback. */
export function parseTimeParts(timePart?: string): { hour: number; minute: number } {
  const [rawH, rawM] = (timePart || DEFAULT_TIME).split(':');
  const h = Number(rawH);
  const m = Number(rawM);
  return {
    hour: Number.isFinite(h) ? Math.min(23, Math.max(0, Math.trunc(h))) : 20,
    minute: Number.isFinite(m) ? Math.min(59, Math.max(0, Math.trunc(m))) : 0,
  };
}

/** Today's calendar date in China Standard Time, matching the rest of the site. */
export function todayKeyCst(): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Shanghai',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
  return `${get('year')}-${get('month')}-${get('day')}`;
}

export function formatCalendarDisplay(value: string, locale: Locale, withTime: boolean): string {
  const [datePart, timePart] = value.split('T');
  const parsed = parseDateKey(datePart ?? '');
  if (!parsed) return '';
  const base =
    locale === 'zh'
      ? `${parsed.y}年${parsed.m + 1}月${parsed.d}日`
      : `${pad(parsed.d)} ${MONTHS_EN[parsed.m]} ${parsed.y}`;
  if (!withTime) return base;
  const { hour, minute } = parseTimeParts(timePart);
  return `${base} ${pad(hour)}:${pad(minute)}`;
}

/** Builds a 42-cell Monday-first calendar grid for `(year, month)` (`month` is 0-indexed). */
export function buildCalendarCells(
  year: number,
  month: number,
): Array<{ key: string; day: number } | null> {
  const firstDayOffset = (new Date(year, month, 1).getDay() + 6) % 7;
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const cells: Array<{ key: string; day: number } | null> = [];

  for (let i = 0; i < 42; i += 1) {
    const dayNum = i - firstDayOffset + 1;
    if (dayNum < 1 || dayNum > daysInMonth) {
      cells.push(null);
    } else {
      cells.push({ key: toDateKey(year, month, dayNum), day: dayNum });
    }
  }
  return cells;
}

/** Returns true when `key` (`YYYY-MM-DD`) sits inside an inclusive `[start, end]` range. */
export function isDateInRange(key: string, start?: string, end?: string): boolean {
  const s = start?.slice(0, 10);
  const e = end?.slice(0, 10);
  if (!s || !e) return false;
  const low = s <= e ? s : e;
  const high = s <= e ? e : s;
  return key >= low && key <= high;
}
