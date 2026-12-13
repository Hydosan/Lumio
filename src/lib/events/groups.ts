export type ShowGroupKey = 'today' | 'tomorrow' | 'thisWeek' | 'later';

const DAY_MS = 24 * 60 * 60 * 1000;
const cstDay = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Shanghai',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});
const cstWeekday = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Shanghai', weekday: 'short' });
const WEEKDAY_INDEX: Record<string, number> = { Mon: 0, Tue: 1, Wed: 2, Thu: 3, Fri: 4, Sat: 5, Sun: 6 };

/** Days between two YYYY-MM-DD strings (b - a). */
function dayDiff(a: string, b: string): number {
  return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / DAY_MS);
}

/** Which listing group a show falls in, using Shanghai calendar days (weeks end Sunday). */
export function showGroupFor(startIso: string, now: Date): ShowGroupKey {
  const today = cstDay.format(now);
  const diff = dayDiff(today, cstDay.format(new Date(startIso)));
  if (diff <= 0) return 'today';
  if (diff === 1) return 'tomorrow';
  const daysLeftInWeek = 6 - (WEEKDAY_INDEX[cstWeekday.format(now)] ?? 0);
  return diff <= daysLeftInWeek ? 'thisWeek' : 'later';
}

/** Groups shows (already sorted by start time) in display order, skipping empty groups. */
export function groupShowsByDay<T extends { startTime: string }>(
  shows: T[],
  now: Date,
): Array<{ key: ShowGroupKey; items: T[] }> {
  const order: ShowGroupKey[] = ['today', 'tomorrow', 'thisWeek', 'later'];
  const buckets = new Map<ShowGroupKey, T[]>(order.map((k) => [k, []]));
  for (const show of shows) buckets.get(showGroupFor(show.startTime, now))!.push(show);
  return order.map((key) => ({ key, items: buckets.get(key)! })).filter((g) => g.items.length > 0);
}

const cstMonth = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit' });

export interface ListGroup<T> {
  /** 'today' | 'tomorrow' | 'thisWeek' | 'nextWeek' | 'YYYY-MM' */
  key: string;
  /** For month groups: the calendar year and month (1-12). */
  month?: { year: number; month: number };
  items: T[];
}

/**
 * Groups for the long show lists: today, tomorrow, the rest of this week,
 * next week, then one group per calendar month (Shanghai time, weeks end
 * Sunday). Shows must already be sorted by start time.
 */
export function groupShowsForList<T extends { startTime: string }>(shows: T[], now: Date): Array<ListGroup<T>> {
  const today = cstDay.format(now);
  const daysLeftInWeek = 6 - (WEEKDAY_INDEX[cstWeekday.format(now)] ?? 0);
  const groups: Array<ListGroup<T>> = [];
  const byKey = new Map<string, ListGroup<T>>();
  for (const show of shows) {
    const start = new Date(show.startTime);
    const diff = dayDiff(today, cstDay.format(start));
    let key: string;
    let month: ListGroup<T>['month'];
    if (diff <= 0) key = 'today';
    else if (diff === 1) key = 'tomorrow';
    else if (diff <= daysLeftInWeek) key = 'thisWeek';
    else if (diff <= daysLeftInWeek + 7) key = 'nextWeek';
    else {
      key = cstMonth.format(start).slice(0, 7);
      month = { year: Number(key.slice(0, 4)), month: Number(key.slice(5, 7)) };
    }
    let group = byKey.get(key);
    if (!group) {
      group = { key, ...(month ? { month } : {}), items: [] };
      byKey.set(key, group);
      groups.push(group);
    }
    group.items.push(show);
  }
  return groups;
}
