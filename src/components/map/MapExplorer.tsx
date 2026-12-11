'use client';

import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import {
  DATE_PRESETS,
  EVENT_TYPE_FILTERS,
  PRICE_PRESETS,
  type DatePreset,
  type EventTypeFilter,
  type PricePreset,
} from '@/lib/events/query';
import type { CityCountItem, EventListItem, EventsApiResponse } from '@/lib/events/types';
import { gcj02ToWgs84 } from '@/lib/geo/coord-transform';
import { getMessages, normalizeLocale, type Locale } from '@/lib/i18n';
import { formatCstDateKey, haversineMeters } from '@/lib/ingestion/dedupe';
import { SubmitEventModal } from '../submit/SubmitEventModal';
import { ArcadeCoinSlot } from './ArcadeCoinSlot';
import {
  MapboxCanvas,
  type LocateTarget,
  type MapboxStyleKey,
  type MapViewportBounds,
} from './MapboxCanvas';
import { TopBar } from './TopBar';
import { UnifiedEventCard, type RosterTab } from './UnifiedEventCard';

const SAVED_STORAGE_KEY = 'lumio_saved_shows_v1';
const SAVED_EVENT_NAME = 'lumio-saved-shows-change';
const INITIAL_QUERY_KEY = 'all|all|all|all|||';

function subscribeSavedStore(callback: () => void): () => void {
  window.addEventListener('storage', callback);
  window.addEventListener(SAVED_EVENT_NAME, callback);
  return () => {
    window.removeEventListener('storage', callback);
    window.removeEventListener(SAVED_EVENT_NAME, callback);
  };
}

function getSavedSnapshot(): string {
  try {
    return window.localStorage.getItem(SAVED_STORAGE_KEY) ?? '[]';
  } catch {
    return '[]';
  }
}

function getSavedServerSnapshot(): string {
  return '[]';
}

function parseDatePreset(raw: string | null): DatePreset {
  return DATE_PRESETS.includes(raw as DatePreset) ? (raw as DatePreset) : 'all';
}

function parseTypeFilter(raw: string | null): EventTypeFilter {
  return EVENT_TYPE_FILTERS.includes(raw as EventTypeFilter) ? (raw as EventTypeFilter) : 'all';
}

function parsePriceFilter(raw: string | null): PricePreset {
  return PRICE_PRESETS.includes(raw as PricePreset) ? (raw as PricePreset) : 'all';
}

interface MapExplorerProps {
  initialData?: EventsApiResponse;
}

