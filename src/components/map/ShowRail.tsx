'use client';

import { ExternalLink, Navigation, Ticket, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import Link from 'next/link';
import { citySlug, getCityDisplayName } from '@/lib/cities';
import { groupShowsByDay, type ShowGroupKey } from '@/lib/events/groups';
import type { DatePreset, EventTypeFilter } from '@/lib/events/query';
import type { EventType } from '@/db/schema';
import type { EventDetailResponse, EventListItem } from '@/lib/events/types';
import type { Locale, Messages } from '@/lib/i18n';
import {
  buildTicketSerial,
  formatCstDateTime,
  formatCstShortDate,
  formatEditorialDate,
  formatPlatformLabel,
  formatPriceRange,
} from './formatters';
import { PosterFrame } from './PosterFrame';
import { ExpandablePoster } from '../site/ExpandablePoster';
import { RollText } from '../ui/RollText';

interface ShowRailProps {
  events: EventListItem[];
  loading: boolean;
  dbConfigured: boolean;
  selectedEvent: EventListItem | null;
  selectedCity: string;
  selectedType: EventTypeFilter;
  selectedDate: DatePreset;
  fromDate: string;
  toDate: string;
  searchQuery: string;
  onClearCity: () => void;
  onClearType: () => void;
  onClearDate: () => void;
  onClearSearch: () => void;
  onSelectEvent: (event: EventListItem) => void;
  onCloseDetail: () => void;
  onSelectArtist: (artist: string) => void;
  onHoverEvent: (eventId: string | null) => void;
  locale: Locale;
  t: Messages;
}

const INITIAL_BATCH = 12;
const BATCH_STEP = 16;

/** Type pills printed on paper: ink, crimson and a cool blue. */
const TYPE_PILL: Record<EventType, string> = {
  livehouse: 'border-[#161616] text-[#161616]',
  concert: 'border-[#E51919] text-[#E51919]',
  festival: 'border-[#1d6fa5] text-[#1d6fa5]',
};

function useIsDesktop(): boolean {
  return useSyncExternalStore(
    (onChange) => {
      const mq = window.matchMedia('(min-width: 1024px)');
      mq.addEventListener('change', onChange);
      return () => mq.removeEventListener('change', onChange);
    },
    () => window.matchMedia('(min-width: 1024px)').matches,
    () => true,
  );
}

/** Four 5px ink squares at the corners, like registration marks on a print proof. */
function RegistrationDots() {
  const base = 'pointer-events-none absolute h-[5px] w-[5px] bg-[#161616]';
  return (
    <>
      <span aria-hidden="true" className={`${base} top-0 left-0`} />
      <span aria-hidden="true" className={`${base} top-0 right-0`} />
      <span aria-hidden="true" className={`${base} bottom-0 left-0`} />
      <span aria-hidden="true" className={`${base} right-0 bottom-0`} />
    </>
  );
}

function ShowCard({
  ev,
  locale,
  t,
  onSelect,
  onHover,
  className,
}: {
  ev: EventListItem;
  locale: Locale;
  t: Messages;
  onSelect: (ev: EventListItem) => void;
  onHover: (id: string | null) => void;
  className?: string;
}) {
  return (
    <button
      type="button"
      onClick={() => onSelect(ev)}
      onMouseEnter={() => onHover(ev.id)}
      onMouseLeave={() => onHover(null)}
      onFocus={() => onHover(ev.id)}
      onBlur={() => onHover(null)}
      className={`group flex cursor-pointer flex-col text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E51919] ${className ?? ''}`}
    >
      <div className="relative w-full p-1">
        <RegistrationDots />
        <PosterFrame
          posterUrl={ev.posterUrl}
          title={ev.title}
          serial={buildTicketSerial(ev)}
          imageWidth={360}
          showSeeMoreHover
          seeMoreLabel={t.list.seeMore}
        />
      </div>
      <div className="mt-2 flex items-baseline justify-between gap-2 text-[12px] font-medium tabular-nums">
        <span className="shrink-0 text-[#E51919]">{formatEditorialDate(ev.startTime, locale)}</span>
        <span className="truncate text-[#161616]/60">{locale === 'zh' ? ev.cityZh : ev.cityEn}</span>
      </div>
      <div className="mt-0.5 line-clamp-2 text-[14px] leading-[1.15] font-medium tracking-[-0.01em] text-[#161616] decoration-1 underline-offset-2 group-hover:underline">
        {ev.title}
      </div>
      <div className="mt-1 truncate text-[12px] text-[#161616]/55">{ev.venueName}</div>
    </button>
  );
}

/** Phone and tablet card: small poster beside the text, so the rail stays short. */
function CompactShowCard({
  ev,
  locale,
  t,
  onSelect,
}: {
  ev: EventListItem;
  locale: Locale;
  t: Messages;
  onSelect: (ev: EventListItem) => void;
}) {
  return (
    <button
      type="button"
      onClick={() => onSelect(ev)}
      className="group flex w-[248px] shrink-0 snap-start cursor-pointer gap-3 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E51919] sm:w-[300px]"
    >
      <div className="relative w-[68px] shrink-0 p-1 sm:w-[88px]">
        <RegistrationDots />
        <PosterFrame posterUrl={ev.posterUrl} title={ev.title} imageWidth={120} />
      </div>
      <div className="flex min-w-0 flex-1 flex-col py-0.5">
        <div className="flex items-baseline justify-between gap-2 text-[12px] font-medium tabular-nums">
          <span className="shrink-0 text-[#E51919]">{formatEditorialDate(ev.startTime, locale)}</span>
          <span className="truncate text-[#161616]/60">{locale === 'zh' ? ev.cityZh : ev.cityEn}</span>
        </div>
        <div className="mt-1 line-clamp-2 text-[15px] leading-[1.15] font-medium tracking-[-0.01em] text-[#161616] sm:text-[16px]">
          {ev.title}
        </div>
        <div className="mt-auto truncate pt-1 text-[12px] text-[#161616]/60">{ev.venueName}</div>
        <div className="truncate text-[12px] font-medium tabular-nums">
          {formatPriceRange(ev.priceMin, ev.priceMax, t, locale)}
        </div>
      </div>
    </button>
  );
}

export function ShowRail({
  events,
  loading,
  dbConfigured,
  selectedEvent,
  selectedCity,
  selectedType,
  selectedDate,
  fromDate,
  toDate,
  searchQuery,
  onClearCity,
  onClearType,
  onClearDate,
  onClearSearch,
  onSelectEvent,
  onCloseDetail,
  onSelectArtist,
  onHoverEvent,
  locale,
  t,
}: ShowRailProps) {
  const isDesktop = useIsDesktop();
  const [now] = useState(() => new Date());
  const [batchState, setBatchState] = useState({ count: INITIAL_BATCH, total: events.length });
  const [relatedState, setRelatedState] = useState<{ slug: string; items: EventListItem[] }>({
    slug: '',
    items: [],
  });
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const sentinelRef = useRef<HTMLDivElement | null>(null);
  const shellRef = useRef<HTMLElement | null>(null);
  const hasSelection = selectedEvent !== null;

  // Phones and tablets: the map frame ends just above the rail, however tall
  // the rail is (chips, detail view), so nothing is hidden behind it
  useEffect(() => {
    const shell = shellRef.current;
    const host = shell?.closest('main');
    if (!shell || !host || isDesktop) return;
    const ro = new ResizeObserver(() => {
      host.style.setProperty('--rail-h', `${Math.round(shell.getBoundingClientRect().height)}px`);
    });
    ro.observe(shell);
    return () => ro.disconnect();
  }, [isDesktop, hasSelection]);

  const visibleCount = batchState.total === events.length ? batchState.count : INITIAL_BATCH;
  const displayed = useMemo(() => events.slice(0, visibleCount), [events, visibleCount]);
  const groups = useMemo(() => groupShowsByDay(displayed, now), [displayed, now]);

  // Other shows at the same venue, for the detail view
  useEffect(() => {
    if (!selectedEvent) return;
    const slug = selectedEvent.slug;
    const controller = new AbortController();
    fetch(`/api/events/${encodeURIComponent(slug)}`, { signal: controller.signal })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: EventDetailResponse | null) => {
        if (!controller.signal.aborted && data?.relatedAtVenue) {
          setRelatedState({ slug, items: data.relatedAtVenue });
        }
      })
      .catch(() => {
        // Aborted or offline: the detail view simply shows no related shows.
      });
    return () => controller.abort();
  }, [selectedEvent]);

  // Load more shows as the sentinel scrolls into view
  useEffect(() => {
    const sentinel = sentinelRef.current;
    const root = scrollRef.current;
    if (!sentinel || !root) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        setBatchState((prev) => {
          const current = prev.total === events.length ? prev.count : INITIAL_BATCH;
          if (current >= events.length) return prev;
          return { count: Math.min(events.length, current + BATCH_STEP), total: events.length };
        });
      },
      { root, rootMargin: '320px', threshold: 0 },
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [events.length, selectedEvent, isDesktop, loading]);

  // A new selection starts the detail view at its top
  useEffect(() => {
    if (selectedEvent) scrollRef.current?.scrollTo({ top: 0 });
  }, [selectedEvent]);

  const relatedAtVenue =
    selectedEvent && relatedState.slug === selectedEvent.slug ? relatedState.items : [];

  const activeChips: Array<{ key: string; label: string; onClear: () => void }> = [];
  if (selectedCity !== 'all') {
    activeChips.push({ key: 'city', label: getCityDisplayName(selectedCity, locale), onClear: onClearCity });
  }
  if (fromDate || toDate) {
    activeChips.push({ key: 'range', label: `${fromDate || '…'} – ${toDate || '…'}`, onClear: onClearDate });
  } else if (selectedDate !== 'all') {
    const dateLabels: Record<Exclude<DatePreset, 'all'>, string> = {
      tonight: t.filters.tonight,
      weekend: t.filters.weekend,
      '30d': t.filters.next30d,
    };
    activeChips.push({ key: 'date', label: dateLabels[selectedDate], onClear: onClearDate });
  }
  if (selectedType !== 'all') {
    activeChips.push({ key: 'type', label: t.filters[selectedType], onClear: onClearType });
  }
  if (searchQuery.trim()) {
    activeChips.push({ key: 'q', label: `“${searchQuery.trim()}”`, onClear: onClearSearch });
  }

  const groupLabels: Record<ShowGroupKey, string> = {
    today: t.list.groupToday,
    tomorrow: t.list.groupTomorrow,
    thisWeek: t.list.groupThisWeek,
    later: t.list.groupLater,
  };

  const shell = `pointer-events-auto fixed z-20 flex flex-col bg-[var(--rr-paper)] text-[#161616] inset-x-0 bottom-0 border-t border-[#161616] lg:top-[65px] lg:right-auto lg:h-auto lg:w-[400px] lg:border-t-0 ${
    selectedEvent ? 'h-[64dvh]' : 'h-auto'
  }`;

  // ── Detail view: the selected show, printed on the same paper ──
  if (selectedEvent) {
    const ev = selectedEvent;
    const isXhs = ev.sourcePlatform === 'xiaohongshu';
    return (
      <section ref={shellRef} aria-label={ev.title} className={shell}>
        <div className="flex shrink-0 items-center justify-between gap-2 px-3 pt-3 pb-2 sm:px-5">
          <button
            type="button"
            onClick={onCloseDetail}
            className="rr-btn group cursor-pointer border border-[#161616] px-2.5 py-1 text-[14px] font-medium"
          >
            <RollText>← {t.list.allShowsBack}</RollText>
          </button>
          <div className="flex min-w-0 items-center gap-1.5 text-[12px] font-medium">
            <span className={`shrink-0 border px-1.5 py-0.5 ${TYPE_PILL[ev.eventType]}`}>
              {t.filters[ev.eventType]}
            </span>
            <span className="truncate text-[#161616]/55">{formatPlatformLabel(ev.sourcePlatform, locale)}</span>
            <button
              type="button"
              onClick={onCloseDetail}
              aria-label={t.drawer.close}
              className="ml-1 inline-flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center border border-[#161616]/25 transition-colors hover:border-[#161616] hover:bg-[#161616] hover:text-[#efefef] lg:hidden"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>

        <div ref={scrollRef} className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 pb-6 sm:px-5">
          <div className="grid grid-cols-[minmax(0,38%)_minmax(0,1fr)] gap-4 pt-2 lg:grid-cols-1">
            <div className="relative p-1">
              <RegistrationDots />
              <ExpandablePoster posterUrl={ev.posterUrl} title={ev.title} locale={locale}>
                <PosterFrame
                  posterUrl={ev.posterUrl}
                  title={ev.title}
                  serial={buildTicketSerial(ev)}
                  imageWidth={720}
                  priority
                />
              </ExpandablePoster>
            </div>
            <div className="min-w-0">
              <p className="text-[14px] font-medium text-[#E51919] tabular-nums">
                {formatCstDateTime(ev.startTime, locale)}
              </p>
              <h2 className="mt-1 text-[26px] leading-[0.95] font-medium tracking-[-0.03em] break-words sm:text-[32px]">
                {ev.title}
              </h2>
              <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[14px] font-medium">
                <Link
                  href={`/shows/${encodeURIComponent(ev.slug)}${locale === 'en' ? '?lang=en' : ''}`}
                  className="underline decoration-1 underline-offset-[3px] hover:text-[#E51919]"
                >
                  {t.pages.fullPage}
                </Link>
                <Link
                  href={`/cities/${citySlug(ev.cityZh)}${locale === 'en' ? '?lang=en' : ''}`}
                  className="underline decoration-1 underline-offset-[3px] hover:text-[#E51919]"
                >
                  {locale === 'zh' ? ev.cityZh : ev.cityEn}
                </Link>
              </div>
            </div>
          </div>

          <dl className="mt-5 grid grid-cols-2 border-t border-[#161616]">
            <div className="col-span-2 border-b border-[#161616]/20 py-2.5">
              <dt className="text-[12px] text-[#161616]/55">{t.drawer.venueLabel}</dt>
              <dd className="mt-0.5 text-[15px] leading-snug font-medium">
                {locale === 'zh' ? ev.cityZh : ev.cityEn} · {ev.venueName}
              </dd>
              {ev.address && <dd className="mt-0.5 text-[12px] leading-snug text-[#161616]/60">{ev.address}</dd>}
            </div>
            <div className="border-b border-[#161616]/20 py-2.5 pr-3">
              <dt className="text-[12px] text-[#161616]/55">{t.drawer.admissionLabel}</dt>
              <dd className="mt-0.5 text-[15px] font-medium tabular-nums">
                {formatPriceRange(ev.priceMin, ev.priceMax, t, locale)}
              </dd>
            </div>
            <div className="border-b border-l border-[#161616]/20 py-2.5 pl-3">
              <dt className="text-[12px] text-[#161616]/55">{t.drawer.serialLabel}</dt>
              <dd className="mt-0.5 truncate text-[13px] text-[#161616]/70 tabular-nums">{buildTicketSerial(ev)}</dd>
            </div>
          </dl>

          {ev.coordPrecision === 'city_fallback' && (
            <p className="mt-3 border-l-2 border-[#E51919] pl-2.5 text-[12px] leading-snug text-[#161616]/70">
              {t.drawer.coordNoteCityFallback}
            </p>
          )}

          {ev.artists.length > 0 && (
            <div className="mt-5">
              <h3 className="text-[12px] text-[#161616]/55">{t.drawer.artists}</h3>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {ev.artists.map((artist) => (
                  <button
                    key={artist}
                    type="button"
                    onClick={() => onSelectArtist(artist)}
                    className="rr-btn group max-w-full cursor-pointer border border-[#161616] px-2 py-0.5 text-left text-[13px] font-medium break-words"
                  >
                    <RollText>{artist}</RollText>
                  </button>
                ))}
              </div>
            </div>
          )}

          {relatedAtVenue.length > 0 && (
            <div className="mt-5">
              <h3 className="text-[12px] text-[#161616]/55">{t.drawer.moreAtVenue}</h3>
              <ul className="mt-1.5 border-t border-[#161616]/20">
                {relatedAtVenue.slice(0, 4).map((item) => (
                  <li key={item.id} className="border-b border-[#161616]/20">
                    <button
                      type="button"
                      onClick={() => onSelectEvent(item)}
                      className="group flex w-full cursor-pointer items-baseline justify-between gap-3 py-2 text-left"
                    >
                      <span className="min-w-0 flex-1 truncate text-[14px] font-medium group-hover:underline">
                        {item.title}
                      </span>
                      <span className="shrink-0 text-[12px] text-[#E51919] tabular-nums">
                        {formatCstShortDate(item.startTime, locale)}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>

        <div className="grid shrink-0 grid-cols-[1fr_auto] gap-2 border-t border-[#161616] px-3 pt-3 pb-[max(12px,env(safe-area-inset-bottom))] sm:px-5">
          {ev.ticketUrl ? (
            <a
              href={ev.ticketUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="group inline-flex h-10 items-center justify-center gap-2 border border-[#161616] bg-[#161616] px-3 text-[14px] font-medium text-[#efefef] transition-colors hover:bg-[#E51919] hover:border-[#E51919]"
            >
              <Ticket className="h-4 w-4 shrink-0" aria-hidden="true" />
              <RollText>{isXhs ? t.list.viewPost : t.drawer.getTickets}</RollText>
              <ExternalLink className="h-3.5 w-3.5 shrink-0 opacity-70" aria-hidden="true" />
            </a>
          ) : (
            <span className="inline-flex h-10 items-center justify-center border border-[#161616]/25 px-3 text-[13px] text-[#161616]/55">
              {t.drawer.noTicketLink}
            </span>
          )}
          <a
            href={`https://uri.amap.com/marker?position=${ev.lng},${ev.lat}&name=${encodeURIComponent(ev.venueName)}`}
            target="_blank"
            rel="noopener noreferrer"
            className="rr-btn group inline-flex h-10 items-center justify-center gap-1.5 border border-[#161616] px-3 text-[14px] font-medium"
          >
            <Navigation className="h-3.5 w-3.5" aria-hidden="true" />
            <RollText>{t.drawer.openInAmap}</RollText>
          </a>
        </div>
      </section>
    );
  }

  // ── List view ──
  const emptyState = !dbConfigured
    ? { title: t.list.emptyDbTitle, body: t.list.emptyDbBody }
    : events.length === 0
      ? { title: t.list.emptyTitle, body: t.list.emptyBody }
      : null;

  return (
    <section ref={shellRef} aria-label={t.list.kicker} className={shell}>
      <div className="shrink-0 px-3 pt-3 sm:px-5 lg:pt-5">
        <div className="flex items-end justify-between gap-3">
          <h2 className="text-[26px] leading-[0.92] font-medium tracking-[-0.03em] lg:text-[clamp(36px,3vw,44px)]">
            ① {t.list.kicker}
          </h2>
          <span className="mb-0.5 text-[26px] leading-[0.92] font-medium tracking-[-0.03em] text-[#E51919] tabular-nums lg:text-[clamp(36px,3vw,44px)]">
            {loading ? '··' : events.length}
          </span>
        </div>
        {activeChips.length > 0 && (
          <div className="mt-3 flex gap-1.5 overflow-x-auto [scrollbar-width:none] lg:flex-wrap [&::-webkit-scrollbar]:hidden">
            {activeChips.map((chip) => (
              <button
                key={chip.key}
                type="button"
                onClick={chip.onClear}
                aria-label={`${chip.label} ×`}
                className="inline-flex shrink-0 cursor-pointer items-center gap-1 border border-[#161616] px-2 py-0.5 text-[13px] font-medium whitespace-nowrap transition-colors hover:border-[#E51919] hover:text-[#E51919]"
              >
                <span>{chip.label}</span>
                <X className="h-3 w-3" aria-hidden="true" />
              </button>
            ))}
          </div>
        )}
        <div className="mt-3 h-px bg-[#161616]" aria-hidden="true" />
      </div>

      <div
        ref={scrollRef}
        className={
          isDesktop
            ? 'min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-6'
            : 'snap-x snap-mandatory scroll-px-3 overflow-x-auto overflow-y-hidden overscroll-x-contain px-3 pt-3 pb-[max(12px,env(safe-area-inset-bottom))] [scrollbar-width:none] sm:scroll-px-5 sm:px-5 [&::-webkit-scrollbar]:hidden'
        }
      >
        {loading ? (
          <div className={isDesktop ? 'grid grid-cols-2 gap-x-4 gap-y-6 pt-4' : 'flex gap-4'}>
            {Array.from({ length: 4 }).map((_, i) =>
              isDesktop ? (
                <div key={i} className="space-y-2">
                  <div className="aspect-[4/5] animate-pulse bg-[#161616]/10" />
                  <div className="h-3 w-2/3 animate-pulse bg-[#161616]/10" />
                </div>
              ) : (
                <div key={i} className="flex w-[248px] shrink-0 gap-3 sm:w-[300px]">
                  <div className="aspect-[4/5] w-[68px] animate-pulse bg-[#161616]/10 sm:w-[88px]" />
                  <div className="flex-1 space-y-2 pt-1">
                    <div className="h-3 w-1/2 animate-pulse bg-[#161616]/10" />
                    <div className="h-4 w-full animate-pulse bg-[#161616]/10" />
                  </div>
                </div>
              ),
            )}
          </div>
        ) : emptyState ? (
          <div className="max-w-[320px] pt-1 pb-2 lg:pt-4">
            <p className="text-[18px] leading-tight font-medium tracking-[-0.02em]">{emptyState.title}</p>
            <p className="mt-1.5 text-[13px] leading-relaxed text-[#161616]/65">{emptyState.body}</p>
          </div>
        ) : isDesktop ? (
          <>
            {groups.map((group) => (
              <div key={group.key}>
                <h3 className="sticky top-0 z-30 flex items-baseline justify-between border-b border-[#161616]/20 bg-[var(--rr-paper)] pt-4 pb-1.5 text-[14px] font-medium">
                  <span>{groupLabels[group.key]}</span>
                  <span className="text-[#161616]/45 tabular-nums">{group.items.length}</span>
                </h3>
                <div className="grid grid-cols-2 gap-x-4 gap-y-6 pt-3 pb-2">
                  {group.items.map((ev) => (
                    <ShowCard key={ev.id} ev={ev} locale={locale} t={t} onSelect={onSelectEvent} onHover={onHoverEvent} />
                  ))}
                </div>
              </div>
            ))}
            <div ref={sentinelRef} className="h-4 w-full" aria-hidden="true" />
          </>
        ) : (
          <div className="flex gap-4">
            {displayed.map((ev) => (
              <CompactShowCard key={ev.id} ev={ev} locale={locale} t={t} onSelect={onSelectEvent} />
            ))}
            <div ref={sentinelRef} className="w-4 shrink-0" aria-hidden="true" />
          </div>
        )}
      </div>
    </section>
  );
}
