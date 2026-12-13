'use client';

import { ChevronLeft, ChevronRight, Heart, LocateFixed, Navigation, X } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import Link from 'next/link';
import { citySlug, getCityDisplayName } from '@/lib/cities';
import { groupShowsByDay, type ShowGroupKey } from '@/lib/events/groups';
import type { DatePreset, EventTypeFilter, PricePreset } from '@/lib/events/filters';
import type { EventType } from '@/db/schema';
import type { EventDetailResponse, EventListItem } from '@/lib/events/types';
import { orderedArtists, showTitle } from '@/lib/events/display';
import { HotTag, hotLabelFor } from '@/components/site/HotTag';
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
import { PosterTransitionTarget } from '../site/PosterTransitionTarget';
import { ShowActions } from '../site/ShowActions';
import { TicketButton } from '../site/TicketButton';
import { RollText } from '../ui/RollText';
import { startPosterTransition } from '@/lib/client/view-transition';
import { useSavedShows } from '@/lib/client/saved-shows';
import { haptic } from '@/lib/client/haptics';

/** List tabs: every show, those inside the map frame, or the ones marked 想去. */
export type RosterTab = 'all' | 'in_view' | 'saved';

interface ShowRailProps {
  /** Server's guess at the layout, from the request's device hints. */
  initialDesktop?: boolean;
  events: EventListItem[];
  loading: boolean;
  dbConfigured: boolean;
  selectedEvent: EventListItem | null;
  selectedCity: string;
  selectedType: EventTypeFilter;
  selectedPrice?: PricePreset;
  selectedDate: DatePreset;
  fromDate: string;
  toDate: string;
  searchQuery: string;
  rosterTab?: RosterTab;
  onSelectRosterTab?: (tab: RosterTab) => void;
  /** Shows inside the map frame, nearest the centre first. */
  inViewEvents?: EventListItem[];
  /** The unfiltered catalog, so saved shows outside the current filter still list. */
  catalogEvents?: EventListItem[];
  onLocateMe?: () => void;
  locating?: boolean;
  tourRouteActive?: boolean;
  onClearCity: () => void;
  onClearType: () => void;
  onClearPrice?: () => void;
  onClearDate: () => void;
  onClearSearch: () => void;
  onSelectEvent: (event: EventListItem) => void;
  onCloseDetail: () => void;
  onSelectArtist: (artist: string) => void;
  onHoverEvent: (eventId: string | null) => void;
  /** Phones: the show whose card is centred in the peek strip, for the map to glide to. */
  onPreviewEvent?: (eventId: string | null) => void;
  /** Phones: the list is folded down to its title bar so the map fills the screen. */
  mapFocused?: boolean;
  onMapFocusChange?: (focused: boolean) => void;
  locale: Locale;
  t: Messages;
}

/** `mini`: the list folded down to its title bar (phones, list view only). */
type Snap = 'mini' | 'peek' | 'half' | 'full';
type CardSelect = (ev: EventListItem, poster: HTMLElement | null) => void;

const INITIAL_BATCH = 12;
/** Map frame top on phones (top bar + search) — a full sheet stops there. */
const SHEET_TOP_GAP = 100;
const BATCH_STEP = 16;

/** Type pills printed on paper: ink, crimson and a cool blue. */
const TYPE_PILL: Record<EventType, string> = {
  livehouse: 'border-[#161616] text-[#161616]',
  concert: 'border-[#E51919] text-[#E51919]',
  festival: 'border-[#1d6fa5] text-[#1d6fa5]',
};

/**
 * The server and the hydration render use `serverGuess` (from the request's
 * device hints), so phones get the bottom sheet in the first paint instead of
 * the desktop rail snapping into a sheet once scripts run.
 */
function useIsDesktop(serverGuess: boolean): boolean {
  return useSyncExternalStore(
    (onChange) => {
      const mq = window.matchMedia('(min-width: 1024px)');
      mq.addEventListener('change', onChange);
      return () => mq.removeEventListener('change', onChange);
    },
    () => window.matchMedia('(min-width: 1024px)').matches,
    () => serverGuess,
  );
}

