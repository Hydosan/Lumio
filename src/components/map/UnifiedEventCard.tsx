'use client';

import {
  CalendarPlus,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ExternalLink,
  LocateFixed,
  Navigation,
  Share2,
  Star,
  Ticket,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { getCityDisplayName } from '@/lib/cities';
import { downloadEventIcs } from '@/lib/events/ics';
import type { DatePreset, EventTypeFilter, PricePreset } from '@/lib/events/query';
import type { EventDetailResponse, EventListItem } from '@/lib/events/types';
import type { Locale, Messages } from '@/lib/i18n';
import { formatCstDateKey } from '@/lib/ingestion/dedupe';
import { DEFAULT_POSTER_URL, getDisplayPosterUrl } from '@/lib/posters/proxy';
import { todayKeyCst } from '../ui/calendar-utils';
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

export type RosterTab = 'all' | 'in_view' | 'saved';

interface UnifiedEventCardProps {
  events: EventListItem[];
  loading: boolean;
  dbConfigured: boolean;
  selectedEvent: EventListItem | null;
  selectedCity: string;
  selectedType: EventTypeFilter;
  selectedPrice: PricePreset;
  selectedDate: DatePreset;
  fromDate: string;
  toDate: string;
  searchQuery: string;
  rosterTab: RosterTab;
  onSelectRosterTab: (tab: RosterTab) => void;
  allCount: number;
  inViewCount: number;
  savedCount: number;
  savedIds: ReadonlySet<string>;
  onToggleSave: (eventId: string) => void;
  onLocateMe: () => void;
  locating?: boolean;
  tourRouteActive?: boolean;
  onClearCity: () => void;
  onClearType: () => void;
  onClearPrice: () => void;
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
  selectedPrice,
  selectedDate,
  fromDate,
  toDate,
  searchQuery,
  rosterTab,
  onSelectRosterTab,
  allCount,
  inViewCount,
  savedCount,
  savedIds,
  onToggleSave,
  onLocateMe,
  locating = false,
  tourRouteActive = false,
  onClearCity,
  onClearType,
  onClearPrice,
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
  const [copiedSlug, setCopiedSlug] = useState<string | null>(null);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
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

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    };
  }, []);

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

  const relatedAtVenue = useMemo(
    () =>
      selectedEvent && relatedState.slug === selectedEvent.slug
        ? relatedState.items
        : [],
    [selectedEvent, relatedState],
  );

  const venueShows = useMemo(() => {
    if (!selectedEvent) return [];
    const seen = new Map<string, EventListItem>();
    seen.set(selectedEvent.id, selectedEvent);
    for (const item of relatedAtVenue) {
      if (!seen.has(item.id)) seen.set(item.id, item);
    }
    return Array.from(seen.values()).sort((a, b) => a.startTime.localeCompare(b.startTime));
  }, [selectedEvent, relatedAtVenue]);

  async function handleShareEvent(ev: EventListItem) {
    const shareUrl = `${window.location.origin}/?event=${encodeURIComponent(ev.slug)}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
    } catch {
      // Clipboard API unavailable in restricted contexts; still give feedback
    }
    setCopiedSlug(ev.slug);
    if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    copyTimerRef.current = setTimeout(() => setCopiedSlug(null), 1800);
  }

  const todayCstKey = todayKeyCst();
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
  if (selectedPrice !== 'all') {
    const priceLabels: Record<Exclude<PricePreset, 'all'>, string> = {
      free: t.filters.freePrice,
      '150': t.filters.under150,
      '300': t.filters.under300,
    };
    activeChips.push({
      key: 'price',
      label: priceLabels[selectedPrice],
      onClear: onClearPrice,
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
          className="inline-flex h-11 cursor-pointer items-center gap-2.5 rounded-none border border-[var(--surface-border)] bg-[var(--surface-panel)] px-3 text-[var(--surface-ink)] backdrop-blur-md transition-colors hover:bg-[var(--surface-invert-bg)] hover:text-[var(--surface-invert-ink)]"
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
          <span className="text-xs font-semibold tracking-tight">① {t.list.kicker}</span>
          <span className="border border-[#E51919] bg-[#E51919] px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#EFEFEF] tabular-nums">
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
    const isSaved = savedIds.has(selectedEvent.id);
    const isCopied = copiedSlug === selectedEvent.slug;
    const venueIndex = Math.max(
      0,
      venueShows.findIndex((item) => item.id === selectedEvent.id),
    );
    return (
      <section
        aria-label={selectedEvent.title}
        className="rr-detail-tilt pointer-events-auto fixed inset-x-3 bottom-3 z-30 flex max-h-[78dvh] flex-col overflow-hidden rounded-none border border-[#EFEFEF]/30 bg-[#161616] text-[#EFEFEF] shadow-[0_24px_60px_rgba(0,0,0,0.65)] sm:inset-x-auto sm:bottom-6 sm:left-6 sm:max-h-[min(560px,74dvh)] sm:w-[min(720px,calc(100vw-48px))]"
      >
        {/* Top Metadata Slash Strip */}
        <div className="flex h-10 shrink-0 items-center justify-between gap-2 border-b border-[#EFEFEF]/18 px-3.5 font-mono text-[10px] tracking-[0.12em] text-[#999999] uppercase">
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
                <h2 className="break-words text-base font-bold leading-snug tracking-tight text-[#EFEFEF] uppercase sm:text-lg">
                  {selectedEvent.title}
                </h2>
              </div>

              <dl className="grid grid-cols-1 gap-2.5 border-t border-[#EFEFEF]/15 pt-3 sm:grid-cols-2 sm:gap-3">
                <div className="min-w-0">
                  <dt className="font-mono text-[10px] tracking-[0.12em] text-[#999999] uppercase">
                    {t.drawer.dateTimeLabel}
                  </dt>
                  <dd className="mt-1 break-words font-mono text-xs font-semibold text-[#EFEFEF] tabular-nums">
                    {formatCstDateTime(selectedEvent.startTime, locale)}
                  </dd>
                </div>
                <div className="min-w-0">
                  <dt className="font-mono text-[10px] tracking-[0.12em] text-[#999999] uppercase">
                    {t.drawer.venueLabel}
                  </dt>
                  <dd className="mt-1 break-words font-mono text-xs font-semibold text-[#EFEFEF]">
                    {locale === 'zh' ? selectedEvent.cityZh : selectedEvent.cityEn} ·{' '}
                    {selectedEvent.venueName}
                  </dd>
                  {selectedEvent.address && (
                    <dd className="mt-0.5 break-words font-mono text-[10px] leading-snug text-[#999999]">
                      {selectedEvent.address}
                    </dd>
                  )}
                </div>
                <div className="min-w-0">
                  <dt className="font-mono text-[10px] tracking-[0.12em] text-[#999999] uppercase">
                    {t.drawer.admissionLabel}
                  </dt>
                  <dd className="mt-1 break-words font-mono text-sm font-bold text-[#EFEFEF] tabular-nums">
                    {formatPriceRange(selectedEvent.priceMin, selectedEvent.priceMax, t, locale)}
                  </dd>
                </div>
                <div className="min-w-0">
                  <dt className="font-mono text-[10px] tracking-[0.12em] text-[#999999] uppercase">
                    {t.drawer.serialLabel}
                  </dt>
                  <dd className="mt-1 break-words font-mono text-xs text-[#999999]">
                    {buildTicketSerial(selectedEvent)}
                  </dd>
                </div>
              </dl>

              {selectedEvent.coordPrecision === 'city_fallback' && (
                <p className="break-words border border-amber-400/35 bg-amber-400/10 px-2.5 py-1.5 font-mono text-[10px] text-amber-200 uppercase">
                  {t.drawer.coordNoteCityFallback}
                </p>
              )}

              {selectedEvent.artists.length > 0 && (
                <div className="min-w-0">
                  <div className="font-mono text-[10px] tracking-[0.12em] text-[#999999] uppercase">
                    / {t.drawer.artists} /
                  </div>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {selectedEvent.artists.map((artist) => (
                      <button
                        key={artist}
                        type="button"
                        onClick={() => onSelectArtist(artist)}
                        className="max-w-full cursor-pointer break-words rounded-none border border-[#EFEFEF]/25 px-2 py-0.5 text-left font-mono text-[11px] font-medium text-[#EFEFEF] uppercase transition-colors hover:border-[#EFEFEF] hover:bg-[#EFEFEF] hover:text-[#161616]"
                      >
                        {artist}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {venueShows.length > 1 && (
                <div className="min-w-0 border-t border-[#EFEFEF]/15 pt-2.5">
                  <div className="mb-1.5 flex items-center justify-between gap-2">
                    <span className="font-mono text-[10px] tracking-[0.12em] text-[#999999] uppercase tabular-nums">
                      / {t.drawer.venueLineup} · {venueIndex + 1} / {venueShows.length} /
                    </span>
                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        onClick={() =>
                          onSelectEvent(
                            venueShows[(venueIndex - 1 + venueShows.length) % venueShows.length],
                          )
                        }
                        aria-label={locale === 'zh' ? '上一场同场馆演出' : 'Previous show at venue'}
                        className="inline-flex h-5 w-5 cursor-pointer items-center justify-center border border-[#EFEFEF]/25 text-[#EFEFEF] hover:bg-[#EFEFEF] hover:text-[#161616]"
                      >
                        <ChevronLeft className="h-3 w-3" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onSelectEvent(venueShows[(venueIndex + 1) % venueShows.length])
                        }
                        aria-label={locale === 'zh' ? '下一场同场馆演出' : 'Next show at venue'}
                        className="inline-flex h-5 w-5 cursor-pointer items-center justify-center border border-[#EFEFEF]/25 text-[#EFEFEF] hover:bg-[#EFEFEF] hover:text-[#161616]"
                      >
                        <ChevronRight className="h-3 w-3" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                  <div className="space-y-1">
                    {venueShows.slice(0, 5).map((item) => {
                      const active = item.id === selectedEvent.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => onSelectEvent(item)}
                          className={`flex w-full min-w-0 cursor-pointer items-center justify-between gap-2 overflow-hidden border px-2.5 py-1.5 text-left font-mono text-[11px] transition-colors ${
                            active
                              ? 'border-[#E51919] bg-[#E51919]/15 text-[#EFEFEF]'
                              : 'border-[#EFEFEF]/15 text-[#EFEFEF] hover:border-[#EFEFEF]/60'
                          }`}
                        >
                          <span className="min-w-0 flex-1 truncate font-medium uppercase">
                            {item.title}
                          </span>
                          <span className="shrink-0 text-[10px] text-[#999999] tabular-nums">
                            {formatCstShortDate(item.startTime, locale)}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            {/* Utility Bar: Bookmark, Copy Share Link, Download .ICS */}
            <div className="grid shrink-0 grid-cols-3 gap-1.5 border-t border-[#EFEFEF]/15 bg-[#121212] px-3.5 py-2">
              <button
                type="button"
                onClick={() => onToggleSave(selectedEvent.id)}
                aria-pressed={isSaved}
                className={`inline-flex h-7 cursor-pointer items-center justify-center gap-1 whitespace-nowrap border px-2 font-mono text-[10px] font-semibold uppercase transition-colors ${
                  isSaved
                    ? 'border-[#E51919] bg-[#E51919] text-[#EFEFEF]'
                    : 'border-[#EFEFEF]/25 text-[#EFEFEF] hover:border-[#EFEFEF]'
                }`}
              >
                <Star className={`h-3 w-3 ${isSaved ? 'fill-current' : ''}`} aria-hidden="true" />
                <span className="truncate">
                  {isSaved ? t.drawer.savedShow : t.drawer.saveShow}
                </span>
              </button>

              <button
                type="button"
                onClick={() => void handleShareEvent(selectedEvent)}
                className="inline-flex h-7 cursor-pointer items-center justify-center gap-1 whitespace-nowrap border border-[#EFEFEF]/25 px-2 font-mono text-[10px] font-semibold text-[#EFEFEF] uppercase transition-colors hover:border-[#EFEFEF]"
              >
                {isCopied ? (
                  <Check className="h-3 w-3 text-[#E51919]" aria-hidden="true" />
                ) : (
                  <Share2 className="h-3 w-3" aria-hidden="true" />
                )}
                <span className="truncate">{isCopied ? t.drawer.copied : t.drawer.share}</span>
              </button>

              <button
                type="button"
                onClick={() => downloadEventIcs(selectedEvent)}
                className="inline-flex h-7 cursor-pointer items-center justify-center gap-1 whitespace-nowrap border border-[#EFEFEF]/25 px-2 font-mono text-[10px] font-semibold text-[#EFEFEF] uppercase transition-colors hover:border-[#EFEFEF]"
              >
                <CalendarPlus className="h-3 w-3" aria-hidden="true" />
                <span className="truncate">{t.drawer.addToCalendar}</span>
              </button>
            </div>

            {/* Sharp Modal Action Footer with Signature [⏎ BACK] */}
            <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-[#EFEFEF]/20 bg-[#111111] px-3.5 py-2.5">
              <a
                href={`https://uri.amap.com/marker?position=${selectedEvent.lng},${selectedEvent.lat}&name=${encodeURIComponent(selectedEvent.venueName)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-8 shrink-0 items-center justify-center gap-1 whitespace-nowrap border border-[#EFEFEF]/30 px-2.5 font-mono text-[11px] font-medium text-[#EFEFEF] uppercase transition-colors hover:border-[#EFEFEF]"
              >
                <Navigation className="h-3 w-3" aria-hidden="true" />
                <span>{t.drawer.openInAmap}</span>
              </a>

              {selectedEvent.ticketUrl ? (
                <a
                  href={selectedEvent.ticketUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex h-8 min-w-[120px] flex-1 items-center justify-center gap-1.5 whitespace-nowrap border border-[#EFEFEF] bg-[#EFEFEF] px-3 font-mono text-[11px] font-bold text-[#161616] uppercase transition-opacity hover:opacity-85"
                >
                  <Ticket className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span className="truncate">{isXhs ? t.list.viewPost : t.drawer.getTickets}</span>
                  <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
                </a>
              ) : (
                <span className="inline-flex h-8 min-w-[100px] flex-1 items-center justify-center whitespace-nowrap border border-[#EFEFEF]/15 px-2 font-mono text-[11px] text-[#999999] uppercase">
                  {t.drawer.noTicketLink}
                </span>
              )}

              <button
                type="button"
                onClick={() => {
                  setCollapsed(false);
                  onCloseDetail();
                }}
                className="inline-flex h-8 shrink-0 cursor-pointer items-center justify-center whitespace-nowrap border border-[#EFEFEF] bg-transparent px-3 font-mono text-[11px] font-semibold tracking-[0.06em] text-[#EFEFEF] uppercase transition-colors hover:bg-[#EFEFEF] hover:text-[#161616]"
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
      className="pointer-events-auto fixed bottom-3 left-3 right-3 z-20 flex max-h-[54dvh] flex-col overflow-hidden rounded-none border border-[var(--surface-border)] bg-[var(--surface-panel)] text-[var(--surface-ink)] backdrop-blur-xl sm:bottom-5 sm:left-5 sm:right-auto sm:max-h-[68dvh] sm:w-[392px]"
    >
      {/* Sharp Roster Header */}
      <div className="flex h-11 shrink-0 items-center justify-between border-b border-[var(--surface-border-subtle)] px-3.5">
        <div className="flex items-center gap-2">
          <h2 className="text-sm font-semibold tracking-tight">
            ① {t.list.kicker}
          </h2>
          <span className="border border-[#E51919] bg-[#E51919] px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#EFEFEF] tabular-nums">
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

      {/* Scope Tabs (ALL / IN VIEW / ★ SAVED) + LOCATE ME */}
      <div className="flex shrink-0 items-center justify-between gap-2 border-b border-[var(--surface-border-subtle)] px-3.5 py-1.5">
        <div className="flex items-center gap-1" role="tablist" aria-label={t.list.kicker}>
          {(
            [
              ['all', t.list.tabAll, allCount],
              ['in_view', t.list.tabInView, inViewCount],
              ['saved', t.list.tabSaved, savedCount],
            ] as const
          ).map(([tabKey, label, count]) => {
            const active = rosterTab === tabKey;
            return (
              <button
                key={tabKey}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => onSelectRosterTab(tabKey)}
                className={`inline-flex h-6 cursor-pointer items-center gap-1 rounded-none border px-2 font-mono text-[10px] font-semibold uppercase tabular-nums transition-colors ${
                  active
                    ? 'border-[var(--surface-border)] bg-[var(--surface-invert-bg)] text-[var(--surface-invert-ink)]'
                    : 'border-[var(--surface-border-subtle)] text-[var(--surface-secondary)] hover:border-[var(--surface-border)] hover:text-[var(--surface-ink)]'
                }`}
              >
                <span>{label}</span>
                <span className="opacity-75">{count}</span>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={onLocateMe}
          disabled={locating}
          aria-label={t.list.locateMe}
          className="inline-flex h-6 shrink-0 cursor-pointer items-center gap-1 rounded-none border border-[var(--surface-border-subtle)] px-2 font-mono text-[10px] font-semibold text-[var(--surface-ink)] uppercase transition-colors hover:border-[#E51919] hover:text-[#E51919] disabled:opacity-50"
        >
          <LocateFixed
            className={`h-3 w-3 ${locating ? 'animate-spin text-[#E51919]' : 'text-[#E51919]'}`}
            aria-hidden="true"
          />
          <span>{t.list.locateMe}</span>
        </button>
      </div>

      {/* Tour Route Notice Bar */}
      {tourRouteActive && (
        <div className="flex shrink-0 items-center justify-between border-b border-[#E51919]/40 bg-[#E51919]/10 px-3.5 py-1 font-mono text-[10px] font-bold tracking-[0.08em] text-[#E51919] uppercase">
          <span>{`// ${t.drawer.tourRouteActive} //`}</span>
          <span className="tabular-nums">{events.length}</span>
        </div>
      )}

      {/* Removable Active Filter Chips */}
      {activeChips.length > 0 && (
        <div className="flex shrink-0 flex-wrap gap-1.5 border-b border-[var(--surface-border-subtle)] px-3.5 py-2">
          {activeChips.map((chip) => (
            <button
              key={chip.key}
              type="button"
              onClick={chip.onClear}
              className="inline-flex cursor-pointer items-center gap-1 rounded-none border border-[var(--surface-border)] bg-[var(--surface-muted-fill)] px-2 py-0.5 font-mono text-[10px] font-semibold uppercase transition-colors hover:border-[#E51919] hover:text-[#E51919]"
            >
              <span>{chip.label}</span>
              <X className="h-3 w-3" aria-hidden="true" />
            </button>
          ))}
        </div>
      )}

      {/* Infinite-Scroll Poster Grid with Rebellion Registration Dots */}
      <div ref={scrollContainerRef} className="min-h-0 flex-1 overflow-y-auto p-4">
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
          <div className="border border-[var(--surface-border-subtle)] bg-[var(--surface-muted-fill)] p-4 font-mono text-xs">
            <div className="font-bold uppercase">{t.list.emptyDbTitle}</div>
            <p className="mt-1 leading-relaxed text-[var(--surface-secondary)]">
              {t.list.emptyDbBody}
            </p>
          </div>
        ) : events.length === 0 ? (
          <div className="border border-[var(--surface-border-subtle)] bg-[var(--surface-muted-fill)] p-4 font-mono text-xs">
            <div className="font-bold uppercase">
              {rosterTab === 'saved' ? t.list.emptySavedTitle : t.list.emptyTitle}
            </div>
            <p className="mt-1 leading-relaxed text-[var(--surface-secondary)]">
              {rosterTab === 'saved'
                ? t.list.emptySavedBody
                : rosterTab === 'in_view'
                  ? t.list.emptyInViewBody
                  : t.list.emptyBody}
            </p>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-4">
              {displayedEvents.map((ev) => {
                const isTonight = formatCstDateKey(new Date(ev.startTime)) === todayCstKey;
                const isSaved = savedIds.has(ev.id);
                return (
                  <button
                    key={ev.id}
                    type="button"
                    onClick={() => onSelectEvent(ev)}
                    onMouseEnter={() => onHoverEvent(ev.id)}
                    onMouseLeave={() => onHoverEvent(null)}
                    className="group flex cursor-pointer flex-col text-left focus-visible:outline-2 focus-visible:outline-[#E51919]"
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
                      {isTonight && (
                        <span className="pointer-events-none absolute top-2 left-2 z-10 bg-[#E51919] px-1.5 py-0.5 font-mono text-[9px] font-bold tracking-[0.08em] text-[#EFEFEF] uppercase">
                          {t.list.tonightBadge}
                        </span>
                      )}
                      {isSaved && (
                        <span
                          aria-label={t.drawer.savedShow}
                          className="pointer-events-none absolute top-2 right-2 z-10 inline-flex h-4 w-4 items-center justify-center bg-[#161616]/90 text-[#E51919]"
                        >
                          <Star className="h-2.5 w-2.5 fill-current" aria-hidden="true" />
                        </span>
                      )}
                      <PosterFrame
                        posterUrl={ev.posterUrl}
                        title={ev.title}
                        serial={buildTicketSerial(ev)}
                        imageWidth={360}
                        showSeeMoreHover
                        seeMoreLabel={t.list.seeMore}
                      />
                    </div>

                    <div className="mt-1.5 flex items-center justify-between gap-1 font-mono text-[10px] font-semibold uppercase tabular-nums">
                      <span className="shrink-0 text-[#E51919]">
                        {formatEditorialDate(ev.startTime, locale)}
                      </span>
                      <span className="truncate text-[var(--surface-secondary)]">
                        {locale === 'zh' ? ev.cityZh : ev.cityEn}
                      </span>
                    </div>
                    <div className="mt-0.5 line-clamp-1 font-mono text-[11px] font-semibold uppercase text-[var(--surface-ink)] group-hover:underline">
                      {ev.title}
                    </div>
                    <div className="mt-0.5 flex items-center justify-between gap-1 font-mono text-[10px] text-[var(--surface-muted)] uppercase">
                      <span className="truncate">{ev.venueName}</span>
                      <span className="shrink-0 tabular-nums">
                        {formatPriceRange(ev.priceMin, ev.priceMax, t, locale)}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
            <div ref={sentinelRef} className="h-4 w-full" aria-hidden="true" />
          </>
        )}
      </div>
    </section>
  );
}
