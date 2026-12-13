import type { EventListItem } from '@/lib/events/types';
import { showTitle } from '@/lib/events/display';
import type { Locale } from '@/lib/i18n';
import { withLang } from '@/lib/site';
import { formatEditorialDate, formatPriceRange } from '../map/formatters';
import { PosterFrame } from '../map/PosterFrame';
import { getMessages } from '@/lib/i18n';
import { hotLabelFor } from './HotTag';
import { TransitionLink } from './TransitionLink';

const DOT = 'pointer-events-none absolute h-[5px] w-[5px] bg-[#161616]';

/** Poster card that links to the show's own page. */
export function ShowCard({
  show,
  locale,
  showCity = true,
  priority = false,
}: {
  show: EventListItem;
  locale: Locale;
  showCity?: boolean;
  /** Load the poster straight away (cards in the first screenful). */
  priority?: boolean;
}) {
  const t = getMessages(locale);
  return (
    <TransitionLink
      href={withLang(`/shows/${encodeURIComponent(show.slug)}`, locale)}
      className="rr-press group flex flex-col focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E51919]"
    >
      <div className="relative w-full p-1" data-vt-poster="">
        <span aria-hidden="true" className={`${DOT} top-0 left-0`} />
        <span aria-hidden="true" className={`${DOT} top-0 right-0`} />
        <span aria-hidden="true" className={`${DOT} bottom-0 left-0`} />
        <span aria-hidden="true" className={`${DOT} right-0 bottom-0`} />
        <PosterFrame posterUrl={show.posterUrl} title={showTitle(show, locale)} imageWidth={360} priority={priority} showSeeMoreHover seeMoreLabel={t.list.seeMore} hotLabel={hotLabelFor(show.hotArtist, t.extra.hotLabel)} />
      </div>
      <div className="mt-2 flex items-baseline justify-between gap-2 text-[12px] font-medium tabular-nums">
        <span className="shrink-0 text-[#E51919]">{formatEditorialDate(show.startTime, locale)}</span>
        {showCity && <span className="truncate text-[#161616]/60">{locale === 'zh' ? show.cityZh : show.cityEn}</span>}
      </div>
      <h3 className="mt-0.5 line-clamp-2 text-[15px] leading-[1.15] font-medium tracking-[-0.01em] decoration-1 underline-offset-2 group-hover:underline">
        {showTitle(show, locale)}
      </h3>
      <p className="mt-1 flex items-baseline justify-between gap-2 text-[12px] text-[#161616]/55">
        <span className="truncate">{show.venueName}</span>
        <span className="shrink-0 tabular-nums">{formatPriceRange(show.priceMin, show.priceMax, t, locale)}</span>
      </p>
    </TransitionLink>
  );
}
