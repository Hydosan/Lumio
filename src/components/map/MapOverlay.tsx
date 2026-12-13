'use client';

import { List, LocateFixed, Maximize2, Scan } from 'lucide-react';
import type { DatePreset } from '@/lib/events/filters';
import type { Messages } from '@/lib/i18n';
import { haptic } from '@/lib/client/haptics';

const QUICK_DATES = ['all', 'tonight', 'weekend', '30d'] as const satisfies readonly DatePreset[];

interface MapQuickDatesProps {
  selectedDate: DatePreset;
  /** A custom from/to range is set: none of the presets is active. */
  hasRange: boolean;
  onSelectDate: (date: DatePreset) => void;
  t: Messages;
}

/**
 * One-tap date filters pinned to the map's top-left corner: "what's on
 * tonight" is the most common question, so it shouldn't sit behind the
 * filter panel.
 */
export function MapQuickDates({ selectedDate, hasRange, onSelectDate, t }: MapQuickDatesProps) {
  const labels: Record<(typeof QUICK_DATES)[number], string> = {
    all: t.map.quickAll,
    tonight: t.filters.tonight,
    weekend: t.filters.weekend,
    '30d': t.filters.next30d,
  };
  return (
    <div
      role="group"
      aria-label={t.map.quickDatesLabel}
      className="pointer-events-auto absolute top-2 left-2 z-10 flex max-w-[calc(100%-64px)] overflow-x-auto [scrollbar-width:none] lg:top-2.5 lg:left-2.5 [&::-webkit-scrollbar]:hidden"
    >
      {QUICK_DATES.map((preset) => {
        const active = !hasRange && selectedDate === preset;
        return (
          <button
            key={preset}
            type="button"
            aria-pressed={active}
            onClick={() => {
              if (active) return;
              haptic(6);
              onSelectDate(preset);
            }}
            className={`rr-press -ml-px inline-flex h-8 shrink-0 cursor-pointer items-center border border-[#161616] px-2.5 text-[13px] font-medium whitespace-nowrap transition-colors first:ml-0 ${
              active
                ? 'bg-[#161616] text-[#efefef]'
                : 'bg-[var(--rr-paper)] text-[#161616] hover:text-[#E51919]'
            }`}
          >
            {labels[preset]}
          </button>
        );
      })}
    </div>
  );
}

interface MapViewControlsProps {
  onLocateMe: () => void;
  locating: boolean;
  onFitAll: () => void;
  /** Phones: the list is folded down to a bar and the map fills the screen. */
  mapFocused: boolean;
  onToggleMapFocus: () => void;
  t: Messages;
}

/**
 * Map buttons in the top-right corner: find me, see every show, and (phones)
 * fold the list away so the map fills the screen. On desktop they sit under
 * Mapbox's zoom buttons; when the map is short (list pulled up) they line up
 * in a row instead of covering half of it.
 */
export function MapViewControls({
  onLocateMe,
  locating,
  onFitAll,
  mapFocused,
  onToggleMapFocus,
  t,
}: MapViewControlsProps) {
  const btn =
    'rr-press -mt-px inline-flex h-10 w-10 cursor-pointer items-center justify-center border border-[#161616] bg-[var(--rr-paper)] text-[#161616] transition-colors first:mt-0 hover:text-[#E51919] disabled:cursor-wait lg:h-8 lg:w-8';
  return (
    <div className="lumio-map-controls pointer-events-auto absolute top-2 right-2 z-10 flex flex-col lg:top-[78px] lg:right-2.5">
      <button
        type="button"
        onClick={() => {
          haptic(6);
          onToggleMapFocus();
        }}
        aria-label={mapFocused ? t.map.showList : t.map.focusMap}
        aria-pressed={mapFocused}
        className={`${btn} lg:hidden`}
      >
        {mapFocused ? (
          <List className="h-4 w-4" aria-hidden="true" />
        ) : (
          <Maximize2 className="h-4 w-4" aria-hidden="true" />
        )}
      </button>
      <button
        type="button"
        onClick={onLocateMe}
        disabled={locating}
        aria-label={t.list.locateMe}
        className={btn}
      >
        <LocateFixed className={`h-4 w-4 ${locating ? 'animate-spin text-[#E51919]' : ''}`} aria-hidden="true" />
      </button>
      <button
        type="button"
        onClick={() => {
          haptic(6);
          onFitAll();
        }}
        aria-label={t.map.fitAll}
        className={btn}
      >
        <Scan className="h-4 w-4" aria-hidden="true" />
      </button>
    </div>
  );
}
