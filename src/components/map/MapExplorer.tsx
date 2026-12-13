'use client';

import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import {
  DATE_PRESETS,
  EVENT_TYPE_FILTERS,
  PRICE_PRESETS,
  type DatePreset,
  type EventTypeFilter,
  type PricePreset,
} from '@/lib/events/filters';
import type { CityCountItem, EventListItem, EventsApiResponse } from '@/lib/events/types';
import { showTitle } from '@/lib/events/display';
import { gcj02ToWgs84 } from '@/lib/geo/coord-transform';
import { getMessages, normalizeLocale, type Locale } from '@/lib/i18n';
import { formatCstDateKey } from '@/lib/events/date-key';
import { haversineMeters } from '@/lib/geo/distance';
import { DEFAULT_POSTER_URL, getDisplayPosterUrl, warmPoster } from '@/lib/posters/proxy';
import type { EntryAction, EntryShow } from '../landing/EntrySequence';
import { formatEditorialDate } from './formatters';
import {
  MapboxCanvas,
  type LocateTarget,
  type MapboxStyleKey,
  type MapViewportBounds,
} from './MapboxCanvas';
import { MapQuickDates, MapViewControls } from './MapOverlay';
import { TopBar } from './TopBar';
import { ShowRail, type RosterTab } from './ShowRail';

function parseDatePreset(raw: string | null): DatePreset {
  return DATE_PRESETS.includes(raw as DatePreset) ? (raw as DatePreset) : 'all';
}

function parseTypeFilter(raw: string | null): EventTypeFilter {
  return EVENT_TYPE_FILTERS.includes(raw as EventTypeFilter) ? (raw as EventTypeFilter) : 'all';
}

function parsePriceFilter(raw: string | null): PricePreset {
  return PRICE_PRESETS.includes(raw as PricePreset) ? (raw as PricePreset) : 'all';
}

/** Query key of the unfiltered catalog, which the server preloads. */
const INITIAL_QUERY_KEY = 'all|all|all|all|||';

const ENTRY_SEEN_KEY = 'lumio:entry-seen';

// The intro and landing (three.js, WebGL scenes) load only when they will
// show, so returning visitors who go straight to the map never download them.
const loadEntrySequence = () => import('../landing/EntrySequence');
const EntrySequence = lazy(() => loadEntrySequence().then((m) => ({ default: m.EntrySequence })));
// First visit: start fetching it right away, in parallel with hydration
if (typeof document !== 'undefined' && !document.documentElement.hasAttribute('data-lumio-seen')) {
  void loadEntrySequence();
}
const DEEP_LINK_PARAMS = ['event', 'q', 'city', 'type', 'price', 'date', 'from', 'to'];

/** Reads the "entry seen" flag without a hydration mismatch (server: unknown). */
function useEntrySeen(): 'unknown' | 'seen' | 'unseen' {
  return useSyncExternalStore(
    (onChange) => {
      window.addEventListener('storage', onChange);
      return () => window.removeEventListener('storage', onChange);
    },
    () => {
      try {
        return localStorage.getItem(ENTRY_SEEN_KEY) ? 'seen' : 'unseen';
      } catch {
        return 'seen';
      }
    },
    () => 'unknown',
  );
}

interface MapExplorerProps {
  /** Unfiltered shows read on the server, so the first paint has pins and cards. */
  initialData?: EventsApiResponse;
  /** Whether the request looks like a desktop browser (phones get the bottom sheet). */
  initialDesktop?: boolean;
  /** Mapbox public token from the server, so the map needn't fetch it first. */
  mapboxToken?: string;
}

