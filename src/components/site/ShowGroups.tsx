import { groupShowsForList, type ListGroup } from '@/lib/events/groups';
import type { EventListItem } from '@/lib/events/types';
import { getMessages, type Locale, type Messages } from '@/lib/i18n';
import { GroupJumpStrip } from './GroupJumpStrip';
import { ShowCard } from './ShowCard';

/** Posters in the first row or two (five columns on wide screens). */
const EAGER_POSTERS = 5;
/** Groups longer than this show the first ones and fold the rest away. */
const FOLD_AFTER = 12;

function groupLabel(group: ListGroup<EventListItem>, t: Messages, locale: Locale, now: Date): string {
  switch (group.key) {
    case 'today':
      return t.list.groupToday;
    case 'tomorrow':
      return t.list.groupTomorrow;
    case 'thisWeek':
      return t.list.groupThisWeek;
    case 'nextWeek':
      return t.extra.groupNextWeek;
  }
  const { year, month } = group.month!;
  const thisYear = Number(new Intl.DateTimeFormat('en', { timeZone: 'Asia/Shanghai', year: 'numeric' }).format(now));
  if (locale === 'zh') return year !== thisYear ? `${year}年${month}月` : `${month}月`;
  const date = new Date(Date.UTC(year, month - 1, 15));
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'UTC',
    month: 'long',
    ...(year !== thisYear ? { year: 'numeric' } : {}),
  }).format(date);
}

/**
 * Shows in date groups (today, tomorrow, this week, next week, then by
 * month), each a poster grid, with a sticky strip of chips to jump between
 * groups. Long groups show their first shows and fold the rest behind a button.
 */
export function ShowGroups({
  shows,
  locale,
  showCity = true,
}: {
  shows: EventListItem[];
  locale: Locale;
  showCity?: boolean;
}) {
  const t = getMessages(locale);
  const now = new Date();
  const groups = groupShowsForList(shows, now).map((g) => ({
    ...g,
    id: `g-${g.key}`,
    label: groupLabel(g, t, locale, now),
  }));
  const firstGroupKey = groups[0]?.key;
  const card = (show: EventListItem, i: number, key: string) => (
    <ShowCard
      key={show.id}
      show={show}
      locale={locale}
      showCity={showCity}
      priority={key === firstGroupKey && i < EAGER_POSTERS}
    />
  );
  const grid = 'grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5';

  return (
    <>
      <GroupJumpStrip
        label={t.extra.jumpTo}
        groups={groups.map((g) => ({ id: g.id, label: g.label, count: g.items.length }))}
      />
      {groups.map((group) => {
        const shown = group.items.slice(0, FOLD_AFTER);
        const rest = group.items.slice(FOLD_AFTER);
        return (
          <section
            key={group.key}
            id={group.id}
            aria-label={group.label}
            className="mt-10 scroll-mt-28 [contain-intrinsic-size:auto_900px] [content-visibility:auto] first-of-type:mt-6 sm:scroll-mt-32"
          >
            <h2 className="flex items-baseline justify-between border-b border-[#161616] pt-3 pb-2 text-[22px] leading-none font-medium tracking-[-0.02em] sm:text-[28px]">
              <span>{group.label}</span>
              <span className="text-[16px] text-[#161616]/45 tabular-nums">{group.items.length}</span>
            </h2>
            <div className={`mt-5 ${grid}`}>{shown.map((s, i) => card(s, i, group.key))}</div>
            {rest.length > 0 && (
              <details className="group/fold mt-8">
                <summary className="rr-btn rr-press inline-flex h-11 cursor-pointer list-none items-center border border-[#161616] px-4 text-[15px] font-medium group-open/fold:hidden [&::-webkit-details-marker]:hidden">
                  {t.extra.showAllInGroup.replace('{n}', String(group.items.length))}
                </summary>
                <div className={grid}>{rest.map((s, i) => card(s, FOLD_AFTER + i, group.key))}</div>
              </details>
            )}
          </section>
        );
      })}
    </>
  );
}