// Window height and safe-area insets, read once per resize
const VIEWPORT_FALLBACK = '800|0|0';
let viewportCache: string | null = null;
let safeProbe: HTMLDivElement | null = null;
function measureViewport(): string {
  if (!safeProbe) {
    safeProbe = document.createElement('div');
    safeProbe.setAttribute('aria-hidden', 'true');
    safeProbe.style.cssText =
      'position:fixed;top:0;left:0;width:0;visibility:hidden;pointer-events:none;padding-top:env(safe-area-inset-top);padding-bottom:env(safe-area-inset-bottom)';
    document.body.appendChild(safeProbe);
  }
  const cs = getComputedStyle(safeProbe);
  return `${window.innerHeight}|${parseFloat(cs.paddingTop) || 0}|${parseFloat(cs.paddingBottom) || 0}`;
}
function useViewport(): { vh: number; safeTop: number } {
  const raw = useSyncExternalStore(
    (onChange) => {
      const update = () => {
        const next = measureViewport();
        if (next !== viewportCache) {
          viewportCache = next;
          onChange();
        }
      };
      window.addEventListener('resize', update);
      window.addEventListener('orientationchange', update);
      return () => {
        window.removeEventListener('resize', update);
        window.removeEventListener('orientationchange', update);
      };
    },
    () => (viewportCache ??= measureViewport()),
    () => VIEWPORT_FALLBACK,
  );
  const [vh, safeTop] = raw.split('|').map(Number);
  return { vh, safeTop };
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
  onSelect: CardSelect;
  onHover: (id: string | null) => void;
  className?: string;
}) {
  return (
    <button
      type="button"
      onClick={(e) => onSelect(ev, e.currentTarget.querySelector<HTMLElement>('[data-vt-poster]'))}
      onMouseEnter={() => onHover(ev.id)}
      onMouseLeave={() => onHover(null)}
      onFocus={() => onHover(ev.id)}
      onBlur={() => onHover(null)}
      className={`rr-press group flex cursor-pointer flex-col text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E51919] ${className ?? ''}`}
    >
      <div className="relative w-full p-1">
        <RegistrationDots />
        <PosterFrame
          posterUrl={ev.posterUrl}
          title={showTitle(ev, locale)}
          serial={buildTicketSerial(ev)}
          imageWidth={360}
          dataVtPoster
          showSeeMoreHover
          seeMoreLabel={t.list.seeMore}
          hotLabel={hotLabelFor(ev.hotArtist, t.extra.hotLabel)}
        />
      </div>
      <div className="mt-2 flex items-baseline justify-between gap-2 text-[12px] font-medium tabular-nums">
        <span className="shrink-0 text-[#E51919]">{formatEditorialDate(ev.startTime, locale)}</span>
        <span className="truncate text-[#161616]/60">{locale === 'zh' ? ev.cityZh : ev.cityEn}</span>
      </div>
      <div className="mt-0.5 line-clamp-2 text-[14px] leading-[1.15] font-medium tracking-[-0.01em] text-[#161616] decoration-1 underline-offset-2 group-hover:underline">
        {showTitle(ev, locale)}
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
  wide = false,
  saved = false,
}: {
  ev: EventListItem;
  locale: Locale;
  t: Messages;
  onSelect: CardSelect;
  /** Full-width row for the expanded sheet, instead of a strip card. */
  wide?: boolean;
  saved?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={(e) => onSelect(ev, e.currentTarget.querySelector<HTMLElement>('[data-vt-poster]'))}
      className={`rr-press group flex shrink-0 cursor-pointer gap-3 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E51919] ${
        wide ? 'w-full' : 'w-[248px] snap-start sm:w-[300px]'
      }`}
    >
      {/* self-start: hug the poster, not the taller text beside it, so the
          corner marks frame the poster itself */}
      <div className="relative w-[68px] shrink-0 self-start p-1 sm:w-[88px]">
        <RegistrationDots />
        <PosterFrame
          posterUrl={ev.posterUrl}
          title={showTitle(ev, locale)}
          imageWidth={120}
          dataVtPoster
          hotLabel={hotLabelFor(ev.hotArtist, t.extra.hotLabel)}
          hotSize="xs"
        />
      </div>
      <div className="flex min-w-0 flex-1 flex-col py-0.5">
        <div className="flex items-baseline justify-between gap-2 text-[12px] font-medium tabular-nums">
          <span className="shrink-0 text-[#E51919]">{formatEditorialDate(ev.startTime, locale)}</span>
          <span className="flex min-w-0 items-center gap-1 truncate text-[#161616]/60">
            {saved && <Heart className="h-3 w-3 shrink-0 fill-[#E51919] text-[#E51919]" aria-label={t.pages.saved} />}
            {locale === 'zh' ? ev.cityZh : ev.cityEn}
          </span>
        </div>
        <div className="mt-1 line-clamp-2 text-[15px] leading-[1.15] font-medium tracking-[-0.01em] text-[#161616] sm:text-[16px]">
          {showTitle(ev, locale)}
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
  initialDesktop = true,
  events,
  loading,
  dbConfigured,
  selectedEvent,
  selectedCity,
  selectedType,
  selectedPrice = 'all',
  selectedDate,
  fromDate,
  toDate,
  searchQuery,
  rosterTab = 'all',
  onSelectRosterTab,
  inViewEvents,
  catalogEvents,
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
  onPreviewEvent,
  mapFocused = false,
  onMapFocusChange,
  locale,
  t,
}: ShowRailProps) {
  const isDesktop = useIsDesktop(initialDesktop);
  const { vh, safeTop } = useViewport();
  const [now] = useState(() => new Date());
  const { saved, isSaved } = useSavedShows();
  const savedEvents = useMemo(() => {
    const bySlug = new Map<string, EventListItem>();
    for (const ev of [...events, ...(catalogEvents ?? [])]) {
      if (!bySlug.has(ev.slug) && saved.includes(ev.slug)) bySlug.set(ev.slug, ev);
    }
    return [...bySlug.values()].sort((a, b) => a.startTime.localeCompare(b.startTime));
  }, [events, catalogEvents, saved]);
  const listEvents =
    rosterTab === 'saved' ? savedEvents : rosterTab === 'in_view' ? (inViewEvents ?? events) : events;
  const tabCounts: Record<RosterTab, number> = {
    all: events.length,
    in_view: (inViewEvents ?? events).length,
    saved: savedEvents.length,
  };
  const [batchState, setBatchState] = useState({ count: INITIAL_BATCH, total: listEvents.length });
  const [relatedState, setRelatedState] = useState<{ slug: string; items: EventListItem[] }>({
    slug: '',
    items: [],
  });
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const sentinelRef = useRef<HTMLDivElement | null>(null);
  const shellRef = useRef<HTMLElement | null>(null);
  const innerRef = useRef<HTMLDivElement | null>(null);
  const hasSelection = selectedEvent !== null;

  // ── Phone and tablet sheet: peek, half or full height ──
  const mode = hasSelection ? 'detail' : 'list';
  const [sheet, setSheet] = useState<{ mode: string; snap: Snap }>({ mode, snap: hasSelection ? 'half' : 'peek' });
  // Map focus (the folded list) is the parent's, so the map's own button can toggle it
  const snap: Snap =
    !isDesktop && mode === 'list' && mapFocused
      ? 'mini'
      : sheet.mode === mode
        ? sheet.snap
        : hasSelection
          ? 'half'
          : 'peek';
  const setSnap = useCallback(
    (next: Snap) => {
      if (mode === 'list') onMapFocusChange?.(next === 'mini');
      if (next !== 'mini') setSheet({ mode, snap: next });
    },
    [mode, onMapFocusChange],
  );
  const [dragExpanded, setDragExpanded] = useState(false);
  const [measuredPeek, setMeasuredPeek] = useState<{ list?: number; detail?: number; mini?: number }>({});
  const mini = !isDesktop && snap === 'mini' && !dragExpanded;
  const collapsed = !isDesktop && (snap === 'peek' || snap === 'mini') && !dragExpanded;
  const measureKey = mini ? 'mini' : mode;

  const fullPx = Math.max(320, vh - (SHEET_TOP_GAP + safeTop));
  const halfPx = Math.min(fullPx, Math.round(vh * 0.58));
  const peekPx = measuredPeek[mode] ?? (hasSelection ? 190 : 206);
  const miniPx = measuredPeek.mini ?? 72;
  const sheetPx = snap === 'mini' ? miniPx : snap === 'peek' ? peekPx : snap === 'half' ? halfPx : fullPx;

  // Measure the collapsed sheet's natural height (chips, safe area and all)
  useEffect(() => {
    const inner = innerRef.current;
    if (!inner || !collapsed) return;
    const ro = new ResizeObserver(() => {
      const h = Math.ceil(inner.getBoundingClientRect().height) + 1; // + top border
      setMeasuredPeek((prev) => (prev[measureKey] === h ? prev : { ...prev, [measureKey]: h }));
    });
    ro.observe(inner);
    return () => ro.disconnect();
  }, [collapsed, measureKey]);

  // The map frame ends just above the sheet's resting height (half when open)
  useEffect(() => {
    const host = shellRef.current?.closest('main');
    if (!host || isDesktop) return;
    host.style.setProperty('--rail-h', `${snap === 'mini' ? miniPx : snap === 'peek' ? peekPx : halfPx}px`);
  }, [isDesktop, snap, miniPx, peekPx, halfPx]);

  const visibleCount = batchState.total === listEvents.length ? batchState.count : INITIAL_BATCH;
  const displayed = useMemo(() => listEvents.slice(0, visibleCount), [listEvents, visibleCount]);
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
          const current = prev.total === listEvents.length ? prev.count : INITIAL_BATCH;
          if (current >= listEvents.length) return prev;
          return { count: Math.min(listEvents.length, current + BATCH_STEP), total: listEvents.length };
        });
      },
      { root, rootMargin: '320px', threshold: 0 },
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [listEvents.length, selectedEvent, isDesktop, loading, collapsed]);

  // A new selection starts the detail view at its top
  useEffect(() => {
    if (selectedEvent) scrollRef.current?.scrollTo({ top: 0 });
  }, [selectedEvent]);

  // Tapped card's poster grows into the detail poster
  const selectFromCard = useCallback<CardSelect>(
    (ev, poster) => startPosterTransition(poster, () => onSelectEvent(ev)),
    [onSelectEvent],
  );

  // Swipe between shows in the detail view
  const [slide, setSlide] = useState<{ slug: string; dir: 1 | -1 } | null>(null);
  const selectedIndex = selectedEvent ? events.findIndex((ev) => ev.id === selectedEvent.id) : -1;
  const goSibling = useCallback(
    (dir: 1 | -1) => {
      if (selectedIndex < 0) return;
      const next = events[selectedIndex + dir];
      if (!next) {
        haptic(4);
        return;
      }
      setSlide({ slug: next.slug, dir });
      haptic(10);
      onSelectEvent(next);
    },
    [events, selectedIndex, onSelectEvent],
  );

  // Map follows the peek strip: the card at the strip's left edge
  const previewTimer = useRef<number | undefined>(undefined);
  const onStripScroll = (e: React.UIEvent<HTMLDivElement>) => {
    if (!onPreviewEvent) return;
    const el = e.currentTarget;
    window.clearTimeout(previewTimer.current);
    previewTimer.current = window.setTimeout(() => {
      if (el.scrollLeft < 20) {
        onPreviewEvent(null);
        return;
      }
      const first = el.firstElementChild?.firstElementChild as HTMLElement | null;
      const step = (first?.offsetWidth ?? 248) + 16;
      onPreviewEvent(displayed[Math.round(el.scrollLeft / step)]?.id ?? null);
    }, 160);
  };
  useEffect(() => {
    if (!collapsed || hasSelection) onPreviewEvent?.(null);
  }, [collapsed, hasSelection, onPreviewEvent]);
  useEffect(() => () => window.clearTimeout(previewTimer.current), []);

  // Values the touch handlers read without re-binding
  const live = useRef({ snap, miniPx, peekPx, halfPx, fullPx, hasSelection, collapsed, setSnap, setSheet, setDragExpanded, goSibling, onCloseDetail, lastDrag: 0 });
  useEffect(() => {
    Object.assign(live.current, { snap, miniPx, peekPx, halfPx, fullPx, hasSelection, collapsed, setSnap, goSibling, onCloseDetail });
  });

  // Drag the sheet by its handle, or by its content when that is scrolled to the
  // top; swipe sideways in the detail view for the next or previous show
  useEffect(() => {
    const shell = shellRef.current;
    if (!shell || isDesktop) return;
    type Gesture = {
      x0: number;
      y0: number;
      sy: number;
      startH: number;
      dx: number;
      mode: 'pending' | 'sheet' | 'swipe' | 'native';
      handle: boolean;
      hscroll: boolean;
      scroller: HTMLElement | null;
      samples: Array<{ y: number; t: number }>;
      expanded: boolean;
    };
    let g: Gesture | null = null;

    const onStart = (e: TouchEvent) => {
      if (e.touches.length !== 1) {
        g = null;
        return;
      }
      const p = e.touches[0];
      const target = e.target as Element;
      g = {
        x0: p.clientX,
        y0: p.clientY,
        sy: p.clientY,
        startH: shell.getBoundingClientRect().height,
        dx: 0,
        mode: 'pending',
        handle: !!target.closest('[data-sheet-handle]'),
        hscroll: !!target.closest('[data-sheet-hscroll]'),
        scroller: target.closest<HTMLElement>('[data-sheet-scroll]'),
        samples: [{ y: p.clientY, t: e.timeStamp }],
        expanded: false,
      };
    };

    const onMove = (e: TouchEvent) => {
      if (!g || e.touches.length !== 1) return;
      const l = live.current;
      const p = e.touches[0];
      const dx = p.clientX - g.x0;
      const dy = p.clientY - g.y0;
      g.dx = dx;
      if (g.mode === 'pending') {
        const own =
          !g.hscroll && (g.handle || !g.scroller || l.snap !== 'full' || (g.scroller.scrollTop <= 0 && dy > 0));
        if (own && e.cancelable) e.preventDefault();
        if (Math.max(Math.abs(dx), Math.abs(dy)) < 8) return;
        if (Math.abs(dx) > Math.abs(dy) * 1.4) {
          g.mode = l.hasSelection && !g.hscroll && !g.handle ? 'swipe' : 'native';
        } else if (g.handle || g.hscroll || !g.scroller) {
          g.mode = 'sheet';
        } else {
          g.mode = (dy > 0 ? g.scroller.scrollTop <= 0 : l.snap !== 'full') ? 'sheet' : 'native';
        }
        if (g.mode === 'sheet') {
          g.sy = p.clientY;
          shell.dataset.dragging = 'true';
        }
      }
      if (g.mode === 'sheet') {
        if (e.cancelable) e.preventDefault();
        // The list folds down to its title bar; a show's detail drags away entirely
        const min = l.hasSelection ? l.peekPx * 0.55 : l.miniPx * 0.9;
        let h = g.startH - (p.clientY - g.sy);
        if (h > l.fullPx) h = l.fullPx + (h - l.fullPx) * 0.2;
        if (h < min) h = min - (min - h) * 0.2;
        shell.style.height = `${h}px`;
        g.samples.push({ y: p.clientY, t: e.timeStamp });
        if (g.samples.length > 5) g.samples.shift();
        if (!g.expanded && l.collapsed && h > (l.snap === 'mini' ? l.miniPx : l.peekPx) + 36) {
          g.expanded = true;
          l.setDragExpanded(true);
        }
      } else if (g.mode === 'swipe') {
        if (e.cancelable) e.preventDefault();
        const body = shell.querySelector<HTMLElement>('[data-sheet-swipe]');
        if (body) body.style.transform = `translateX(${dx * 0.35}px)`;
      }
    };

    const onEnd = () => {
      const cur = g;
      g = null;
      if (!cur) return;
      const l = live.current;
      if (cur.mode === 'sheet') {
        l.lastDrag = Date.now();
        delete shell.dataset.dragging;
        const h = shell.getBoundingClientRect().height;
        const s = cur.samples;
        const v = s.length > 1 ? (s[s.length - 1].y - s[0].y) / Math.max(1, s[s.length - 1].t - s[0].t) : 0;
        const order: Snap[] = l.hasSelection ? ['peek', 'half', 'full'] : ['mini', 'peek', 'half', 'full'];
        const hs = l.hasSelection ? [l.peekPx, l.halfPx, l.fullPx] : [l.miniPx, l.peekPx, l.halfPx, l.fullPx];
        if (l.hasSelection && (h < l.peekPx * 0.8 || (v > 0.8 && l.snap === 'peek' && h < l.peekPx))) {
          l.setDragExpanded(false);
          haptic(8);
          // Dragged down and away: the list comes back collapsed too
          l.setSheet({ mode: 'list', snap: 'peek' });
          l.onCloseDetail();
          return;
        }
        let idx: number;
        if (v < -0.4) {
          idx = hs.findIndex((x) => x > h + 4);
          if (idx < 0) idx = hs.length - 1;
        } else if (v > 0.4) {
          idx = 0;
          hs.forEach((x, i) => {
            if (x < h - 4) idx = i;
          });
        } else {
          idx = hs.reduce((best, x, i) => (Math.abs(x - h) < Math.abs(hs[best] - h) ? i : best), 0);
        }
        shell.style.height = `${hs[idx]}px`;
        if (order[idx] !== l.snap) haptic(6);
        l.setDragExpanded(false);
        l.setSnap(order[idx]);
      } else if (cur.mode === 'swipe') {
        const body = shell.querySelector<HTMLElement>('[data-sheet-swipe]');
        if (body) body.style.transform = '';
        if (Math.abs(cur.dx) > 70) l.goSibling(cur.dx < 0 ? 1 : -1);
      }
    };

    shell.addEventListener('touchstart', onStart, { passive: true });
    shell.addEventListener('touchmove', onMove, { passive: false });
    shell.addEventListener('touchend', onEnd);
    shell.addEventListener('touchcancel', onEnd);
    return () => {
      shell.removeEventListener('touchstart', onStart);
      shell.removeEventListener('touchmove', onMove);
      shell.removeEventListener('touchend', onEnd);
      shell.removeEventListener('touchcancel', onEnd);
      delete shell.dataset.dragging;
    };
  }, [isDesktop]);

  const cycleSnap = () => {
    if (Date.now() - live.current.lastDrag < 400) return;
    setSnap(snap === 'mini' ? 'peek' : snap === 'peek' ? 'half' : snap === 'half' ? 'full' : 'peek');
  };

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
  if (selectedPrice !== 'all' && onClearPrice) {
    const priceLabels: Record<Exclude<PricePreset, 'all'>, string> = {
      free: t.filters.freePrice,
      '150': t.filters.under150,
      '300': t.filters.under300,
    };
    activeChips.push({ key: 'price', label: priceLabels[selectedPrice], onClear: onClearPrice });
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

  const shellClass =
    'rr-sheet pointer-events-auto fixed inset-x-0 bottom-0 z-20 flex flex-col overflow-hidden border-t border-[#161616] bg-[var(--rr-paper)] text-[#161616] lg:top-[65px] lg:right-auto lg:h-auto lg:w-[400px] lg:border-t-0';
  const shellStyle = isDesktop ? undefined : { height: `${sheetPx}px` };
  const innerClass = collapsed ? 'flex shrink-0 flex-col' : 'flex h-full min-h-0 flex-col';

  const grabber = (
    <button
      type="button"
      data-sheet-handle=""
      onClick={cycleSnap}
      aria-label={t.pages.dragHandle}
      aria-expanded={snap === 'half' || snap === 'full'}
      className="flex h-6 w-full shrink-0 cursor-grab touch-none items-end justify-center lg:hidden"
    >
      <span aria-hidden="true" className="h-1 w-9 bg-[#161616]/30" />
    </button>
  );

  // ── Detail view: the selected show, printed on the same paper ──
  if (selectedEvent) {
    const ev = selectedEvent;
    const isXhs = ev.sourcePlatform === 'xiaohongshu';
    const slideClass = slide?.slug === ev.slug ? (slide.dir === 1 ? 'rr-slide-next' : 'rr-slide-prev') : '';
    const prev = selectedIndex > 0 ? events[selectedIndex - 1] : null;
    const next = selectedIndex >= 0 ? (events[selectedIndex + 1] ?? null) : null;
    const amapHref = `https://uri.amap.com/marker?position=${ev.lng},${ev.lat}&name=${encodeURIComponent(ev.venueName)}`;
    return (
      <section ref={shellRef} aria-label={showTitle(ev, locale)} className={shellClass} style={shellStyle}>
        <div ref={innerRef} className={innerClass}>
          {grabber}
          <div data-sheet-handle="" className="flex shrink-0 items-center justify-between gap-2 px-3 pt-1 pb-2 sm:px-5 lg:pt-3">
            <button
              type="button"
              onClick={onCloseDetail}
              className="rr-btn rr-press group cursor-pointer border border-[#161616] px-2.5 py-1 text-[14px] font-medium"
            >
              <RollText>← {t.list.allShowsBack}</RollText>
            </button>
            <div className="flex min-w-0 items-center gap-1.5 text-[12px] font-medium">
              <span className={`shrink-0 border px-1.5 py-0.5 ${TYPE_PILL[ev.eventType]}`}>
                {t.filters[ev.eventType]}
              </span>
              <span className="truncate text-[#161616]/55">{formatPlatformLabel(ev.sourcePlatform, locale)}</span>
              <span className="ml-1 hidden items-center lg:inline-flex">
                <button
                  type="button"
                  disabled={!prev}
                  onClick={() => goSibling(-1)}
                  aria-label={t.pages.prevShow}
                  className="inline-flex h-7 w-7 cursor-pointer items-center justify-center border border-[#161616]/25 hover:border-[#161616] disabled:cursor-default disabled:opacity-30"
                >
                  <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  disabled={!next}
                  onClick={() => goSibling(1)}
                  aria-label={t.pages.nextShow}
                  className="-ml-px inline-flex h-7 w-7 cursor-pointer items-center justify-center border border-[#161616]/25 hover:border-[#161616] disabled:cursor-default disabled:opacity-30"
                >
                  <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </span>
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

          {collapsed ? (
            <button
              type="button"
              onClick={() => setSnap('half')}
              className="flex w-full shrink-0 cursor-pointer items-baseline gap-3 px-3 pb-3 text-left sm:px-5"
            >
              <span className="shrink-0 text-[13px] font-medium text-[#E51919] tabular-nums">
                {formatCstShortDate(ev.startTime, locale)}
              </span>
              <span className="min-w-0 truncate text-[18px] leading-tight font-medium tracking-[-0.02em]">{showTitle(ev, locale)}</span>
            </button>
          ) : (
            <div
              ref={scrollRef}
              data-sheet-scroll=""
              className="min-h-0 flex-1 touch-pan-y overflow-y-auto overscroll-contain px-3 pb-6 sm:px-5"
            >
              <div key={ev.slug} data-sheet-swipe="" className={slideClass}>
                <div className="grid grid-cols-[minmax(0,38%)_minmax(0,1fr)] gap-4 pt-2 lg:grid-cols-1">
                  <div className="relative p-1">
                    <RegistrationDots />
                    <ExpandablePoster posterUrl={ev.posterUrl} title={showTitle(ev, locale)} locale={locale}>
                      <PosterFrame
                        posterUrl={ev.posterUrl}
                        title={showTitle(ev, locale)}
                        serial={buildTicketSerial(ev)}
                        imageWidth={720}
                        priority
                        transitionName="lumio-poster"
                        hotLabel={hotLabelFor(ev.hotArtist, t.extra.hotLabel)}
                        hotSize="md"
                      />
                    </ExpandablePoster>
                    <PosterTransitionTarget id={ev.slug} />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[14px] font-medium text-[#E51919] tabular-nums">
                      {formatCstDateTime(ev.startTime, locale)}
                    </p>
                    <h2 className="mt-1 text-[26px] leading-[0.95] font-medium tracking-[-0.03em] break-words sm:text-[32px]">
                      {showTitle(ev, locale)}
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

                <ShowActions
                  show={ev}
                  locale={locale}
                  compact
                  className="mt-4"
                />

                <dl className="mt-4 grid grid-cols-2 border-t border-[#161616]">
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
                      {orderedArtists(ev).map((artist) => (
                        <button
                          key={artist}
                          type="button"
                          onClick={() => onSelectArtist(artist)}
                          className="rr-btn rr-press group inline-flex min-h-7 max-w-full cursor-pointer items-center gap-1.5 border border-[#161616] px-2 py-1 text-left text-[13px] font-medium break-words"
                        >
                          {artist === ev.hotArtist && <HotTag label={hotLabelFor(artist, t.extra.hotLabel)!} size="xs" />}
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
                              {showTitle(item, locale)}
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

                {(prev || next) && (
                  <div className="mt-5 grid grid-cols-2 gap-2 border-t border-[#161616] pt-3 text-[13px] font-medium lg:hidden">
                    {prev ? (
                      <button type="button" onClick={() => goSibling(-1)} className="rr-press flex min-w-0 cursor-pointer flex-col items-start text-left">
                        <span className="text-[#161616]/55">← {t.pages.prevShow}</span>
                        <span className="w-full truncate">{showTitle(prev, locale)}</span>
                      </button>
                    ) : (
                      <span />
                    )}
                    {next && (
                      <button type="button" onClick={() => goSibling(1)} className="rr-press flex min-w-0 cursor-pointer flex-col items-end text-right">
                        <span className="text-[#161616]/55">{t.pages.nextShow} →</span>
                        <span className="w-full truncate">{showTitle(next, locale)}</span>
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}

          <div className="grid shrink-0 grid-cols-[1fr_auto] gap-2 border-t border-[#161616] px-3 pt-3 pb-[max(12px,env(safe-area-inset-bottom))] sm:px-5">
            {ev.ticketUrl ? (
              <TicketButton href={ev.ticketUrl} label={isXhs ? t.list.viewPost : t.drawer.getTickets} />
            ) : (
              <span className="inline-flex h-11 items-center justify-center border border-[#161616]/25 px-3 text-[13px] text-[#161616]/55">
                {t.drawer.noTicketLink}
              </span>
            )}
            <a
              href={amapHref}
              target="_blank"
              rel="noopener noreferrer"
              className="rr-btn rr-press group inline-flex h-11 items-center justify-center gap-1.5 border border-[#161616] px-3 text-[14px] font-medium"
            >
              <Navigation className="h-3.5 w-3.5" aria-hidden="true" />
              <RollText>{t.drawer.openInAmap}</RollText>
            </a>
          </div>
        </div>
      </section>
    );
  }

  // ── List view ──
  const emptyState = !dbConfigured
    ? { title: t.list.emptyDbTitle, body: t.list.emptyDbBody }
    : listEvents.length === 0
      ? rosterTab === 'saved'
        ? { title: t.list.emptySavedTitle, body: t.list.emptySavedBody }
        : { title: t.list.emptyTitle, body: t.list.emptyBody }
      : null;
  const vertical = !collapsed;

  // Map focus: the list folded down to its title bar, a tap away from coming back
  if (mini) {
    return (
      <section ref={shellRef} aria-label={t.list.kicker} className={shellClass} style={shellStyle}>
        <div ref={innerRef} className={innerClass}>
          {grabber}
          <button
            type="button"
            data-sheet-handle=""
            onClick={() => setSnap('peek')}
            aria-label={t.map.showList}
            className="flex w-full shrink-0 cursor-pointer items-end justify-between gap-3 px-3 pt-1 pb-[max(12px,env(safe-area-inset-bottom))] text-left sm:px-5"
          >
            <span className="text-[22px] leading-[0.92] font-medium tracking-[-0.03em]">
              ① {rosterTab === 'saved' ? t.pages.savedShows : t.list.kicker}
            </span>
            <span className="text-[22px] leading-[0.92] font-medium tracking-[-0.03em] text-[#E51919] tabular-nums">
              {loading && rosterTab !== 'saved' ? '··' : listEvents.length}
            </span>
          </button>
        </div>
      </section>
    );
  }

  return (
    <section ref={shellRef} aria-label={t.list.kicker} className={shellClass} style={shellStyle}>
      <div ref={innerRef} className={innerClass}>
        {grabber}
        <div data-sheet-handle="" className="shrink-0 px-3 pt-1 sm:px-5 lg:pt-5">
          <div className="flex items-end justify-between gap-3">
            <h2 className="text-[26px] leading-[0.92] font-medium tracking-[-0.03em] lg:text-[clamp(36px,3vw,44px)]">
              ① {rosterTab === 'saved' ? t.pages.savedShows : t.list.kicker}
            </h2>
            <span className="mb-0.5 text-[26px] leading-[0.92] font-medium tracking-[-0.03em] text-[#E51919] tabular-nums lg:text-[clamp(36px,3vw,44px)]">
              {loading && rosterTab !== 'saved' ? '··' : listEvents.length}
            </span>
          </div>
          {onSelectRosterTab && (
            <div className="mt-2.5 flex items-center justify-between gap-2">
              <div role="tablist" aria-label={t.list.kicker} className="flex items-center gap-3 text-[14px] font-medium">
                {(
                  [
                    ['all', t.list.tabAll],
                    ['in_view', t.list.tabInView],
                    ['saved', t.list.tabSaved],
                  ] as const
                ).map(([tab, label]) => {
                  const active = rosterTab === tab;
                  return (
                    <button
                      key={tab}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => onSelectRosterTab(tab)}
                      className={`rr-press inline-flex cursor-pointer items-baseline gap-1 border-b py-0.5 transition-colors ${
                        active ? 'border-[#161616] text-[#161616]' : 'border-transparent text-[#161616]/50 hover:text-[#161616]'
                      }`}
                    >
                      {tab === 'saved' && (
                        <Heart className={`h-3 w-3 self-center ${active ? 'fill-[#E51919] text-[#E51919]' : ''}`} aria-hidden="true" />
                      )}
                      {label}
                      <span className="text-[12px] text-[#161616]/45 tabular-nums">{tabCounts[tab]}</span>
                    </button>
                  );
                })}
              </div>
              {onLocateMe && (
                <button
                  type="button"
                  onClick={onLocateMe}
                  disabled={locating}
                  className="rr-press inline-flex h-7 shrink-0 cursor-pointer items-center gap-1 border border-[#161616] px-2 text-[13px] font-medium transition-colors hover:border-[#E51919] hover:text-[#E51919] disabled:cursor-wait"
                >
                  <LocateFixed className={`h-3.5 w-3.5 ${locating ? 'animate-spin text-[#E51919]' : ''}`} aria-hidden="true" />
                  {t.list.locateMe}
                </button>
              )}
            </div>
          )}
          {tourRouteActive && (
            <p className="mt-2 flex items-center gap-1.5 text-[13px] font-medium text-[#E51919]">
              <span aria-hidden="true" className="h-0 w-5 border-t-2 border-dashed border-[#E51919]" />
              {t.drawer.tourRouteActive}
            </p>
          )}
          {activeChips.length > 0 && (
            <div
              data-sheet-hscroll=""
              className="mt-3 flex touch-pan-x gap-1.5 overflow-x-auto [scrollbar-width:none] lg:flex-wrap [&::-webkit-scrollbar]:hidden"
            >
              {activeChips.map((chip) => (
                <button
                  key={chip.key}
                  type="button"
                  onClick={chip.onClear}
                  aria-label={`${chip.label} ×`}
                  className="rr-press inline-flex shrink-0 cursor-pointer items-center gap-1 border border-[#161616] px-2 py-0.5 text-[13px] font-medium whitespace-nowrap transition-colors hover:border-[#E51919] hover:text-[#E51919]"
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
          onScroll={collapsed ? onStripScroll : undefined}
          {...(vertical ? { 'data-sheet-scroll': '' } : { 'data-sheet-hscroll': '' })}
          className={
            isDesktop
              ? 'min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-6'
              : vertical
                ? 'min-h-0 flex-1 touch-pan-y overflow-y-auto overscroll-contain px-3 pb-[max(16px,env(safe-area-inset-bottom))] sm:px-5'
                : 'shrink-0 touch-pan-x snap-x snap-mandatory scroll-px-3 overflow-x-auto overflow-y-hidden overscroll-x-contain px-3 pt-3 pb-[max(12px,env(safe-area-inset-bottom))] [scrollbar-width:none] sm:scroll-px-5 sm:px-5 [&::-webkit-scrollbar]:hidden'
          }
        >
          {loading ? (
            <div className={isDesktop ? 'grid grid-cols-2 gap-x-4 gap-y-6 pt-4' : vertical ? 'flex flex-col gap-4 pt-3' : 'flex gap-4'}>
              {Array.from({ length: 4 }).map((_, i) =>
                isDesktop ? (
                  <div key={i} className="space-y-2">
                    <div className="aspect-[4/5] animate-pulse bg-[#161616]/10" />
                    <div className="h-3 w-2/3 animate-pulse bg-[#161616]/10" />
                  </div>
                ) : (
                  <div key={i} className={`flex shrink-0 gap-3 ${vertical ? 'w-full' : 'w-[248px] sm:w-[300px]'}`}>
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
          ) : isDesktop || vertical ? (
            <>
              {groups.map((group) => (
                <div key={group.key}>
                  <h3 className="sticky top-0 z-30 flex items-baseline justify-between border-b border-[#161616]/20 bg-[var(--rr-paper)] pt-4 pb-1.5 text-[14px] font-medium">
                    <span>{groupLabels[group.key]}</span>
                    <span className="text-[#161616]/45 tabular-nums">{group.items.length}</span>
                  </h3>
                  {isDesktop ? (
                    <div className="grid grid-cols-2 gap-x-4 gap-y-6 pt-3 pb-2">
                      {group.items.map((ev) => (
                        <ShowCard key={ev.id} ev={ev} locale={locale} t={t} onSelect={selectFromCard} onHover={onHoverEvent} />
                      ))}
                    </div>
                  ) : (
                    <div className="flex flex-col gap-4 pt-3 pb-2 sm:grid sm:grid-cols-2 sm:gap-x-5">
                      {group.items.map((ev) => (
                        <CompactShowCard
                          key={ev.id}
                          ev={ev}
                          locale={locale}
                          t={t}
                          onSelect={selectFromCard}
                          saved={isSaved(ev.slug)}
                          wide
                        />
                      ))}
                    </div>
                  )}
                </div>
              ))}
              <div ref={sentinelRef} className="h-4 w-full" aria-hidden="true" />
            </>
          ) : (
            <div className="flex gap-4">
              {displayed.map((ev) => (
                <CompactShowCard key={ev.id} ev={ev} locale={locale} t={t} onSelect={selectFromCard} saved={isSaved(ev.slug)} />
              ))}
              <div ref={sentinelRef} className="w-4 shrink-0" aria-hidden="true" />
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