export function MapExplorer({ initialData }: MapExplorerProps) {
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
  const [catalogEvents, setCatalogEvents] = useState<EventListItem[]>(
    () => initialData?.events ?? [],
  );
  const [loadedQueryKey, setLoadedQueryKey] = useState<string | null>(() =>
    initialData ? INITIAL_QUERY_KEY : null,
  );
  const hasHydratedInitialRef = useRef(Boolean(initialData));
  const loading = loadedQueryKey !== queryKey;
  const [dbConfigured, setDbConfigured] = useState(() => initialData?.meta?.dbConfigured ?? true);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(
    () => initialData?.meta?.lastSyncedAt ?? null,
  );
  const [cityCounts, setCityCounts] = useState<CityCountItem[]>(
    () => initialData?.meta?.cityCounts ?? [],
  );
  const [hoveredEventId, setHoveredEventId] = useState<string | null>(null);
  const [mapStyle, setMapStyle] = useState<MapboxStyleKey>('paper');
  const [openPopover, setOpenPopover] = useState<'filters' | 'settings' | null>(null);
  const [submitOpen, setSubmitOpen] = useState(false);

  const [rosterTab, setRosterTab] = useState<RosterTab>('all');
  const [mapBounds, setMapBounds] = useState<MapViewportBounds | null>(null);
  const [locateTarget, setLocateTarget] = useState<LocateTarget | null>(null);
  const [locating, setLocating] = useState(false);

  const rawSavedJson = useSyncExternalStore(
    subscribeSavedStore,
    getSavedSnapshot,
    getSavedServerSnapshot,
  );
  const savedIds = useMemo(() => {
    try {
      const parsed = JSON.parse(rawSavedJson);
      return Array.isArray(parsed)
        ? new Set<string>(parsed.filter((item): item is string => typeof item === 'string'))
        : new Set<string>();
    } catch {
      return new Set<string>();
    }
  }, [rawSavedJson]);

  const toggleSaveShow = useCallback((eventId: string) => {
    try {
      const currentRaw = window.localStorage.getItem(SAVED_STORAGE_KEY) ?? '[]';
      const parsed = JSON.parse(currentRaw);
      const list = Array.isArray(parsed)
        ? parsed.filter((item): item is string => typeof item === 'string')
        : [];
      const next = list.includes(eventId)
        ? list.filter((id) => id !== eventId)
        : [eventId, ...list];
      window.localStorage.setItem(SAVED_STORAGE_KEY, JSON.stringify(next));
      window.dispatchEvent(new Event(SAVED_EVENT_NAME));
    } catch {
      // ignore storage quota or privacy-mode restrictions
    }
  }, []);

  const surface: 'paper' | 'ink' = mapStyle === 'paper' ? 'paper' : 'ink';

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
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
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

  // Fetch filtered events whenever query params change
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

  // Escape key hierarchy: modal -> popovers -> detail view
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key !== 'Escape') return;
      if (submitOpen) {
        setSubmitOpen(false);
      } else if (openPopover) {
        setOpenPopover(null);
      } else if (selectedEventSlug) {
        updateParams({ event: null });
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [submitOpen, openPopover, selectedEventSlug, updateParams]);

  const selectedEvent = useMemo(
    () =>
      events.find((e) => e.slug === selectedEventSlug) ??
      catalogEvents.find((e) => e.slug === selectedEventSlug) ??
      null,
    [events, catalogEvents, selectedEventSlug],
  );

  const eventCountsByDate = useMemo(() => {
    const counts: Record<string, number> = {};
    const source = catalogEvents.length > 0 ? catalogEvents : events;
    for (const ev of source) {
      const key = formatCstDateKey(new Date(ev.startTime));
      counts[key] = (counts[key] ?? 0) + 1;
    }
    return counts;
  }, [catalogEvents, events]);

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
          distanceMeters: haversineMeters(
            wgs.lng,
            wgs.lat,
            mapBounds.centerLng,
            mapBounds.centerLat,
          ),
        });
      }
    }
    inside.sort((a, b) => a.distanceMeters - b.distanceMeters);
    return inside.map((entry) => entry.item);
  }, [events, mapBounds]);

  const savedEvents = useMemo(() => {
    const combined = new Map<string, EventListItem>();
    for (const ev of events) combined.set(ev.id, ev);
    for (const ev of catalogEvents) {
      if (!combined.has(ev.id)) combined.set(ev.id, ev);
    }
    return Array.from(combined.values()).filter((ev) => savedIds.has(ev.id));
  }, [events, catalogEvents, savedIds]);

  const rosterEvents =
    rosterTab === 'in_view' ? inViewEvents : rosterTab === 'saved' ? savedEvents : events;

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
        setLocateTarget({
          lng: pos.coords.longitude,
          lat: pos.coords.latitude,
          ts: Date.now(),
        });
        setRosterTab('in_view');
        setLocating(false);
      },
      () => {
        setLocating(false);
      },
      { enableHighAccuracy: false, timeout: 8000, maximumAge: 60_000 },
    );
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
      data-surface={surface}
      className="relative h-[100dvh] w-screen overflow-hidden bg-[var(--surface-bg)] text-[var(--surface-ink)]"
    >
      {/* 16mm animated film grain texture */}
      <div className="rr-grain" aria-hidden="true" />

      {/* Full-viewport Mapbox GL JS Canvas */}
      <MapboxCanvas
        events={events}
        selectedCity={selectedCity}
        selectedEventSlug={selectedEventSlug}
        hoveredEventId={hoveredEventId}
        mapStyle={mapStyle}
        onSelectEvent={(ev) => {
          setOpenPopover(null);
          updateParams({ event: ev.slug });
        }}
        onBoundsChange={setMapBounds}
        locateTarget={locateTarget}
        tourRouteEvents={tourRouteEvents}
        locale={locale}
        t={t}
      />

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
        onOpenSubmit={() => setSubmitOpen(true)}
        openPopover={openPopover}
        onOpenPopoverChange={setOpenPopover}
      />

      {/* Print-Proof Roster Grid & Tilted Dark Editorial Detail Modal */}
      <UnifiedEventCard
        events={rosterEvents}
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
        allCount={events.length}
        inViewCount={inViewEvents.length}
        savedCount={savedEvents.length}
        savedIds={savedIds}
        onToggleSave={toggleSaveShow}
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
        locale={locale}
        t={t}
      />

      {/* Skeuomorphic Chrome + Crimson LED Arcade Coin-Slot Widget */}
      <ArcadeCoinSlot onClick={() => setSubmitOpen(true)} t={t} />

      {/* Community Submission Modal */}
      <SubmitEventModal
        open={submitOpen}
        onClose={() => setSubmitOpen(false)}
        defaultCity={selectedCity}
        locale={locale}
        t={t}
      />
    </main>
  );
}
