import { groupShowsByDay, type ShowGroupKey } from '@/lib/events/groups';
import type { EventListItem } from '@/lib/events/types';
import { getMessages, type Locale } from '@/lib/i18n';
import { ShowCard } from './ShowCard';

/** Posters in the first row or two (five columns on wide screens). */
const EAGER_POSTERS = 5;

/** Shows in date groups (today, tomorrow, this week, later), each a poster grid. */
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
  const labels: Record<ShowGroupKey, string> = {
    today: t.list.groupToday,
    tomorrow: t.list.groupTomorrow,
    thisWeek: t.list.groupThisWeek,
    later: t.list.groupLater,
  };
  const groups = groupShowsByDay(shows, new Date());
  // The first screenful of posters loads straight away instead of lazily
  const firstGroupKey = groups[0]?.key;
  return (
    <>
      {groups.map((group) => (
        <section key={group.key} aria-label={labels[group.key]} className="mt-10 first:mt-6">
          <h2 className="sticky top-14 z-30 flex items-baseline justify-between border-b border-[#161616] bg-[var(--rr-paper)] pt-3 pb-2 text-[22px] leading-none font-medium tracking-[-0.02em] sm:top-16 sm:text-[28px]">
            <span>{labels[group.key]}</span>
            <span className="text-[16px] text-[#161616]/45 tabular-nums">{group.items.length}</span>
          </h2>
          <div className="mt-5 grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
            {group.items.map((show, i) => (
              <ShowCard
                key={show.id}
                show={show}
                locale={locale}
                showCity={showCity}
                priority={group.key === firstGroupKey && i < EAGER_POSTERS}
              />
            ))}
          </div>
        </section>
      ))}
    </>
  );
}
