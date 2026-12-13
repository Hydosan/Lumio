import { describe, expect, it } from 'vitest';
import { groupShowsByDay, groupShowsForList, showGroupFor } from './groups';

// Friday 2026-12-11, 22:00 in Shanghai (14:00 UTC)
const now = new Date('2026-12-11T14:00:00Z');

describe('showGroupFor', () => {
  it('uses Shanghai calendar days, not UTC', () => {
    // 23:30 Shanghai on the 11th is still today; 00:30 on the 12th is tomorrow
    expect(showGroupFor('2026-12-11T15:30:00Z', now)).toBe('today');
    expect(showGroupFor('2026-12-11T16:30:00Z', now)).toBe('tomorrow');
  });

  it('puts the rest of the week (through Sunday) in thisWeek, then later', () => {
    expect(showGroupFor('2026-12-13T12:00:00Z', now)).toBe('thisWeek'); // Sunday
    expect(showGroupFor('2026-12-14T12:00:00Z', now)).toBe('later'); // Monday
  });

  it('treats shows that already started today as today', () => {
    expect(showGroupFor('2026-12-11T02:00:00Z', now)).toBe('today');
  });
});

describe('groupShowsByDay', () => {
  it('keeps order and drops empty groups', () => {
    const groups = groupShowsByDay(
      [
        { id: 'a', startTime: '2026-12-11T12:00:00Z' },
        { id: 'b', startTime: '2026-12-20T12:00:00Z' },
        { id: 'c', startTime: '2026-12-21T12:00:00Z' },
      ],
      now,
    );
    expect(groups.map((g) => [g.key, g.items.map((i) => i.id)])).toEqual([
      ['today', ['a']],
      ['later', ['b', 'c']],
    ]);
  });
});

describe('groupShowsForList', () => {
  // Wednesday 2026-12-16, 10:00 in Shanghai
  const now = new Date('2026-12-16T02:00:00Z');
  const at = (d: string) => ({ startTime: `${d}T12:00:00Z` });
  it('splits into days, weeks, then months', () => {
    const groups = groupShowsForList(
      [at('2026-12-16'), at('2026-12-17'), at('2026-12-19'), at('2026-12-22'), at('2026-12-28'), at('2027-01-05'), at('2027-02-01')],
      now,
    );
    expect(groups.map((g) => [g.key, g.items.length])).toEqual([
      ['today', 1],
      ['tomorrow', 1],
      ['thisWeek', 1],
      ['nextWeek', 1],
      ['2026-12', 1],
      ['2027-01', 1],
      ['2027-02', 1],
    ]);
    expect(groups[5].month).toEqual({ year: 2027, month: 1 });
  });
});
