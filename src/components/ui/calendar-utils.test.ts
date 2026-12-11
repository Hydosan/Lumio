import { describe, expect, it } from 'vitest';
import {
  buildCalendarCells,
  formatCalendarDisplay,
  isDateInRange,
  parseDateKey,
  parseTimeParts,
  toDateKey,
} from '@/components/ui/calendar-utils';

describe('calendar-utils', () => {
  it('parses valid YYYY-MM-DD keys and rejects invalid month/day ranges', () => {
    expect(parseDateKey('2026-05-09')).toEqual({ y: 2026, m: 4, d: 9 });
    expect(parseDateKey('2026-13-01')).toBeNull();
    expect(parseDateKey('2026-05-00')).toBeNull();
    expect(parseDateKey('invalid')).toBeNull();
    expect(toDateKey(2026, 4, 9)).toBe('2026-05-09');
  });

  it('guards NaN and out-of-range times in parseTimeParts', () => {
    expect(parseTimeParts('19:30')).toEqual({ hour: 19, minute: 30 });
    expect(parseTimeParts('20')).toEqual({ hour: 20, minute: 0 });
    expect(parseTimeParts('xx:yy')).toEqual({ hour: 20, minute: 0 });
    expect(parseTimeParts('99:75')).toEqual({ hour: 23, minute: 59 });
  });

  it('formats zh and en dates cleanly with optional time', () => {
    expect(formatCalendarDisplay('2026-05-09', 'zh', false)).toBe('2026年5月9日');
    expect(formatCalendarDisplay('2026-05-09', 'en', false)).toBe('09 MAY 2026');
    expect(formatCalendarDisplay('2026-05-09T20', 'en', true)).toBe('09 MAY 2026 20:00');
  });

  it('builds 42-cell Monday-first month grid with leading/trailing nulls', () => {
    // 2026-05-01 is a Friday (Monday offset = 4) -> 4 leading nulls, 31 days, 7 trailing nulls
    const cells = buildCalendarCells(2026, 4);
    expect(cells).toHaveLength(42);
    expect(cells.slice(0, 4).every((c) => c === null)).toBe(true);
    expect(cells[4]).toEqual({ key: '2026-05-01', day: 1 });
    expect(cells[34]).toEqual({ key: '2026-05-31', day: 31 });
    expect(cells.slice(35).every((c) => c === null)).toBe(true);
  });

  it('evaluates inclusive range membership regardless of bound order', () => {
    expect(isDateInRange('2026-05-10', '2026-05-01', '2026-05-15')).toBe(true);
    expect(isDateInRange('2026-05-10', '2026-05-15', '2026-05-01')).toBe(true);
    expect(isDateInRange('2026-05-20', '2026-05-01', '2026-05-15')).toBe(false);
    expect(isDateInRange('2026-05-10', '2026-05-01', '')).toBe(false);
  });
});
