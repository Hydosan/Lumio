'use client';

import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  DATE_PRESETS,
  EVENT_TYPE_FILTERS,
  type DatePreset,
  type EventTypeFilter,
} from '@/lib/events/query';
import type { CityCountItem, EventListItem, EventsApiResponse } from '@/lib/events/types';
import { getMessages, normalizeLocale, type Locale } from '@/lib/i18n';
import { SubmitEventModal } from '../submit/SubmitEventModal';
import { ArcadeCoinSlot } from './ArcadeCoinSlot';
import { MapboxCanvas, type MapboxStyleKey } from './MapboxCanvas';
import { TopBar } from './TopBar';
import { UnifiedEventCard } from './UnifiedEventCard';

function parseDatePreset(raw: string | null): DatePreset {
  return DATE_PRESETS.includes(raw as DatePreset) ? (raw as DatePreset) : 'all';
}

function parseTypeFilter(raw: string | null): EventTypeFilter {
  return EVENT_TYPE_FILTERS.includes(raw as EventTypeFilter) ? (raw as EventTypeFilter) : 'all';
}

export function MapExplorer() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const locale: Locale = normalizeLocale(searchParams.get('lang'));
  const t = getMessages(locale);

  const selectedCity = searchParams.get('city') ?? 'all';
  const selectedType = parseTypeFilter(searchParams.get('type'));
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

  const queryKey = `${selectedCity}|${selectedType}|${selectedDate}|${fromDate}|${toDate}|${urlQuery}`;
  const [events, setEvents] = useState<EventListItem[]>([]);
  const [catalogEvents, setCatalogEvents] = useState<EventListItem[]>([]);
  const [loadedQueryKey, setLoadedQueryKey] = useState<string | null>(null);
  const loading = loadedQueryKey !== queryKey;
  const [dbConfigured, setDbConfigured] = useState(true);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [cityCounts, setCityCounts] = useState<CityCountItem[]>([]);
  const [hoveredEventId, setHoveredEventId] = useState<string | null>(null);
  const [mapStyle, setMapStyle] = useState<MapboxStyleKey>('paper');
  const [openPopover, setOpenPopover] = useState<'filters' | 'settings' | null>(null);
  const [submitOpen, setSubmitOpen] = useState(false);

  const surface = mapStyle === 'paper' ? 'paper' : 'ink';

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
    const controller = new AbortController();

    const apiParams = new URLSearchParams();
    if (selectedCity !== 'all') apiParams.set('city', selectedCity);
    if (selectedType !== 'all') apiParams.set('type', selectedType);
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
        if (
          selectedCity === 'all' &&
          selectedType === 'all' &&
          selectedDate === 'all' &&
          !fromDate &&
          !toDate &&
          !urlQuery
        ) {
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
  }, [queryKey, selectedCity, selectedType, selectedDate, fromDate, toDate, urlQuery]);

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
    () => events.find((e) => e.slug === selectedEventSlug) ?? null,
    [events, selectedEventSlug],
  );

  const resetAllFilters = useCallback(() => {
    setSearchDraft(null);
    updateParams({
      city: null,
      type: null,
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
        events={events}
        loading={loading}
        dbConfigured={dbConfigured}
        selectedEvent={selectedEvent}
        selectedCity={selectedCity}
        selectedType={selectedType}
        selectedDate={selectedDate}
        fromDate={fromDate}
        toDate={toDate}
        searchQuery={urlQuery}
        onClearCity={() => updateParams({ city: null, event: null })}
        onClearType={() => updateParams({ type: null, event: null })}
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