export function MapExplorer({ initialData, initialDesktop = true, mapboxToken }: MapExplorerProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const locale: Locale = normalizeLocale(searchParams.get('lang'));
  const t = getMessages(locale);

  const selectedCity = searchParams.get('city') ?? 'all';
  const selectedType = parseTypeFilter(searchParams.get('type'));
  const selectedPrice = parsePriceFilter(searchParams.get('price'));
  const selectedDate = parseDatePreset(searchParams.get('date'));
  const fromDate = searchParams.get('from') ?? '';
  const toDate = searchParams.get('to') ?? '';
  const urlQuery = searchParams.get('q') ?? '';
  const selectedEventSlug = searchParams.get('event');

  const [searchDraft, setSearchDraft] = useState<{ base: string; value: string } | null>(null);
  const searchInput = searchDraft && searchDraft.base === urlQuery ? searchDraft.value : urlQuery;
  const setSearchInput = useCallback(
    (value: string) => setSearchDraft({ base: urlQuery, value }),
    [urlQuery],
  );

  const queryKey = `${selectedCity}|${selectedType}|${selectedPrice}|${selectedDate}|${fromDate}|${toDate}|${urlQuery}`;
  const [events, setEvents] = useState<EventListItem[]>(() => initialData?.events ?? []);
  const [catalogEvents, setCatalogEvents] = useState<EventListItem[]>(() => initialData?.events ?? []);
  const [loadedQueryKey, setLoadedQueryKey] = useState<string | null>(() =>
    initialData ? INITIAL_QUERY_KEY : null,
  );
  const hasHydratedInitialRef = useRef(Boolean(initialData));
  const loading = loadedQueryKey !== queryKey;
  const [dbConfigured, setDbConfigured] = useState(() => initialData?.meta?.dbConfigured ?? true);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(() => initialData?.meta?.lastSyncedAt ?? null);
  const [cityCounts, setCityCounts] = useState<CityCountItem[]>(() => initialData?.meta?.cityCounts ?? []);
  const [rosterTab, setRosterTab] = useState<RosterTab>('all');
  const [mapBounds, setMapBounds] = useState<MapViewportBounds | null>(null);
  const [locateTarget, setLocateTarget] = useState<LocateTarget | null>(null);
  const [locating, setLocating] = useState(false);
  const [hoveredEventId, setHoveredEventId] = useState<string | null>(null);
  const [previewEventId, setPreviewEventId] = useState<string | null>(null);
  const [mapStyle, setMapStyle] = useState<MapboxStyleKey>('paper');
  const [openPopover, setOpenPopover] = useState<'filters' | 'settings' | null>(null);
  // Phones: the list folded down to a bar so the map fills the screen
  const [mapFocused, setMapFocused] = useState(false);
  const [fitAllRequest, setFitAllRequest] = useState(0);

  const surface = mapStyle === 'paper' ? 'paper' : 'ink';

  // Entry sequence (intro loader + landing) shows on first visit only, and
  // never in front of a deep link (shared show, search or filter URL).
  const entrySeen = useEntrySeen();
  const [entryOverride, setEntryOverride] = useState<'intro' | 'landing' | 'done' | null>(null);
  const [entryKey, setEntryKey] = useState(0);
  const isDeepLink = DEEP_LINK_PARAMS.some((key) => searchParams.has(key));
  const entryStage: 'pending' | 'intro' | 'landing' | 'done' =
    entryOverride ??
    (searchParams.has('home')
      ? 'landing'
      : entrySeen === 'unknown'
        ? 'pending'
        : entrySeen === 'seen' || isDeepLink
          ? 'done'
          : 'intro');

  const updateParams = useCallback(
    (updates: Record<string, string | null>) => {
      const next = new URLSearchParams(searchParams.toString());
      for (const [key, val] of Object.entries(updates)) {
        if (!val || val === 'all') {
          next.delete(key);
        } else {
          next.set(key, val);
        }
      }
      const qs = next.toString();
      const href = qs ? `${pathname}?${qs}` : pathname;
      if ('lang' in updates) {
        // The server-rendered shell (html lang, metadata) follows the language
        router.replace(href, { scroll: false });
        return;
      }
      // Filters, search and the open show live only in the browser: the list
      // fetches /api/events itself. Writing the URL directly updates
      // useSearchParams at once, where router.replace re-rendered the whole
      // page on the server first, so taps felt dead and quick ones were lost.
      window.history.replaceState(null, '', href);
    },
    [pathname, router, searchParams],
  );

  // Debounce search input -> URL searchParams
  useEffect(() => {
    const timer = setTimeout(() => {
      if (searchInput !== urlQuery) {
        updateParams({ q: searchInput.trim() || null });
      }
    }, 260);
    return () => clearTimeout(timer);
  }, [searchInput, urlQuery, updateParams]);

  // Fetch filtered events whenever query params change (the unfiltered
  // catalog arrives with the page, so the first run skips it)
  useEffect(() => {
    if (hasHydratedInitialRef.current && queryKey === INITIAL_QUERY_KEY) {
      hasHydratedInitialRef.current = false;
      return;
    }
    hasHydratedInitialRef.current = false;
    const controller = new AbortController();

    const apiParams = new URLSearchParams();
    if (selectedCity !== 'all') apiParams.set('city', selectedCity);
    if (selectedType !== 'all') apiParams.set('type', selectedType);
    if (selectedPrice !== 'all') apiParams.set('price', selectedPrice);
    if (fromDate || toDate) {
      if (fromDate) apiParams.set('from', fromDate);
      if (toDate) apiParams.set('to', toDate);
    } else if (selectedDate !== 'all') {
      apiParams.set('date', selectedDate);
    }
    if (urlQuery) apiParams.set('q', urlQuery);

    const qs = apiParams.toString();
    fetch(qs ? `/api/events?${qs}` : '/api/events', { signal: controller.signal })
      .then(async (res) => {
        if (controller.signal.aborted) return;
        const data = (await res.json()) as EventsApiResponse;
        if (controller.signal.aborted) return;
        setEvents(data.events ?? []);
        if (queryKey === INITIAL_QUERY_KEY) {
          setCatalogEvents(data.events ?? []);
        }
        setDbConfigured(data.meta?.dbConfigured ?? res.status !== 503);
        setLastSyncedAt(data.meta?.lastSyncedAt ?? null);
        setCityCounts(data.meta?.cityCounts ?? []);
      })
      .catch((err) => {
        if (controller.signal.aborted || (err instanceof Error && err.name === 'AbortError')) {
          return;
        }
        console.error('[MapExplorer] Failed to load events:', err);
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoadedQueryKey(queryKey);
        }
      });

    return () => controller.abort();
  }, [queryKey, selectedCity, selectedType, selectedPrice, selectedDate, fromDate, toDate, urlQuery]);

  // Escape key hierarchy: popovers -> detail view
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key !== 'Escape') return;
      if (openPopover) {
        setOpenPopover(null);
      } else if (selectedEventSlug) {
        updateParams({ event: null });
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [openPopover, selectedEventSlug, updateParams]);

  // The card a phone user has centred (or a desktop user is pointing at) is
  // likely the next one opened: fetch its big detail poster ahead of the tap
  const pointedEventId = hoveredEventId ?? previewEventId;
  useEffect(() => {
    if (!pointedEventId) return;
    const timer = setTimeout(() => {
      const ev = events.find((e) => e.id === pointedEventId);
      if (ev) warmPoster(ev.posterUrl, 720);
    }, 180);
    return () => clearTimeout(timer);
  }, [pointedEventId, events]);

  const selectedEvent = useMemo(
    () =>
      events.find((e) => e.slug === selectedEventSlug) ??
      catalogEvents.find((e) => e.slug === selectedEventSlug) ??
      null,
    [events, catalogEvents, selectedEventSlug],
  );

  // Dots under calendar days that have shows
  const eventCountsByDate = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const ev of catalogEvents.length > 0 ? catalogEvents : events) {
      const key = formatCstDateKey(new Date(ev.startTime));
      counts[key] = (counts[key] ?? 0) + 1;
    }
    return counts;
  }, [catalogEvents, events]);

  // "In view": shows inside the map frame, nearest the centre first
  const inViewEvents = useMemo(() => {
    if (!mapBounds) return events;
    const inside: Array<{ item: EventListItem; distanceMeters: number }> = [];
    for (const ev of events) {
      const wgs = gcj02ToWgs84(ev.lng, ev.lat);
      if (
        wgs.lng >= mapBounds.minLng &&
        wgs.lng <= mapBounds.maxLng &&
        wgs.lat >= mapBounds.minLat &&
        wgs.lat <= mapBounds.maxLat
      ) {
        inside.push({
          item: ev,
          distanceMeters: haversineMeters(wgs.lng, wgs.lat, mapBounds.centerLng, mapBounds.centerLat),
        });
      }
    }
    inside.sort((a, b) => a.distanceMeters - b.distanceMeters);
    return inside.map((entry) => entry.item);
  }, [events, mapBounds]);

  // Searching an artist on tour draws their stops in date order
  const tourRouteEvents = useMemo(() => {
    if (urlQuery.trim().length < 2 || events.length < 2 || events.length > 24) return [];
    const distinctCoords = new Set(events.map((e) => `${e.lng.toFixed(4)},${e.lat.toFixed(4)}`));
    if (distinctCoords.size < 2) return [];
    return [...events].sort((a, b) => a.startTime.localeCompare(b.startTime));
  }, [events, urlQuery]);

  const handleLocateMe = useCallback(() => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) return;
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocateTarget({ lng: pos.coords.longitude, lat: pos.coords.latitude, ts: Date.now() });
        setRosterTab('in_view');
        setLocating(false);
      },
      () => setLocating(false),
      { enableHighAccuracy: false, timeout: 8000, maximumAge: 60_000 },
    );
  }, []);

  const entryPosters = useMemo(() => {
    const urls = new Set<string>();
    for (const ev of catalogEvents) {
      const url = getDisplayPosterUrl(ev.posterUrl, 360);
      // Same-origin only, so the WebGL poster wall never taints its canvas
      if (url && url.startsWith('/')) urls.add(url);
      if (urls.size >= 14) break;
    }
    urls.add(DEFAULT_POSTER_URL);
    return [...urls];
  }, [catalogEvents]);

  // Phones: the next few shows under the landing's mic
  const entryUpcoming = useMemo<EntryShow[]>(() => {
    return catalogEvents
      .filter((ev) => ev.posterUrl)
      .sort((a, b) => a.startTime.localeCompare(b.startTime))
      .slice(0, 4)
      .map((ev) => ({
        slug: ev.slug,
        title: showTitle(ev, locale),
        thumbUrl: getDisplayPosterUrl(ev.posterUrl, 120) ?? DEFAULT_POSTER_URL,
        dateLabel: formatEditorialDate(ev.startTime, locale),
      }));
  }, [catalogEvents, locale]);

  const handleEnter = useCallback((action: EntryAction, showSlug?: string) => {
    try {
      localStorage.setItem(ENTRY_SEEN_KEY, '1');
    } catch {
      // Private mode: the landing simply shows again next visit.
    }
    document.documentElement.setAttribute('data-lumio-seen', '');
    if (action !== 'map') {
      router.push(`/${action}${locale === 'en' ? '?lang=en' : ''}`);
      return;
    }
    setEntryOverride('done');
    if (showSlug) updateParams({ home: null, event: showSlug });
    else if (searchParams.has('home')) updateParams({ home: null });
  }, [locale, router, searchParams, updateParams]);

  const openSubmitPage = useCallback(() => {
    router.push(`/submit${locale === 'en' ? '?lang=en' : ''}`);
  }, [locale, router]);

  // While the landing is up, warm the pages its menu leads to
  const landingVisible = entryStage === 'intro' || entryStage === 'landing';
  useEffect(() => {
    if (!landingVisible) return;
    for (const path of ['/shows', '/cities', '/artists', '/submit']) {
      try {
        router.prefetch(path);
      } catch {
        // Prefetch is only a speed-up
      }
    }
  }, [landingVisible, router]);

  const backToHome = useCallback(() => {
    setOpenPopover(null);
    setEntryKey((k) => k + 1);
    setEntryOverride('landing');
  }, []);

  const resetAllFilters = useCallback(() => {
    setSearchDraft(null);
    updateParams({
      city: null,
      type: null,
      price: null,
      date: null,
      from: null,
      to: null,
      q: null,
      event: null,
    });
  }, [updateParams]);

  return (
    <main
      data-surface="paper"
      className="rr-cursor relative h-[100dvh] w-screen overflow-hidden bg-[var(--rr-paper)] text-[#161616] [--rail-h:calc(178px+env(safe-area-inset-bottom))] sm:[--rail-h:calc(206px+env(safe-area-inset-bottom))]"
    >
      {/* 16mm animated film grain texture */}
      <div className="rr-grain" aria-hidden="true" />

      {/* Map UI is inert while the entry overlay is in front of it */}
      <div className="contents" inert={entryStage !== 'done'}>
        {/* The map, framed like a print pinned to the page */}
        <div
          data-surface={surface}
          className="lumio-map-frame fixed top-[calc(100px+env(safe-area-inset-top))] right-3 bottom-[calc(var(--rail-h)+12px)] left-3 z-0 border border-[#161616] bg-[var(--surface-bg)] lg:top-20 lg:right-5 lg:bottom-5 lg:left-[400px]"
        >
          {(['-top-[3px] -left-[3px]', '-top-[3px] -right-[3px]', '-bottom-[3px] -left-[3px]', '-right-[3px] -bottom-[3px]'] as const).map(
            (pos) => (
              <span
                key={pos}
                aria-hidden="true"
                className={`pointer-events-none absolute z-10 h-[5px] w-[5px] bg-[#161616] ${pos}`}
              />
            ),
          )}
          <MapboxCanvas
            token={mapboxToken}
            events={events}
            selectedCity={selectedCity}
            selectedEventSlug={selectedEventSlug}
            hoveredEventId={hoveredEventId}
            previewEventId={selectedEventSlug ? null : previewEventId}
            mapStyle={mapStyle}
            onSelectEvent={(ev) => {
              setOpenPopover(null);
              updateParams({ event: ev.slug });
            }}
            onBoundsChange={setMapBounds}
            locateTarget={locateTarget}
            fitAllRequest={fitAllRequest}
            tourRouteEvents={tourRouteEvents}
            locale={locale}
            t={t}
          />
          <MapQuickDates
            selectedDate={selectedDate}
            hasRange={Boolean(fromDate || toDate)}
            onSelectDate={(date) => updateParams({ date, from: null, to: null, event: null })}
            t={t}
          />
          <MapViewControls
            onLocateMe={handleLocateMe}
            locating={locating}
            onFitAll={() => {
              setPreviewEventId(null);
              if (selectedEventSlug) updateParams({ event: null });
              setFitAllRequest(Date.now());
            }}
            mapFocused={mapFocused}
            onToggleMapFocus={() => setMapFocused((v) => !v)}
            t={t}
          />
        </div>

        {/* Sharp Industrial 3-Zone Top Bar */}
        <TopBar
          locale={locale}
          onSelectLocale={(nextLang) => updateParams({ lang: nextLang })}
          t={t}
          searchQuery={searchInput}
          onSearchChange={setSearchInput}
          selectedCity={selectedCity}
          onSelectCity={(city) => updateParams({ city, event: null })}
          selectedType={selectedType}
          onSelectType={(type) => updateParams({ type, event: null })}
          selectedPrice={selectedPrice}
          onSelectPrice={(price) => updateParams({ price, event: null })}
          selectedDate={selectedDate}
          onSelectDate={(date) =>
            updateParams({ date, from: null, to: null, event: null })
          }
          fromDate={fromDate}
          toDate={toDate}
          onDateRangeChange={(from, to) =>
            updateParams({
              date: null,
              from: from || null,
              to: to || null,
              event: null,
            })
          }
          eventCountsByDate={eventCountsByDate}
          surface={surface}
          onResetFilters={resetAllFilters}
          mapStyle={mapStyle}
          onSelectMapStyle={setMapStyle}
          totalEvents={events.length}
          lastSyncedAt={lastSyncedAt}
          dbConfigured={dbConfigured}
          cityCounts={cityCounts}
          suggestionEvents={catalogEvents.length > 0 ? catalogEvents : events}
          onSelectEvent={(ev) => {
            setOpenPopover(null);
            updateParams({ event: ev.slug });
          }}
          onOpenSubmit={openSubmitPage}
          onBackHome={backToHome}
          openPopover={openPopover}
          onOpenPopoverChange={setOpenPopover}
        />

        {/* Show list / show detail, on the page's left edge */}
        <ShowRail
          initialDesktop={initialDesktop}
          events={events}
          loading={loading}
          dbConfigured={dbConfigured}
          selectedEvent={selectedEvent}
          selectedCity={selectedCity}
          selectedType={selectedType}
          selectedPrice={selectedPrice}
          selectedDate={selectedDate}
          fromDate={fromDate}
          toDate={toDate}
          searchQuery={urlQuery}
          rosterTab={rosterTab}
          onSelectRosterTab={setRosterTab}
          inViewEvents={inViewEvents}
          catalogEvents={catalogEvents}
          onLocateMe={handleLocateMe}
          locating={locating}
          tourRouteActive={tourRouteEvents.length >= 2}
          onClearCity={() => updateParams({ city: null, event: null })}
          onClearType={() => updateParams({ type: null, event: null })}
          onClearPrice={() => updateParams({ price: null, event: null })}
          onClearDate={() => updateParams({ date: null, from: null, to: null, event: null })}
          onClearSearch={() => {
            setSearchDraft(null);
            updateParams({ q: null, event: null });
          }}
          onSelectEvent={(ev) => {
            setOpenPopover(null);
            updateParams({ event: ev.slug });
          }}
          onCloseDetail={() => updateParams({ event: null })}
          onSelectArtist={(artist) => {
            setSearchInput(artist);
            updateParams({ q: artist, event: null });
          }}
          onHoverEvent={setHoveredEventId}
          onPreviewEvent={setPreviewEventId}
          mapFocused={mapFocused}
          onMapFocusChange={setMapFocused}
          locale={locale}
          t={t}
        />

      </div>

      {/* First-visit intro loader + landing hero, in front of the live map */}
      {entryStage === 'pending' && (
        <div className="lumio-entry-boot fixed inset-0 z-[60] bg-[#050505]" aria-hidden="true" />
      )}
      {(entryStage === 'intro' || entryStage === 'landing') && (
        <Suspense
          fallback={
            <div
              className={`fixed inset-0 z-[60] ${entryStage === 'intro' ? 'bg-[#050505]' : 'rr-paper'}`}
              aria-hidden="true"
            />
          }
        >
          <EntrySequence
            key={entryKey}
            startAt={entryStage}
            locale={locale}
            onSelectLocale={(nextLang) => updateParams({ lang: nextLang })}
            t={t}
            posters={entryPosters}
            upcoming={entryUpcoming}
            onEnter={handleEnter}
          />
        </Suspense>
      )}
    </main>
  );
}
