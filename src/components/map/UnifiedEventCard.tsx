'use client';

import { ChevronDown, ChevronUp, ExternalLink, Navigation, Ticket, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { getCityDisplayName } from '@/lib/cities';
import type { DatePreset, EventTypeFilter } from '@/lib/events/query';
import type { EventDetailResponse, EventListItem } from '@/lib/events/types';
import type { Locale, Messages } from '@/lib/i18n';
import { DEFAULT_POSTER_URL, getDisplayPosterUrl } from '@/lib/posters/proxy';
import {
  buildTicketSerial,
  EVENT_TYPE_TOKENS,
  formatCstDateTime,
  formatCstShortDate,
  formatEditorialDate,
  formatPlatformLabel,
  formatPriceRange,
} from './formatters';
import { PosterFrame } from './PosterFrame';
import { RollText } from '../ui/RollText';

interface UnifiedEventCardProps {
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

export function UnifiedEventCard({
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
}: UnifiedEventCardProps) {
  const [collapsed, setCollapsed] = useState(false);
  const [batchState, setBatchState] = useState<{ count: number; total: number }>({
    count: INITIAL_BATCH,
    total: events.length,
  });
  const [relatedState, setRelatedState] = useState<{
    slug: string;
    items: EventListItem[];
  }>({ slug: '', items: [] });

  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const sentinelRef = useRef<HTMLDivElement | null>(null);

  const visibleCount =
    batchState.total === events.length ? batchState.count : INITIAL_BATCH;

  // Fetch sibling shows at the same venue for Detail mode
  useEffect(() => {
    if (!selectedEvent) return;
    const targetSlug = selectedEvent.slug;
    const controller = new AbortController();

    fetch(`/api/events/${encodeURIComponent(targetSlug)}`, {
      signal: controller.signal,
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: EventDetailResponse | null) => {
        if (!controller.signal.aborted && data?.relatedAtVenue) {
          setRelatedState({ slug: targetSlug, items: data.relatedAtVenue });
        }
      })
      .catch(() => {
        // ignore abort or transient network error
      });

    return () => controller.abort();
  }, [selectedEvent]);

  // Seamless infinite auto-scroll via IntersectionObserver
  useEffect(() => {
    const sentinel = sentinelRef.current;
    const root = scrollContainerRef.current;
    if (!sentinel || !root) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setBatchState((prev) => {
            const currentCount = prev.total === events.length ? prev.count : INITIAL_BATCH;
            if (currentCount >= events.length) return prev;
            return {
              count: Math.min(events.length, currentCount + BATCH_STEP),
              total: events.length,
            };
          });
        }
      },
      { root, rootMargin: '240px', threshold: 0 },
    );

    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [events.length, collapsed, selectedEvent]);

  const relatedAtVenue =
    selectedEvent && relatedState.slug === selectedEvent.slug
      ? relatedState.items
      : [];

  const isDetail = Boolean(selectedEvent);
  const effectiveCollapsed = collapsed && !isDetail;
  const displayedEvents = events.slice(0, visibleCount);

  // Build removable active filter chips
  const activeChips: Array<{ key: string; label: string; onClear: () => void }> = [];
  if (selectedCity !== 'all') {
    activeChips.push({
      key: 'city',
      label: getCityDisplayName(selectedCity, locale),
      onClear: onClearCity,
    });
  }
  if (fromDate || toDate) {
    activeChips.push({
      key: 'range',
      label: `${fromDate || '…'} → ${toDate || '…'}`,
      onClear: onClearDate,
    });
  } else if (selectedDate !== 'all') {
    const dateLabels: Record<Exclude<DatePreset, 'all'>, string> = {
      tonight: t.filters.tonight,
      weekend: t.filters.weekend,
      '30d': t.filters.next30d,
    };
    activeChips.push({
      key: 'date',
      label: dateLabels[selectedDate],
      onClear: onClearDate,
    });
  }
  if (selectedType !== 'all') {
    activeChips.push({
      key: 'type',
      label: t.filters[selectedType],
      onClear: onClearType,
    });
  }
  if (searchQuery.trim()) {
    activeChips.push({
      key: 'q',
      label: `“${searchQuery.trim()}”`,
      onClear: onClearSearch,
    });
  }

  // Collapsed Rectangular Dock (Rebellion 0px sharp industrial bar)
  if (effectiveCollapsed) {
    const previewAvatars = events.slice(0, 3);
    return (
      <div className="pointer-events-auto fixed bottom-4 left-3 z-20 sm:left-5">
        <button
          type="button"
          onClick={() => setCollapsed(false)}
          aria-expanded={false}
          aria-label={t.list.expand}
          className="group inline-flex h-12 cursor-pointer items-center gap-2.5 rounded-none border border-[var(--surface-border)] bg-[var(--surface-panel)] px-3 text-[var(--surface-ink)] backdrop-blur-md transition-colors duration-200 hover:bg-[var(--surface-invert-bg)] hover:text-[var(--surface-invert-ink)]"
        >
          {previewAvatars.length > 0 && (
            <span className="flex gap-1">
              {previewAvatars.map((ev) => {
                const thumb = getDisplayPosterUrl(ev.posterUrl, 120) ?? DEFAULT_POSTER_URL;
                return (
                  <span
                    key={ev.id}
                    className="inline-block h-6 w-6 overflow-hidden border border-[var(--surface-border-subtle)] bg-[#161616]"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={thumb} alt="" className="h-full w-full object-cover" />
                  </span>
                );
              })}
            </span>
          )}
          <span className="text-[20px] leading-none font-medium tracking-[-0.02em]">
            <RollText>① {t.list.kicker}</RollText>
          </span>
          <span className="bg-[#E51919] px-1.5 py-0.5 text-[11px] font-medium text-[#EFEFEF] tabular-nums">
            {events.length}
          </span>
          <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>
    );
  }

  // Mode A: Rebellion's Dark #161616 Slightly-Tilted Two-Column Editorial Detail Modal
  if (isDetail && selectedEvent) {
    const isXhs = selectedEvent.sourcePlatform === 'xiaohongshu';
    return (
      <section
        aria-label={selectedEvent.title}
        className="rr-detail-tilt pointer-events-auto fixed inset-x-3 bottom-3 z-30 flex max-h-[78dvh] flex-col overflow-hidden rounded-none border border-[#EFEFEF]/30 bg-[#161616] text-[#EFEFEF] shadow-[0_24px_60px_rgba(0,0,0,0.65)] sm:inset-x-auto sm:bottom-6 sm:left-6 sm:max-h-[min(560px,74dvh)] sm:w-[min(720px,calc(100vw-48px))]"
      >
        {/* Top Metadata Slash Strip */}
        <div className="flex h-10 shrink-0 items-center justify-between gap-2 border-b border-[#EFEFEF]/18 px-3.5 text-[10px] text-[#999999] uppercase">
          <div className="flex min-w-0 items-center gap-1.5 overflow-hidden">
            <span
              className={`inline-flex shrink-0 items-center border px-1.5 py-0.5 text-[10px] font-semibold uppercase ${EVENT_TYPE_TOKENS[selectedEvent.eventType].pillClass}`}
            >
              {t.filters[selectedEvent.eventType]}
            </span>
            <span className="truncate border border-[#EFEFEF]/20 px-1.5 py-0.5 text-[#EFEFEF]/85">
              {formatPlatformLabel(selectedEvent.sourcePlatform, locale)}
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-2.5">
            <span className="hidden sm:inline">{t.list.entryPass}</span>
            <button
              type="button"
              onClick={onCloseDetail}
              aria-label={t.drawer.close}
              className="inline-flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center border border-[#EFEFEF]/25 text-[#EFEFEF] transition-colors hover:bg-[#EFEFEF] hover:text-[#161616]"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Two-Column Editorial Split on Desktop, Vertical Stack on Mobile */}
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden sm:flex-row">
          {/* Left Portrait Flyer Column */}
          <div className="shrink-0 border-b border-[#EFEFEF]/15 p-3 sm:w-[232px] sm:border-r sm:border-b-0">
            <PosterFrame
              posterUrl={selectedEvent.posterUrl}
              title={selectedEvent.title}
              serial={buildTicketSerial(selectedEvent)}
              imageWidth={720}
              className="h-44 w-full sm:h-full sm:min-h-[300px]"
              priority
            />
          </div>

          {/* Right Monospace Typography & Actions Column */}
          <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-x-hidden">
            <div className="rr-detail-fade min-h-0 flex-1 space-y-3.5 overflow-x-hidden overflow-y-auto p-4 pb-8">
              <div className="min-w-0">
                <h2 className="break-words text-base font-semibold leading-snug tracking-tight text-[#EFEFEF] uppercase sm:text-lg">
                  {selectedEvent.title}
                </h2>
              </div>

              <dl className="grid grid-cols-1 gap-2.5 border-t border-[#EFEFEF]/15 pt-3 sm:grid-cols-2 sm:gap-3">
                <div className="min-w-0">
                  <dt className="text-[10px] text-[#999999] uppercase">
                    {t.drawer.dateTimeLabel}
                  </dt>
                  <dd className="mt-1 break-words text-xs font-semibold text-[#EFEFEF] tabular-nums">
                    {formatCstDateTime(selectedEvent.startTime, locale)}
                  </dd>
                </div>
                <div className="min-w-0">
                  <dt className="text-[10px] text-[#999999] uppercase">
                    {t.drawer.venueLabel}
                  </dt>
                  <dd className="mt-1 break-words text-xs font-semibold text-[#EFEFEF]">
                    {locale === 'zh' ? selectedEvent.cityZh : selectedEvent.cityEn} ·{' '}
                    {selectedEvent.venueName}
                  </dd>
                  {selectedEvent.address && (
                    <dd className="mt-0.5 break-words text-[10px] leading-snug text-[#999999]">
                      {selectedEvent.address}
                    </dd>
                  )}
                </div>
                <div className="min-w-0">
                  <dt className="text-[10px] text-[#999999] uppercase">
                    {t.drawer.admissionLabel}
                  </dt>
                  <dd className="mt-1 break-words text-sm font-semibold text-[#EFEFEF] tabular-nums">
                    {formatPriceRange(selectedEvent.priceMin, selectedEvent.priceMax, t, locale)}
                  </dd>
                </div>
                <div className="min-w-0">
                  <dt className="text-[10px] text-[#999999] uppercase">
                    {t.drawer.serialLabel}
                  </dt>
                  <dd className="mt-1 break-words text-xs text-[#999999]">
                    {buildTicketSerial(selectedEvent)}
                  </dd>
                </div>
              </dl>

              {selectedEvent.coordPrecision === 'city_fallback' && (
                <p className="break-words border border-amber-400/35 bg-amber-400/10 px-2.5 py-1.5 text-[10px] text-amber-200 uppercase">
                  {t.drawer.coordNoteCityFallback}
                </p>
              )}

              {selectedEvent.artists.length > 0 && (
                <div className="min-w-0">
                  <div className="text-[10px] text-[#999999] uppercase">
                    / {t.drawer.artists} /
                  </div>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {selectedEvent.artists.map((artist) => (
                      <button
                        key={artist}
                        type="button"
                        onClick={() => onSelectArtist(artist)}
                        className="max-w-full cursor-pointer break-words rounded-none border border-[#EFEFEF]/25 px-2 py-0.5 text-left text-[11px] font-medium text-[#EFEFEF] uppercase transition-colors hover:border-[#EFEFEF] hover:bg-[#EFEFEF] hover:text-[#161616]"
                      >
                        {artist}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {relatedAtVenue.length > 0 && (
                <div className="min-w-0 border-t border-[#EFEFEF]/15 pt-2.5">
                  <div className="mb-1.5 text-[10px] text-[#999999] uppercase">
                    / {t.drawer.moreAtVenue} /
                  </div>
                  <div className="space-y-1">
                    {relatedAtVenue.slice(0, 3).map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => onSelectEvent(item)}
                        className="flex w-full min-w-0 cursor-pointer items-center justify-between gap-2 overflow-hidden border border-[#EFEFEF]/15 px-2.5 py-1.5 text-left text-[11px] transition-colors hover:border-[#EFEFEF]/60"
                      >
                        <span className="min-w-0 flex-1 truncate font-medium text-[#EFEFEF] uppercase">
                          {item.title}
                        </span>
                        <span className="shrink-0 text-[10px] text-[#999999] tabular-nums">
                          {formatCstShortDate(item.startTime, locale)}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Sharp Modal Action Footer with Signature [⏎ BACK] */}
            <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-[#EFEFEF]/20 bg-[#111111] px-3.5 py-2.5">
              <a
                href={`https://uri.amap.com/marker?position=${selectedEvent.lng},${selectedEvent.lat}&name=${encodeURIComponent(selectedEvent.venueName)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-8 shrink-0 items-center justify-center gap-1 whitespace-nowrap border border-[#EFEFEF]/30 px-2.5 text-[11px] font-medium text-[#EFEFEF] uppercase transition-colors hover:border-[#EFEFEF]"
              >
                <Navigation className="h-3 w-3" aria-hidden="true" />
                <span>{t.drawer.openInAmap}</span>
              </a>

              {selectedEvent.ticketUrl ? (
                <a
                  href={selectedEvent.ticketUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex h-8 min-w-[120px] flex-1 items-center justify-center gap-1.5 whitespace-nowrap border border-[#EFEFEF] bg-[#EFEFEF] px-3 text-[11px] font-semibold text-[#161616] uppercase transition-opacity hover:opacity-85"
                >
                  <Ticket className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span className="truncate">{isXhs ? t.list.viewPost : t.drawer.getTickets}</span>
                  <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
                </a>
              ) : (
                <span className="inline-flex h-8 min-w-[100px] flex-1 items-center justify-center whitespace-nowrap border border-[#EFEFEF]/15 px-2 text-[11px] text-[#999999] uppercase">
                  {t.drawer.noTicketLink}
                </span>
              )}

              <button
                type="button"
                onClick={() => {
                  setCollapsed(false);
                  onCloseDetail();
                }}
                className="inline-flex h-8 shrink-0 cursor-pointer items-center justify-center whitespace-nowrap border border-[#EFEFEF] bg-transparent px-3 text-[11px] font-semibold text-[#EFEFEF] uppercase transition-colors hover:bg-[#EFEFEF] hover:text-[#161616]"
              >
                {t.drawer.backLabel}
              </button>
            </div>
          </div>
        </div>
      </section>
    );
  }

  // Mode B: Nearby Events Print-Proof Roster (4 Corner Registration Dots + [SEE MORE] hover)
  return (
    <section
      aria-label={t.list.kicker}
      className="pointer-events-auto fixed bottom-3 left-3 right-3 z-20 flex max-h-[46dvh] flex-col overflow-hidden rounded-none border border-[var(--surface-border)] bg-[var(--surface-panel)] text-[var(--surface-ink)] backdrop-blur-xl sm:bottom-5 sm:left-5 sm:right-auto sm:max-h-[68dvh] sm:w-[392px]"
    >
      {/* Sharp Roster Header */}
      <div className="flex shrink-0 items-end justify-between border-b border-[var(--surface-border-subtle)] px-3.5 pt-3 pb-2.5">
        <div className="flex items-end gap-2">
          <h2 className="text-[22px] leading-[0.95] font-medium tracking-[-0.03em] sm:text-[28px]">
            ① {t.list.kicker}
          </h2>
          <span className="mb-1 bg-[#E51919] px-1.5 py-0.5 text-[11px] font-medium text-[#EFEFEF] tabular-nums">
            {events.length}
          </span>
        </div>

        <button
          type="button"
          onClick={() => setCollapsed(true)}
          aria-expanded
          aria-label={t.list.collapse}
          className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-none border border-[var(--surface-border-subtle)] text-[var(--surface-ink)] transition-colors hover:border-[var(--surface-border)] hover:bg-[var(--surface-invert-bg)] hover:text-[var(--surface-invert-ink)]"
        >
          <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>

      {/* Removable Active Filter Chips */}
      {activeChips.length > 0 && (
        <div className="flex shrink-0 flex-wrap gap-1.5 border-b border-[var(--surface-border-subtle)] px-3.5 py-2">
          {activeChips.map((chip) => (
            <button
              key={chip.key}
              type="button"
              onClick={chip.onClear}
              className="inline-flex cursor-pointer items-center gap-1 rounded-none border border-[var(--surface-border)] bg-[var(--surface-muted-fill)] px-2 py-0.5 text-[10px] font-semibold uppercase transition-colors hover:border-[#E51919] hover:text-[#E51919]"
            >
              <span>{chip.label}</span>
              <X className="h-3 w-3" aria-hidden="true" />
            </button>
          ))}
        </div>
      )}

      {/* Infinite-Scroll Poster Grid with Rebellion Registration Dots */}
      {/* Phones: one swipeable row so the map stays visible. Desktop: 2-col grid. */}
      <div
        ref={scrollContainerRef}
        className="min-h-0 flex-1 snap-x snap-mandatory overflow-x-auto overflow-y-hidden overscroll-x-contain p-3 sm:snap-none sm:overflow-x-hidden sm:overflow-y-auto sm:p-4"
      >
        {loading ? (
          <div className="grid grid-cols-2 gap-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="space-y-2">
                <div className="aspect-[4/5] animate-pulse border border-[var(--surface-border-subtle)] bg-[var(--surface-muted-fill)]" />
                <div className="h-3 w-2/3 animate-pulse bg-[var(--surface-muted-fill)]" />
                <div className="h-3 w-full animate-pulse bg-[var(--surface-muted-fill)]" />
              </div>
            ))}
          </div>
        ) : !dbConfigured ? (
          <div className="border border-[var(--surface-border-subtle)] bg-[var(--surface-muted-fill)] p-4 text-xs">
            <div className="font-semibold uppercase">{t.list.emptyDbTitle}</div>
            <p className="mt-1 leading-relaxed text-[var(--surface-secondary)]">
              {t.list.emptyDbBody}
            </p>
          </div>
        ) : events.length === 0 ? (
          <div className="border border-[var(--surface-border-subtle)] bg-[var(--surface-muted-fill)] p-4 text-xs">
            <div className="font-semibold uppercase">{t.list.emptyTitle}</div>
            <p className="mt-1 leading-relaxed text-[var(--surface-secondary)]">
              {t.list.emptyBody}
            </p>
          </div>
        ) : (
          <>
            <div className="flex gap-3 sm:grid sm:grid-cols-2 sm:gap-4">
              {displayedEvents.map((ev) => (
                <button
                  key={ev.id}
                  type="button"
                  onClick={() => onSelectEvent(ev)}
                  onMouseEnter={() => onHoverEvent(ev.id)}
                  onMouseLeave={() => onHoverEvent(null)}
                  className="group flex w-[38vw] max-w-[180px] shrink-0 cursor-pointer snap-start flex-col text-left focus-visible:outline-2 focus-visible:outline-[#E51919] sm:w-auto sm:max-w-none"
                >
                  {/* Signature 4-corner 5px Rebellion Registration Dots */}
                  <div className="relative w-full p-1">
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute top-0 left-0 h-[5px] w-[5px] bg-[var(--surface-ink)]"
                    />
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute top-0 right-0 h-[5px] w-[5px] bg-[var(--surface-ink)]"
                    />
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute bottom-0 left-0 h-[5px] w-[5px] bg-[var(--surface-ink)]"
                    />
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute right-0 bottom-0 h-[5px] w-[5px] bg-[var(--surface-ink)]"
                    />
                    <PosterFrame
                      posterUrl={ev.posterUrl}
                      title={ev.title}
                      serial={buildTicketSerial(ev)}
                      imageWidth={360}
                      showSeeMoreHover
                      seeMoreLabel={t.list.seeMore}
                    />
                  </div>

                  <div className="mt-1.5 flex items-center justify-between gap-1 text-[10px] font-semibold uppercase tabular-nums">
                    <span className="shrink-0 text-[#E51919]">
                      {formatEditorialDate(ev.startTime, locale)}
                    </span>
                    <span className="truncate text-[var(--surface-secondary)]">
                      {locale === 'zh' ? ev.cityZh : ev.cityEn}
                    </span>
                  </div>
                  <div className="mt-0.5 line-clamp-1 text-[11px] font-semibold uppercase text-[var(--surface-ink)] group-hover:underline">
                    {ev.title}
                  </div>
                  <div className="mt-0.5 flex items-center justify-between gap-1 text-[10px] text-[var(--surface-muted)] uppercase">
                    <span className="truncate">{ev.venueName}</span>
                    <span className="shrink-0 tabular-nums">
                      {formatPriceRange(ev.priceMin, ev.priceMax, t, locale)}
                    </span>
                  </div>
                </button>
              ))}
              <div
                ref={sentinelRef}
                className="h-full w-4 shrink-0 sm:col-span-2 sm:h-4 sm:w-full"
                aria-hidden="true"
              />
            </div>
          </>
        )}
      </div>
    </section>
  );
}
