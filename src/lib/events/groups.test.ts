import { describe, expect, it } from 'vitest';
import { groupShowsByDay, showGroupFor } from './groups';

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
