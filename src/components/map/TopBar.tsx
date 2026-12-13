'use client';

import {
  MapPin,
  Mic2,
  Plus,
  Search,
  Settings2,
  ShieldCheck,
  SlidersHorizontal,
  Ticket,
  X,
} from 'lucide-react';
import Link from 'next/link';
import { useEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { CHINA_CITIES, FEATURED_CITIES } from '@/lib/cities';
import {
  PRICE_PRESETS,
  type DatePreset,
  type EventTypeFilter,
  type PricePreset,
} from '@/lib/events/filters';
import type { CityCountItem, EventListItem } from '@/lib/events/types';
import { showTitle } from '@/lib/events/display';
import type { Locale, Messages } from '@/lib/i18n';
import { CalendarPicker } from '../ui/CalendarPicker';
import { LumioLogo } from '../brand/LumioLogo';
import { RollText } from '../ui/RollText';
import { formatEditorialDate, formatRelativeSync } from './formatters';
import type { MapboxStyleKey } from './MapboxCanvas';

interface TopBarProps {
  locale: Locale;
  onSelectLocale: (locale: Locale) => void;
  t: Messages;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  selectedCity: string;
  onSelectCity: (city: string) => void;
  selectedType: EventTypeFilter;
  onSelectType: (type: EventTypeFilter) => void;
  selectedPrice: PricePreset;
  onSelectPrice: (price: PricePreset) => void;
  selectedDate: DatePreset;
  onSelectDate: (date: DatePreset) => void;
  fromDate: string;
  toDate: string;
  onDateRangeChange: (from: string, to: string) => void;
  eventCountsByDate?: Record<string, number>;
  surface: 'paper' | 'ink';
  onResetFilters: () => void;
  mapStyle: MapboxStyleKey;
  onSelectMapStyle: (style: MapboxStyleKey) => void;
  totalEvents: number;
  lastSyncedAt: string | null;
  dbConfigured: boolean;
  cityCounts: CityCountItem[];
  suggestionEvents: EventListItem[];
  onSelectEvent: (event: EventListItem) => void;
  onOpenSubmit: () => void;
  onBackHome: () => void;
  openPopover: 'filters' | 'settings' | null;
  onOpenPopoverChange: (next: 'filters' | 'settings' | null) => void;
}

type SearchSuggestion =
  | { kind: 'city'; key: string; cityZh: string; label: string; count: number }
  | { kind: 'artist'; key: string; artist: string }
  | { kind: 'show'; key: string; event: EventListItem };

/** How many busy cities the filter panel shows before "More cities". */
const TOP_FILTER_CITIES = 9;

export function TopBar({
  locale,
  onSelectLocale,
  t,
  searchQuery,
  onSearchChange,
  selectedCity,
  onSelectCity,
  selectedType,
  onSelectType,
  selectedPrice,
  onSelectPrice,
  selectedDate,
  onSelectDate,
  fromDate,
  toDate,
  onDateRangeChange,
  eventCountsByDate,
  surface,
  onResetFilters,
  mapStyle,
  onSelectMapStyle,
  totalEvents,
  lastSyncedAt,
  dbConfigured,
  cityCounts,
  suggestionEvents,
  onSelectEvent,
  onOpenSubmit,
  onBackHome,
  openPopover,
  onOpenPopoverChange,
}: TopBarProps) {
  const buttonsRef = useRef<HTMLDivElement | null>(null);
  const popoversRef = useRef<HTMLDivElement | null>(null);
  const searchContainerRef = useRef<HTMLDivElement | null>(null);

  const [searchFocused, setSearchFocused] = useState(false);
  const [activeSuggestionIdx, setActiveSuggestionIdx] = useState(-1);

  const countMap = useMemo(
    () => new Map(cityCounts.map((c) => [c.cityZh, c.count])),
    [cityCounts],
  );

  // Cities that actually have shows, busiest first, then featured cities with
  // none yet — so the filter always leads with where the shows are.
  const filterCities = useMemo(() => {
    const byZh = new Map(CHINA_CITIES.map((c) => [c.cityZh, c]));
    const withShows = [...cityCounts]
      .filter((c) => c.count > 0)
      .sort((a, b) => b.count - a.count)
      .map((c) => ({ cityZh: c.cityZh, cityEn: byZh.get(c.cityZh)?.cityEn ?? c.cityEn }));
    const seen = new Set(withShows.map((c) => c.cityZh));
    const featuredRest = FEATURED_CITIES.filter((c) => !seen.has(c.cityZh)).map((c) => ({
      cityZh: c.cityZh,
      cityEn: c.cityEn,
    }));
    return [...withShows, ...featuredRest];
  }, [cityCounts]);

  // The filter panel shows only cities that have shows, and only the busiest
  // few until asked for more — 49 chips buried the other filters on phones.
  // A selected city always stays visible, even if it sits further down.
  const [allCitiesShown, setAllCitiesShown] = useState(false);
  const panelCities = useMemo(() => {
    const withShows = filterCities.filter((c) => (countMap.get(c.cityZh) ?? 0) > 0);
    if (allCitiesShown) return { visible: withShows, hidden: 0 };
    const visible = withShows.slice(0, TOP_FILTER_CITIES);
    if (selectedCity !== 'all' && !visible.some((c) => c.cityZh === selectedCity)) {
      const picked = filterCities.find((c) => c.cityZh === selectedCity);
      if (picked) visible.push(picked);
    }
    const shown = new Set(visible.map((c) => c.cityZh));
    return { visible, hidden: withShows.filter((c) => !shown.has(c.cityZh)).length };
  }, [filterCities, countMap, allCitiesShown, selectedCity]);
  const relativeSync = formatRelativeSync(lastSyncedAt, locale);

  const hasDateRange = Boolean(fromDate || toDate);
  const activeFilterCount =
    (selectedCity !== 'all' ? 1 : 0) +
    (selectedType !== 'all' ? 1 : 0) +
    (selectedPrice !== 'all' ? 1 : 0) +
    (selectedDate !== 'all' || hasDateRange ? 1 : 0);

  useEffect(() => {
    if (!openPopover) return;
    function onDocPointerDown(e: MouseEvent) {
      const target = e.target as Node;
      const inButtons = buttonsRef.current?.contains(target) ?? false;
      const inPopovers = popoversRef.current?.contains(target) ?? false;
      const inCalendar =
        target instanceof Element && Boolean(target.closest('[data-calendar-popover]'));
      if (!inButtons && !inPopovers && !inCalendar) {
        onOpenPopoverChange(null);
      }
    }
    document.addEventListener('mousedown', onDocPointerDown);
    return () => document.removeEventListener('mousedown', onDocPointerDown);
  }, [openPopover, onOpenPopoverChange]);

  useEffect(() => {
    if (!searchFocused) return;
    function onDocPointerDown(e: MouseEvent) {
      const target = e.target as Node;
      if (searchContainerRef.current && !searchContainerRef.current.contains(target)) {
        setSearchFocused(false);
        setActiveSuggestionIdx(-1);
      }
    }
    document.addEventListener('mousedown', onDocPointerDown);
    return () => document.removeEventListener('mousedown', onDocPointerDown);
  }, [searchFocused]);

  const { citySuggestions, artistSuggestions, showSuggestions, flatSuggestions } = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    const citiesPool = q
      ? CHINA_CITIES.filter(
          (c) =>
            c.cityZh.toLowerCase().includes(q) ||
            c.cityEn.toLowerCase().includes(q) ||
            c.aliases.some((alias) => alias.toLowerCase().includes(q)),
        )
      : filterCities;

    const nextCities: Array<Extract<SearchSuggestion, { kind: 'city' }>> = citiesPool
      .slice(0, 4)
      .map((c) => ({
        kind: 'city',
        key: `city-${c.cityZh}`,
        cityZh: c.cityZh,
        label: locale === 'zh' ? `${c.cityZh} · ${c.cityEn}` : `${c.cityEn} · ${c.cityZh}`,
        count: countMap.get(c.cityZh) ?? 0,
      }));

    const artistSeen = new Map<string, string>();
    for (const ev of suggestionEvents) {
      for (const raw of ev.artists) {
        const clean = raw.trim();
        if (!clean) continue;
        const norm = clean.toLowerCase();
        if (q && !norm.includes(q)) continue;
        if (!artistSeen.has(norm)) {
          artistSeen.set(norm, clean);
        }
      }
    }

    const nextArtists: Array<Extract<SearchSuggestion, { kind: 'artist' }>> = Array.from(
      artistSeen.values(),
    )
      .slice(0, 4)
      .map((artist) => ({
        kind: 'artist',
        key: `artist-${artist}`,
        artist,
      }));

    const showsPool = q
      ? suggestionEvents.filter(
          (ev) =>
            ev.title.toLowerCase().includes(q) ||
            ev.venueName.toLowerCase().includes(q) ||
            ev.cityZh.toLowerCase().includes(q) ||
            ev.cityEn.toLowerCase().includes(q) ||
            ev.artists.some((a) => a.toLowerCase().includes(q)),
        )
      : suggestionEvents;

    const nextShows: Array<Extract<SearchSuggestion, { kind: 'show' }>> = showsPool
      .slice(0, q ? 5 : 3)
      .map((ev) => ({
        kind: 'show',
        key: `show-${ev.id}`,
        event: ev,
      }));

    return {
      citySuggestions: nextCities,
      artistSuggestions: nextArtists,
      showSuggestions: nextShows,
      flatSuggestions: [...nextCities, ...nextArtists, ...nextShows] as SearchSuggestion[],
    };
  }, [searchQuery, countMap, filterCities, locale, suggestionEvents]);

  function activateSuggestion(item: SearchSuggestion) {
    setSearchFocused(false);
    setActiveSuggestionIdx(-1);

    if (item.kind === 'city') {
      onSelectCity(item.cityZh);
      onSearchChange('');
    } else if (item.kind === 'artist') {
      onSearchChange(item.artist);
    } else {
      onSelectEvent(item.event);
    }
  }

  function handleSearchKeyDown(e: ReactKeyboardEvent<HTMLInputElement>) {
    if (!searchFocused || flatSuggestions.length === 0) {
      if (e.key === 'Escape') {
        setSearchFocused(false);
      }
      return;
    }

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveSuggestionIdx((prev) => (prev + 1) % flatSuggestions.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveSuggestionIdx((prev) =>
        prev <= 0 ? flatSuggestions.length - 1 : prev - 1,
      );
    } else if (e.key === 'Enter' && activeSuggestionIdx >= 0) {
      const target = flatSuggestions[activeSuggestionIdx];
      if (target) {
        e.preventDefault();
        activateSuggestion(target);
      }
    } else if (e.key === 'Escape') {
      setSearchFocused(false);
      setActiveSuggestionIdx(-1);
    }
  }

  const clampedSuggestionIdx =
    activeSuggestionIdx >= 0 && activeSuggestionIdx < flatSuggestions.length
      ? activeSuggestionIdx
      : -1;

  const langQs = locale === 'en' ? '?lang=en' : '';

  return (
    <>
      <header className="fixed inset-x-0 top-0 z-30 bg-[var(--rr-paper)] pt-[env(safe-area-inset-top)] text-[#161616]">
        <div className="flex h-12 items-center justify-between gap-2 px-3 sm:px-5 lg:h-16">
          {/* Left: back to the landing page, logo (resets filters), live status */}
          <div className="flex min-w-0 items-center gap-3 lg:gap-5">
            <button
              type="button"
              onClick={onBackHome}
              className="rr-btn group shrink-0 cursor-pointer border border-[#161616] px-2 py-1 text-[14px] font-medium sm:px-2.5"
            >
              <RollText>← {t.header.backHome}</RollText>
            </button>
            <button
              type="button"
              onClick={onResetFilters}
              aria-label={`LUMIO · ${t.filters.clearAll}`}
              className="-my-2 shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#E51919]"
            >
<LumioLogo title="" className="h-9 w-auto lg:h-11" />
            </button>
            {dbConfigured && (
              <p className="hidden text-[13px] leading-[1.15] font-medium xl:block">
                <span className="tabular-nums">{totalEvents}</span> {t.header.liveCountSuffix}
                {relativeSync && (
                  <>
                    <br />
                    <span className="text-[#161616]/55">{relativeSync}</span>
                  </>
                )}
              </p>
            )}
          </div>

          {/* Right: language, filters, settings */}
          <div ref={buttonsRef} className="flex shrink-0 items-center gap-2 sm:gap-4">
            {/* Shows, cities and submit are their own pages */}
            <nav aria-label="LUMIO" className="hidden items-center gap-4 text-[14px] font-medium sm:flex lg:hidden xl:flex">
              {(
                [
                  ['/shows', t.pages.navShows],
                  ['/cities', t.pages.navCities],
                  ['/artists', t.extra.navArtists],
                  ['/submit', t.pages.navSubmit],
                ] as const
              ).map(([href, label]) => (
                <Link key={href} href={`${href}${langQs}`} className="group hover:text-[#E51919]">
                  <RollText>{label}</RollText>
                </Link>
              ))}
            </nav>
            <div className="hidden items-center gap-1.5 text-[14px] font-medium sm:flex">
              {(['zh', 'en'] as const).map((lng, i) => (
                <span key={lng} className="flex items-center gap-1.5">
                  {i > 0 && <span className="text-[#161616]/35">/</span>}
                  <button
                    type="button"
                    onClick={() => onSelectLocale(lng)}
                    aria-pressed={locale === lng}
                    className={`group cursor-pointer ${locale === lng ? 'text-[#161616]' : 'text-[#161616]/45 hover:text-[#161616]'}`}
                  >
                    <RollText>{lng === 'zh' ? '中' : 'EN'}</RollText>
                  </button>
                </span>
              ))}
            </div>
            <button
              type="button"
              onClick={() => {
                setSearchFocused(false);
                onOpenPopoverChange(openPopover === 'filters' ? null : 'filters');
              }}
              aria-label={t.header.filtersLabel}
              aria-expanded={openPopover === 'filters'}
              className={`rr-btn group inline-flex cursor-pointer items-center gap-1.5 border border-[#161616] px-2 py-1 text-[14px] font-medium sm:px-2.5 ${
                openPopover === 'filters' ? 'bg-[#161616] text-[#efefef]' : ''
              }`}
            >
              <SlidersHorizontal className="h-3.5 w-3.5 shrink-0 sm:hidden" aria-hidden="true" />
              <span className="hidden sm:inline-flex">
                <RollText>{t.header.filtersLabel}</RollText>
              </span>
              {activeFilterCount > 0 && (
                <span className="inline-flex h-4 min-w-4 items-center justify-center bg-[#E51919] px-1 text-[10px] font-semibold text-[#efefef] tabular-nums">
                  {activeFilterCount}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => {
                setSearchFocused(false);
                onOpenPopoverChange(openPopover === 'settings' ? null : 'settings');
              }}
              aria-label={t.header.settingsLabel}
              aria-expanded={openPopover === 'settings'}
              className={`rr-btn group inline-flex cursor-pointer items-center border border-[#161616] px-2 py-1 text-[14px] font-medium sm:px-2.5 ${
                openPopover === 'settings' ? 'bg-[#161616] text-[#efefef]' : ''
              }`}
            >
              <Settings2 className="h-3.5 w-3.5 shrink-0 sm:hidden" aria-hidden="true" />
              <span className="hidden sm:inline-flex">
                <RollText>{t.header.settingsLabel}</RollText>
              </span>
            </button>
          </div>
        </div>

        {/* Search: its own row on phones and tablets, centred in the band on desktop */}
        <div
          ref={searchContainerRef}
          className="relative mx-3 mb-2 sm:mx-5 lg:absolute lg:top-8 lg:left-1/2 lg:m-0 lg:w-[400px] lg:-translate-x-1/2 lg:-translate-y-1/2"
        >
          <div className="flex h-9 w-full items-center border-b border-[#161616] transition-colors focus-within:border-[#E51919]">
            <Search className="pointer-events-none h-4 w-4 shrink-0 text-[#161616]/60" aria-hidden="true" />
            <input
              type="text"
              role="searchbox"
              aria-autocomplete="list"
              enterKeyHint="search"
              value={searchQuery}
              onFocus={() => {
                onOpenPopoverChange(null);
                setSearchFocused(true);
                setActiveSuggestionIdx(-1);
              }}
              onChange={(e) => {
                setSearchFocused(true);
                setActiveSuggestionIdx(-1);
                onSearchChange(e.target.value);
              }}
              onKeyDown={handleSearchKeyDown}
              placeholder={t.header.searchPlaceholder}
              aria-label={t.header.searchPlaceholder}
              className="h-full min-w-0 flex-1 bg-transparent px-2 text-[15px] font-medium text-[#161616] placeholder:text-[#161616]/45 focus:outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => {
                  onSearchChange('');
                  setActiveSuggestionIdx(-1);
                }}
                aria-label="Clear search"
                className="inline-flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center text-[#161616]/60 hover:bg-[#161616] hover:text-[#efefef]"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
          </div>

          {/* Search Suggestion Dropdown */}
          {searchFocused && (
            <div
              role="listbox"
              aria-label="Search suggestions"
              className="panel-enter absolute top-full right-0 left-0 z-50 mt-1.5 max-h-[360px] overflow-x-hidden overflow-y-auto rounded-none border border-[var(--surface-border)] bg-[var(--surface-panel)] text-[var(--surface-ink)] shadow-[0_18px_40px_rgba(0,0,0,0.18)] backdrop-blur-xl"
            >
              {flatSuggestions.length === 0 ? (
                <div className="px-3.5 py-4 text-center text-[11px] text-[var(--surface-muted)] uppercase">
                  {t.header.searchSuggestions.empty}
                </div>
              ) : (
                <div className="divide-y divide-[var(--surface-border-subtle)]">
                  {citySuggestions.length > 0 && (
                    <div className="p-2">
                      <div className="px-2 pb-1 text-[10px] font-semibold text-[var(--surface-muted)] uppercase">
                        / {t.header.searchSuggestions.cities} /
                      </div>
                      <div className="space-y-0.5">
                        {citySuggestions.map((item) => {
                          const flatIdx = flatSuggestions.indexOf(item);
                          const highlighted = flatIdx === clampedSuggestionIdx;
                          return (
                            <button
                              key={item.key}
                              type="button"
                              role="option"
                              aria-selected={highlighted}
                              onClick={() => activateSuggestion(item)}
                              className={`flex w-full cursor-pointer items-center justify-between gap-2 px-2 py-1.5 text-left text-[11px] uppercase ${
                                highlighted
                                  ? 'bg-[var(--surface-invert-bg)] text-[var(--surface-invert-ink)]'
                                  : 'hover:bg-[var(--surface-muted-fill)]'
                              }`}
                            >
                              <span className="flex min-w-0 items-center gap-2 truncate font-semibold">
                                <MapPin className="h-3 w-3 shrink-0 text-[#E51919]" aria-hidden="true" />
                                <span className="truncate">{item.label}</span>
                              </span>
                              {item.count > 0 && (
                                <span className="shrink-0 text-[10px] tabular-nums opacity-70">
                                  {item.count}
                                </span>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {artistSuggestions.length > 0 && (
                    <div className="p-2">
                      <div className="px-2 pb-1 text-[10px] font-semibold text-[var(--surface-muted)] uppercase">
                        / {t.header.searchSuggestions.artists} /
                      </div>
                      <div className="space-y-0.5">
                        {artistSuggestions.map((item) => {
                          const flatIdx = flatSuggestions.indexOf(item);
                          const highlighted = flatIdx === clampedSuggestionIdx;
                          return (
                            <button
                              key={item.key}
                              type="button"
                              role="option"
                              aria-selected={highlighted}
                              onClick={() => activateSuggestion(item)}
                              className={`flex w-full cursor-pointer items-center gap-2 px-2 py-1.5 text-left text-[11px] uppercase ${
                                highlighted
                                  ? 'bg-[var(--surface-invert-bg)] text-[var(--surface-invert-ink)]'
                                  : 'hover:bg-[var(--surface-muted-fill)]'
                              }`}
                            >
                              <Mic2 className="h-3 w-3 shrink-0" aria-hidden="true" />
                              <span className="truncate font-semibold">{item.artist}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {showSuggestions.length > 0 && (
                    <div className="p-2">
                      <div className="px-2 pb-1 text-[10px] font-semibold text-[var(--surface-muted)] uppercase">
                        / {t.header.searchSuggestions.shows} /
                      </div>
                      <div className="space-y-0.5">
                        {showSuggestions.map((item) => {
                          const flatIdx = flatSuggestions.indexOf(item);
                          const highlighted = flatIdx === clampedSuggestionIdx;
                          const ev = item.event;
                          return (
                            <button
                              key={item.key}
                              type="button"
                              role="option"
                              aria-selected={highlighted}
                              onClick={() => activateSuggestion(item)}
                              className={`flex w-full min-w-0 cursor-pointer items-center justify-between gap-2 px-2 py-1.5 text-left text-[11px] uppercase ${
                                highlighted
                                  ? 'bg-[var(--surface-invert-bg)] text-[var(--surface-invert-ink)]'
                                  : 'hover:bg-[var(--surface-muted-fill)]'
                              }`}
                            >
                              <span className="flex min-w-0 flex-1 items-center gap-2">
                                <Ticket className="h-3 w-3 shrink-0 text-[#E51919]" aria-hidden="true" />
                                <span className="min-w-0 flex-1 truncate font-semibold">
                                  {showTitle(ev, locale)}
                                </span>
                              </span>
                              <span className="shrink-0 text-[10px] opacity-75 tabular-nums">
                                {formatEditorialDate(ev.startTime, locale)} ·{' '}
                                {locale === 'zh' ? ev.cityZh : ev.cityEn}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        <div className="mx-5 hidden h-px bg-[#161616] lg:block" aria-hidden="true" />
      </header>

      <div ref={popoversRef}>
        {/* Animated Filters Popover (anchored top-right directly beneath controls) */}
        {openPopover === 'filters' && (
          <section
            aria-label={t.header.filtersLabel}
            className="panel-enter fixed top-[100px] right-3 left-3 z-40 lg:top-[72px] max-h-[calc(100dvh-112px)] space-y-4 overflow-y-auto rounded-none border border-[var(--surface-border)] bg-[var(--surface-panel)] p-4 text-[var(--surface-ink)] backdrop-blur-xl sm:right-5 sm:left-auto sm:w-[400px]"
          >
            <div className="flex items-center justify-between border-b border-[var(--surface-border-subtle)] pb-2.5">
              <span className="text-sm font-semibold tracking-tight">
                ② {t.header.filtersLabel}
              </span>
              {activeFilterCount > 0 && (
                <button
                  type="button"
                  onClick={onResetFilters}
                  className="cursor-pointer rounded-none border border-[#E51919] px-2 py-0.5 text-[10px] font-semibold text-[#E51919] uppercase hover:bg-[#E51919] hover:text-[#EFEFEF]"
                >
                  {t.filters.clearAll}
                </button>
              )}
            </div>

            {/* Date Presets */}
            <div>
              <div className="mb-1.5 text-[10px] font-semibold text-[var(--surface-muted)] uppercase">
                / {t.filters.dateLabel} /
              </div>
              <div className="grid grid-cols-4 gap-1.5">
                {(
                  [
                    ['all', t.filters.allDates],
                    ['tonight', t.filters.tonight],
                    ['weekend', t.filters.weekend],
                    ['30d', t.filters.next30d],
                  ] as const
                ).map(([val, label]) => {
                  const active = !hasDateRange && selectedDate === val;
                  return (
                    <button
                      key={val}
                      type="button"
                      onClick={() => onSelectDate(val)}
                      className={`h-8 cursor-pointer rounded-none border text-[11px] font-semibold uppercase ${
                        active
                          ? 'border-[var(--surface-border)] bg-[var(--surface-invert-bg)] text-[var(--surface-invert-ink)]'
                          : 'border-[var(--surface-border-subtle)] bg-transparent text-[var(--surface-ink)] hover:border-[var(--surface-border)]'
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Custom Date Range Filter */}
            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <span className="text-[10px] font-semibold text-[var(--surface-muted)] uppercase">
                  / {t.filters.dateRangeLabel} /
                </span>
                {hasDateRange && (
                  <button
                    type="button"
                    onClick={() => onDateRangeChange('', '')}
                    className="cursor-pointer text-[10px] font-semibold text-[#E51919] uppercase hover:underline"
                  >
                    {t.filters.clearRange}
                  </button>
                )}
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="flex min-w-0 flex-col gap-1">
                  <span className="text-[10px] text-[var(--surface-muted)] uppercase">
                    {t.filters.fromLabel}
                  </span>
                  <CalendarPicker
                    value={fromDate}
                    max={toDate || undefined}
                    rangeStart={fromDate}
                    rangeEnd={toDate}
                    eventCountsByDate={eventCountsByDate}
                    surfaceOverride={surface}
                    onChange={(next) => onDateRangeChange(next, toDate)}
                    locale={locale}
                    ariaLabel={t.filters.fromLabel}
                  />
                </div>
                <div className="flex min-w-0 flex-col gap-1">
                  <span className="text-[10px] text-[var(--surface-muted)] uppercase">
                    {t.filters.toLabel}
                  </span>
                  <CalendarPicker
                    value={toDate}
                    min={fromDate || undefined}
                    rangeStart={fromDate}
                    rangeEnd={toDate}
                    eventCountsByDate={eventCountsByDate}
                    surfaceOverride={surface}
                    onChange={(next) => onDateRangeChange(fromDate, next)}
                    locale={locale}
                    ariaLabel={t.filters.toLabel}
                  />
                </div>
              </div>
            </div>

            {/* Event Type Tabs */}
            <div>
              <div className="mb-1.5 text-[10px] font-semibold text-[var(--surface-muted)] uppercase">
                / {t.filters.typeLabel} /
              </div>
              <div className="grid grid-cols-4 gap-1.5">
                {(
                  [
                    ['all', t.filters.allTypes],
                    ['livehouse', t.filters.livehouse],
                    ['concert', t.filters.concert],
                    ['festival', t.filters.festival],
                  ] as const
                ).map(([val, label]) => {
                  const active = selectedType === val;
                  return (
                    <button
                      key={val}
                      type="button"
                      onClick={() => onSelectType(val)}
                      className={`h-8 cursor-pointer rounded-none border text-[11px] font-semibold uppercase ${
                        active
                          ? 'border-[var(--surface-border)] bg-[var(--surface-invert-bg)] text-[var(--surface-invert-ink)]'
                          : 'border-[var(--surface-border-subtle)] bg-transparent text-[var(--surface-ink)] hover:border-[var(--surface-border)]'
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Price Filter Tabs */}
            <div>
              <div className="mb-1.5 text-[10px] font-semibold text-[var(--surface-muted)] uppercase">
                / {t.filters.priceLabel} /
              </div>
              <div className="grid grid-cols-4 gap-1.5">
                {PRICE_PRESETS.map((val) => {
                  const active = selectedPrice === val;
                  const label =
                    val === 'all'
                      ? t.filters.allPrices
                      : val === 'free'
                        ? t.filters.freePrice
                        : val === '150'
                          ? t.filters.under150
                          : t.filters.under300;
                  return (
                    <button
                      key={val}
                      type="button"
                      onClick={() => onSelectPrice(val)}
                      className={`rr-press h-8 cursor-pointer rounded-none border text-[11px] font-semibold uppercase tabular-nums ${
                        active
                          ? 'border-[var(--surface-border)] bg-[var(--surface-invert-bg)] text-[var(--surface-invert-ink)]'
                          : 'border-[var(--surface-border-subtle)] bg-transparent text-[var(--surface-ink)] hover:border-[var(--surface-border)]'
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* City Selection Grid */}
            <div>
              <div className="mb-1.5 text-[10px] font-semibold text-[var(--surface-muted)] uppercase">
                / {t.filters.cityLabel} /
              </div>
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => onSelectCity('all')}
                  className={`h-7 cursor-pointer rounded-none border px-2.5 text-[11px] font-semibold uppercase ${
                    selectedCity === 'all'
                      ? 'border-[var(--surface-border)] bg-[var(--surface-invert-bg)] text-[var(--surface-invert-ink)]'
                      : 'border-[var(--surface-border-subtle)] bg-transparent text-[var(--surface-ink)] hover:border-[var(--surface-border)]'
                  }`}
                >
                  {t.header.allChina}
                </button>
                {panelCities.visible.map((city) => {
                  const count = countMap.get(city.cityZh) ?? 0;
                  const active = selectedCity === city.cityZh;
                  return (
                    <button
                      key={city.cityZh}
                      type="button"
                      onClick={() => onSelectCity(active ? 'all' : city.cityZh)}
                      className={`inline-flex h-7 cursor-pointer items-center gap-1 rounded-none border px-2.5 text-[11px] font-semibold uppercase ${
                        active
                          ? 'border-[var(--surface-border)] bg-[var(--surface-invert-bg)] text-[var(--surface-invert-ink)]'
                          : 'border-[var(--surface-border-subtle)] bg-transparent text-[var(--surface-ink)] hover:border-[var(--surface-border)]'
                      }`}
                    >
                      <span>{locale === 'zh' ? city.cityZh : city.cityEn}</span>
                      {count > 0 && (
                        <span
                          className={`text-[10px] tabular-nums ${
                            active ? 'opacity-80' : 'text-[var(--surface-muted)]'
                          }`}
                        >
                          {count}
                        </span>
                      )}
                    </button>
                  );
                })}
                {(panelCities.hidden > 0 || allCitiesShown) && (
                  <button
                    type="button"
                    aria-expanded={allCitiesShown}
                    onClick={() => setAllCitiesShown((v) => !v)}
                    className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-none border border-dashed border-[var(--surface-border-subtle)] bg-transparent px-2.5 text-[11px] font-semibold text-[var(--surface-muted)] uppercase hover:border-[var(--surface-border)] hover:text-[var(--surface-ink)]"
                  >
                    {allCitiesShown ? (
                      t.filters.fewerCities
                    ) : (
                      <>
                        <span>{t.filters.moreCities}</span>
                        <span className="text-[10px] tabular-nums">+{panelCities.hidden}</span>
                      </>
                    )}
                  </button>
                )}
              </div>
            </div>
          </section>
        )}

        {/* Animated Settings Popover (anchored top-right directly beneath controls) */}
        {openPopover === 'settings' && (
          <section
            aria-label={t.header.settingsLabel}
            className="panel-enter fixed top-[calc(100px+env(safe-area-inset-top))] right-3 left-3 z-40 lg:top-[72px] max-h-[calc(100dvh-112px)] overflow-y-auto space-y-4 rounded-none border border-[var(--surface-border)] bg-[var(--surface-panel)] p-4 text-[var(--surface-ink)] backdrop-blur-xl sm:right-5 sm:left-auto sm:w-[356px]"
          >
            <div className="flex items-center justify-between border-b border-[var(--surface-border-subtle)] pb-2.5">
              <span className="text-sm font-semibold tracking-tight">
                ③ {t.header.settingsLabel}
              </span>
              <span className="border border-[var(--surface-border-subtle)] px-2 py-0.5 text-[10px] text-[var(--surface-secondary)] uppercase tabular-nums">
                {dbConfigured ? (
                  <>
                    <span className="font-semibold text-[#E51919]">{totalEvents}</span>{' '}
                    {t.header.liveCountSuffix}
                    {relativeSync ? ` · ${relativeSync}` : ''}
                  </>
                ) : (
                  t.header.dbNotConfigured
                )}
              </span>
            </div>

            {/* Language Switcher */}
            <div className="flex items-center justify-between">
              <span className="text-[11px] text-[var(--surface-secondary)] uppercase">
                {t.header.languageLabel}
              </span>
              <div className="inline-flex border border-[var(--surface-border)]">
                {(['zh', 'en'] as const).map((langOption) => {
                  const active = locale === langOption;
                  return (
                    <button
                      key={langOption}
                      type="button"
                      onClick={() => onSelectLocale(langOption)}
                      className={`h-7 cursor-pointer px-3 text-[11px] font-semibold uppercase ${
                        active
                          ? 'bg-[var(--surface-invert-bg)] text-[var(--surface-invert-ink)]'
                          : 'bg-transparent text-[var(--surface-ink)] hover:bg-[var(--surface-muted-fill)]'
                      }`}
                    >
                      {langOption === 'zh' ? '中' : 'EN'}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Mapbox Surface Switcher */}
            <div>
              <div className="mb-1.5 text-[10px] font-semibold text-[var(--surface-muted)] uppercase">
                / {t.header.mapStyleLabel} /
              </div>
              <div className="grid grid-cols-4 gap-1.5">
                {(['paper', 'dark', 'streets', 'satellite'] as const).map((styleKey) => {
                  const active = mapStyle === styleKey;
                  return (
                    <button
                      key={styleKey}
                      type="button"
                      onClick={() => onSelectMapStyle(styleKey)}
                      className={`h-8 cursor-pointer rounded-none border text-[11px] font-semibold uppercase ${
                        active
                          ? 'border-[var(--surface-border)] bg-[var(--surface-invert-bg)] text-[var(--surface-invert-ink)]'
                          : 'border-[var(--surface-border-subtle)] bg-transparent text-[var(--surface-ink)] hover:border-[var(--surface-border)]'
                      }`}
                    >
                      {t.header.mapStyles[styleKey]}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* The site's other pages */}
            <div className="grid grid-cols-2 gap-2 border-t border-[var(--surface-border-subtle)] pt-3">
              {(
                [
                  ['/shows', t.pages.navShows],
                  ['/cities', t.pages.navCities],
                  ['/artists', t.extra.navArtists],
                ] as const
              ).map(([href, label]) => (
                <Link
                  key={href}
                  href={`${href}${langQs}`}
                  onClick={() => onOpenPopoverChange(null)}
                  className="rr-btn group inline-flex h-10 items-center justify-center border border-[#161616] text-[14px] font-medium"
                >
                  <RollText>{label}</RollText>
                </Link>
              ))}
            </div>

            {/* Submit & Admin Links */}
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  onOpenPopoverChange(null);
                  onOpenSubmit();
                }}
                className="inline-flex h-9 cursor-pointer items-center justify-center gap-1.5 rounded-none border border-[var(--surface-border)] bg-[var(--surface-invert-bg)] text-[11px] font-semibold text-[var(--surface-invert-ink)] uppercase transition-opacity hover:opacity-85"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{t.header.submitShow}</span>
              </button>
              <Link
                href="/admin"
                onClick={() => onOpenPopoverChange(null)}
                className="inline-flex h-9 items-center justify-center gap-1.5 rounded-none border border-[var(--surface-border)] bg-transparent text-[11px] font-semibold text-[var(--surface-ink)] uppercase hover:bg-[var(--surface-invert-bg)] hover:text-[var(--surface-invert-ink)]"
              >
                <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{t.header.admin}</span>
              </Link>
            </div>
          </section>
        )}
      </div>
    </>
  );
}
