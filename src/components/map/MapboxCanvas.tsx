'use client';

import 'mapbox-gl/dist/mapbox-gl.css';
import { AlertTriangle } from 'lucide-react';
import type { MutableRefObject } from 'react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { resolveChinaCity } from '@/lib/cities';
import type { EventListItem } from '@/lib/events/types';
import { gcj02ToWgs84 } from '@/lib/geo/coord-transform';
import type { Locale, Messages } from '@/lib/i18n';
import { DEFAULT_POSTER_URL, getDisplayPosterUrl } from '@/lib/posters/proxy';
import { EVENT_TYPE_TOKENS } from './formatters';

export type MapboxStyleKey = 'paper' | 'dark' | 'streets' | 'satellite';

export interface MapViewportBounds {
  minLng: number;
  minLat: number;
  maxLng: number;
  maxLat: number;
  centerLng: number;
  centerLat: number;
}

/** WGS-84 browser geolocation point triggered by the LOCATE ME action. */
export interface LocateTarget {
  lng: number;
  lat: number;
  ts: number;
}

const MAPBOX_STYLE_URLS: Record<MapboxStyleKey, string> = {
  paper: 'mapbox://styles/mapbox/light-v11',
  dark: 'mapbox://styles/mapbox/dark-v11',
  streets: 'mapbox://styles/mapbox/streets-v12',
  satellite: 'mapbox://styles/mapbox/satellite-streets-v12',
};

const LOADING_ICON_ID = 'lumio-pin-loading';
const DEFAULT_ICON_ID = 'lumio-pin-default';

interface MapboxCanvasProps {
  events: EventListItem[];
  selectedCity: string;
  selectedEventSlug: string | null;
  hoveredEventId: string | null;
  mapStyle: MapboxStyleKey;
  onSelectEvent: (event: EventListItem) => void;
  onBoundsChange?: (bounds: MapViewportBounds) => void;
  locateTarget?: LocateTarget | null;
  tourRouteEvents?: EventListItem[];
  locale: Locale;
  t: Messages;
}

interface VenuePinGroup {
  key: string;
  gcjLng: number;
  gcjLat: number;
  wgsLng: number;
  wgsLat: number;
  venueName: string;
  cityZh: string;
  cityEn: string;
  primaryType: EventListItem['eventType'];
  events: EventListItem[];
}

interface VenueGeoJsonFeature {
  type: 'Feature';
  geometry: {
    type: 'Point';
    coordinates: [number, number];
  };
  properties: {
    key: string;
    count: number;
    primaryType: EventListItem['eventType'];
    iconId: string;
  };
}

interface SpriteRuntime {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  map: any;
  registeredIcons: Set<string>;
  loadingIcons: Set<string>;
  failedIcons: Set<string>;
  defaultBitmap: ImageBitmap | null;
  flushTimer: ReturnType<typeof setTimeout> | null;
}

function groupEventsByVenue(events: EventListItem[]): VenuePinGroup[] {
  const map = new Map<string, VenuePinGroup>();
  for (const ev of events) {
    const key = `${ev.lng.toFixed(5)},${ev.lat.toFixed(5)}`;
    const existing = map.get(key);
    if (existing) {
      existing.events.push(ev);
    } else {
      const wgs = gcj02ToWgs84(ev.lng, ev.lat);
      map.set(key, {
        key,
        gcjLng: ev.lng,
        gcjLat: ev.lat,
        wgsLng: wgs.lng,
        wgsLat: wgs.lat,
        venueName: ev.venueName,
        cityZh: ev.cityZh,
        cityEn: ev.cityEn,
        primaryType: ev.eventType,
        events: [ev],
      });
    }
  }
  return Array.from(map.values());
}

function toGeoJson(
  groups: VenuePinGroup[],
  registeredIcons: Set<string>,
  failedIcons: Set<string>,
): {
  type: 'FeatureCollection';
  features: VenueGeoJsonFeature[];
} {
  return {
    type: 'FeatureCollection',
    features: groups.map((g) => {
      const candidateId = `pin-${g.key}`;
      const hasPosterUrl = Boolean(g.events[0]?.posterUrl);
      let iconId = LOADING_ICON_ID;
      if (registeredIcons.has(candidateId)) {
        iconId = candidateId;
      } else if (!hasPosterUrl || failedIcons.has(candidateId)) {
        iconId = DEFAULT_ICON_ID;
      }

      return {
        type: 'Feature',
        geometry: {
          type: 'Point',
          coordinates: [g.wgsLng, g.wgsLat],
        },
        properties: {
          key: g.key,
          count: g.events.length,
          primaryType: g.primaryType,
          iconId,
        },
      };
    }),
  };
}

/**
 * Top-level Mapbox zoom interpolate expression so poster sprites scale smoothly
 * as the user zooms closer and cap cleanly above zoom 14.5.
 */
function buildIconSizeExpression(activeKey: string) {
  return [
    'interpolate',
    ['linear'],
    ['zoom'],
    4.5,
    ['case', ['==', ['get', 'key'], activeKey], 0.56, 0.48],
    7.5,
    ['case', ['==', ['get', 'key'], activeKey], 0.76, 0.66],
    10.0,
    ['case', ['==', ['get', 'key'], activeKey], 1.0, 0.88],
    12.5,
    ['case', ['==', ['get', 'key'], activeKey], 1.26, 1.12],
    14.5,
    ['case', ['==', ['get', 'key'], activeKey], 1.46, 1.32],
  ];
}

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** Minimal compact dark frame shown momentarily while real poster artwork streams in. */
function createLoadingPinImageData(): ImageData {
  const w = 176;
  const h = 216;
  const pad = 10;
  const cardW = w - pad * 2;
  const cardH = h - pad * 2;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  drawRoundedRectPath(ctx, pad, pad, cardW, cardH, 3);
  ctx.fillStyle = '#161616';
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = 'rgba(239, 239, 239, 0.55)';
  ctx.stroke();

  ctx.fillStyle = '#2A2A2A';
  ctx.fillRect(w / 2 - 14, h / 2 - 14, 28, 28);
  ctx.fillStyle = '#E51919';
  ctx.fillRect(w / 2 - 4, h / 2 - 4, 8, 8);

  return ctx.getImageData(0, 0, w, h);
}

/** High-resolution 176x216 (2x HiDPI = 88x108 logical) Rebellion-framed poster sprite. */
function renderBitmapToPinImageData(bitmap: ImageBitmap, count: number): ImageData {
  const w = 176;
  const h = 216;
  const pad = 10;
  const cardW = w - pad * 2;
  const cardH = h - pad * 2;

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.save();
  drawRoundedRectPath(ctx, pad, pad, cardW, cardH, 3);
  ctx.clip();

  const scale = Math.max(cardW / bitmap.width, cardH / bitmap.height);
  const drawW = bitmap.width * scale;
  const drawH = bitmap.height * scale;
  const dx = pad + (cardW - drawW) / 2;
  const dy = pad + (cardH - drawH) / 2;
  ctx.drawImage(bitmap, dx, dy, drawW, drawH);
  ctx.restore();

  // Razor-sharp Rebellion ink border + subtle light inner hairline
  drawRoundedRectPath(ctx, pad, pad, cardW, cardH, 3);
  ctx.lineWidth = 5;
  ctx.strokeStyle = '#161616';
  ctx.stroke();

  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(239, 239, 239, 0.78)';
  ctx.strokeRect(pad + 3, pad + 3, cardW - 6, cardH - 6);

  // Crimson square count badge when a venue hosts multiple upcoming shows
  if (count > 1) {
    const bx = w - 44;
    const by = 4;
    const bw = 38;
    ctx.fillStyle = '#E51919';
    ctx.fillRect(bx, by, bw, bw);
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#161616';
    ctx.strokeRect(bx, by, bw, bw);

    ctx.fillStyle = '#EFEFEF';
    ctx.font = 'bold 22px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(count > 99 ? '99' : count), bx + bw / 2, by + bw / 2 + 1);
  }

  return ctx.getImageData(0, 0, w, h);
}

/** Shares w=360 WebP cache with grid PosterFrame for fast, zero-duplicate transfers. */
async function fetchPosterBitmap(posterUrl: string | null): Promise<ImageBitmap | null> {
  const src = getDisplayPosterUrl(posterUrl, 360);
  if (!src) return null;
  try {
    const res = await fetch(src, { signal: AbortSignal.timeout(5_000) });
    if (!res.ok) return null;
    const blob = await res.blob();
    return await createImageBitmap(blob);
  } catch {
    return null;
  }
}

function scheduleGeoJsonFlush(
  runtime: SpriteRuntime,
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  targetMap: any,
  pinGroupsRef: MutableRefObject<VenuePinGroup[]>,
) {
  if (runtime.flushTimer) return;
  runtime.flushTimer = setTimeout(() => {
    runtime.flushTimer = null;
    if (runtime.map !== targetMap) return;
    const src = targetMap.getSource('rapmap-venues');
    if (src) {
      src.setData(
        toGeoJson(pinGroupsRef.current, runtime.registeredIcons, runtime.failedIcons),
      );
    }
  }, 40);
}

function ensureVenueLayers(
  runtime: SpriteRuntime,
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  map: any,
  pinGroupsRef: MutableRefObject<VenuePinGroup[]>,
  activeKeyRef: MutableRefObject<string>,
) {
  if (!map) return;

  if (!map.hasImage(LOADING_ICON_ID)) {
    map.addImage(LOADING_ICON_ID, createLoadingPinImageData(), { pixelRatio: 2 });
  }

  if (!map.hasImage(DEFAULT_ICON_ID)) {
    const defaultData = runtime.defaultBitmap
      ? renderBitmapToPinImageData(runtime.defaultBitmap, 1)
      : createLoadingPinImageData();
    map.addImage(DEFAULT_ICON_ID, defaultData, { pixelRatio: 2 });
  }

  const geojson = toGeoJson(
    pinGroupsRef.current,
    runtime.registeredIcons,
    runtime.failedIcons,
  );
  const existingSource = map.getSource('rapmap-venues');
  if (existingSource) {
    existingSource.setData(geojson);
  } else {
    map.addSource('rapmap-venues', {
      type: 'geojson',
      data: geojson,
      cluster: true,
      clusterMaxZoom: 9,
      clusterRadius: 48,
    });
  }

  if (!map.getLayer('rapmap-clusters')) {
    map.addLayer({
      id: 'rapmap-clusters',
      type: 'circle',
      source: 'rapmap-venues',
      filter: ['has', 'point_count'],
      paint: {
        'circle-color': '#161616',
        'circle-stroke-color': '#E51919',
        'circle-stroke-width': 2,
        'circle-radius': ['step', ['get', 'point_count'], 16, 10, 20, 30, 24],
      },
    });
  }

  if (!map.getLayer('rapmap-cluster-count')) {
    map.addLayer({
      id: 'rapmap-cluster-count',
      type: 'symbol',
      source: 'rapmap-venues',
      filter: ['has', 'point_count'],
      layout: {
        'text-field': ['get', 'point_count_abbreviated'],
        'text-size': 12,
        'text-font': ['DIN Pro Bold', 'Arial Unicode MS Bold'],
      },
      paint: {
        'text-color': '#EFEFEF',
      },
    });
  }

  if (!map.getLayer('rapmap-unclustered-posters')) {
    map.addLayer({
      id: 'rapmap-unclustered-posters',
      type: 'symbol',
      source: 'rapmap-venues',
      filter: ['!', ['has', 'point_count']],
      layout: {
        'icon-image': ['get', 'iconId'],
        'icon-allow-overlap': true,
        'icon-ignore-placement': true,
        'icon-size': buildIconSizeExpression(activeKeyRef.current),
      },
    });
  }
}

function buildTourRouteGeoJson(tourEvents: EventListItem[]) {
  if (tourEvents.length < 2) {
    return { type: 'FeatureCollection', features: [] };
  }
  const coords = tourEvents.map((ev) => {
    const wgs = gcj02ToWgs84(ev.lng, ev.lat);
    return [wgs.lng, wgs.lat] as [number, number];
  });
  return {
    type: 'FeatureCollection',
    features: [
      {
        type: 'Feature',
        geometry: { type: 'LineString', coordinates: coords },
        properties: { kind: 'line' },
      },
      ...tourEvents.map((ev, index) => ({
        type: 'Feature',
        geometry: { type: 'Point', coordinates: coords[index] },
        properties: {
          kind: 'stop',
          stopNumber: String(index + 1),
          slug: ev.slug,
        },
      })),
    ],
  };
}

function ensureTourRouteLayers(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  map: any,
  tourRouteEvents: EventListItem[],
) {
  if (!map) return;
  const data = buildTourRouteGeoJson(tourRouteEvents);
  const existing = map.getSource('rapmap-tour-route');
  if (existing) {
    existing.setData(data);
  } else {
    map.addSource('rapmap-tour-route', {
      type: 'geojson',
      data,
    });
  }

  const beforeClusters = map.getLayer('rapmap-clusters') ? 'rapmap-clusters' : undefined;
  if (!map.getLayer('rapmap-tour-line')) {
    map.addLayer(
      {
        id: 'rapmap-tour-line',
        type: 'line',
        source: 'rapmap-tour-route',
        filter: ['==', ['geometry-type'], 'LineString'],
        paint: {
          'line-color': '#E51919',
          'line-width': 2.25,
          'line-dasharray': [2, 2],
          'line-opacity': 0.85,
        },
      },
      beforeClusters,
    );
  }

  if (!map.getLayer('rapmap-tour-stop-bg')) {
    map.addLayer({
      id: 'rapmap-tour-stop-bg',
      type: 'circle',
      source: 'rapmap-tour-route',
      filter: ['==', ['geometry-type'], 'Point'],
      paint: {
        'circle-color': '#E51919',
        'circle-radius': 9,
        'circle-stroke-color': '#EFEFEF',
        'circle-stroke-width': 1.5,
        'circle-translate': [14, -18],
      },
    });
  }

  if (!map.getLayer('rapmap-tour-stop-label')) {
    map.addLayer({
      id: 'rapmap-tour-stop-label',
      type: 'symbol',
      source: 'rapmap-tour-route',
      filter: ['==', ['geometry-type'], 'Point'],
      layout: {
        'text-field': ['get', 'stopNumber'],
        'text-size': 10,
        'text-font': ['DIN Pro Bold', 'Arial Unicode MS Bold'],
        'text-allow-overlap': true,
        'text-ignore-placement': true,
      },
      paint: {
        'text-color': '#EFEFEF',
        'text-translate': [14, -18],
      },
    });
  }
}

function runSpriteQueue(
  runtime: SpriteRuntime,
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  targetMap: any,
  groups: VenuePinGroup[],
  concurrency: number,
  pinGroupsRef: MutableRefObject<VenuePinGroup[]>,
) {
  const queue = groups.filter((group) => {
    const iconId = `pin-${group.key}`;
    if (
      runtime.registeredIcons.has(iconId) ||
      runtime.loadingIcons.has(iconId) ||
      runtime.failedIcons.has(iconId)
    ) {
      return false;
    }
    runtime.loadingIcons.add(iconId);
    return true;
  });

  if (queue.length === 0) return;

  let cursor = 0;
  async function worker() {
    while (cursor < queue.length && runtime.map === targetMap) {
      const group = queue[cursor++];
      if (!group) break;
      const iconId = `pin-${group.key}`;
      let remoteBitmap: ImageBitmap | null = null;

      try {
        const posterUrl = group.events[0]?.posterUrl ?? null;
        remoteBitmap = posterUrl ? await fetchPosterBitmap(posterUrl) : null;
        const chosenBitmap = remoteBitmap ?? runtime.defaultBitmap;

        if (chosenBitmap && runtime.map === targetMap) {
          void EVENT_TYPE_TOKENS[group.primaryType];
          const imgData = renderBitmapToPinImageData(chosenBitmap, group.events.length);
          if (!targetMap.hasImage(iconId)) {
            targetMap.addImage(iconId, imgData, { pixelRatio: 2 });
          }
          if (!remoteBitmap && posterUrl) {
            runtime.failedIcons.add(iconId);
          } else {
            runtime.registeredIcons.add(iconId);
          }
          scheduleGeoJsonFlush(runtime, targetMap, pinGroupsRef);
        } else {
          runtime.failedIcons.add(iconId);
        }
      } catch {
        runtime.failedIcons.add(iconId);
      } finally {
        remoteBitmap?.close();
        runtime.loadingIcons.delete(iconId);
      }
    }
  }

  const workerCount = Math.min(concurrency, queue.length);
  for (let i = 0; i < workerCount; i++) {
    void worker();
  }
}

function loadVisiblePosterSprites(
  runtime: SpriteRuntime,
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  map: any,
  pinGroupsRef: MutableRefObject<VenuePinGroup[]>,
  pinGroupByKeyRef: MutableRefObject<Map<string, VenuePinGroup>>,
) {
  if (!map || !map.getLayer('rapmap-unclustered-posters')) return;

  const features = map.queryRenderedFeatures({
    layers: ['rapmap-unclustered-posters'],
  }) as Array<{ properties?: { key?: string } }>;

  const candidates: VenuePinGroup[] = [];
  const seen = new Set<string>();
  for (const f of features) {
    const k = f.properties?.key;
    if (!k || seen.has(k)) continue;
    seen.add(k);
    const group = pinGroupByKeyRef.current.get(k);
    if (group?.events[0]) {
      candidates.push(group);
    }
  }

  runSpriteQueue(runtime, map, candidates, 16, pinGroupsRef);
}

function prewarmTopVenueSprites(
  runtime: SpriteRuntime,
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  map: any,
  pinGroupsRef: MutableRefObject<VenuePinGroup[]>,
) {
  if (!map || runtime.map !== map) return;
  const topGroups = pinGroupsRef.current.slice(0, 40);
  runSpriteQueue(runtime, map, topGroups, 6, pinGroupsRef);
}

export function MapboxCanvas({
  events,
  selectedCity,
  selectedEventSlug,
  hoveredEventId,
  mapStyle,
  onSelectEvent,
  onBoundsChange,
  locateTarget = null,
  tourRouteEvents = [],
  t,
}: MapboxCanvasProps) {
  const token = process.env.NEXT_PUBLIC_MAPBOX_ACCESS_TOKEN?.trim() ?? '';

  const containerRef = useRef<HTMLDivElement | null>(null);
  const activeStyleRef = useRef<MapboxStyleKey>(mapStyle);
  const spriteRuntimeRef = useRef<SpriteRuntime>({
    map: null,
    registeredIcons: new Set<string>(),
    loadingIcons: new Set<string>(),
    failedIcons: new Set<string>(),
    defaultBitmap: null,
    flushTimer: null,
  });

  const [mapReady, setMapReady] = useState(false);
  const [mapError, setMapError] = useState<string | null>(null);

  const pinGroups = useMemo(() => groupEventsByVenue(events), [events]);
  const pinGroupByKey = useMemo(
    () => new Map(pinGroups.map((g) => [g.key, g])),
    [pinGroups],
  );

  const activeKey = useMemo(() => {
    if (hoveredEventId) {
      const h = events.find((e) => e.id === hoveredEventId);
      if (h) return `${h.lng.toFixed(5)},${h.lat.toFixed(5)}`;
    }
    if (selectedEventSlug) {
      const s = events.find((e) => e.slug === selectedEventSlug);
      if (s) return `${s.lng.toFixed(5)},${s.lat.toFixed(5)}`;
    }
    return '';
  }, [events, hoveredEventId, selectedEventSlug]);

  const pinGroupsRef = useRef(pinGroups);
  const pinGroupByKeyRef = useRef(pinGroupByKey);
  const activeKeyRef = useRef(activeKey);
  const onSelectEventRef = useRef(onSelectEvent);
  const onBoundsChangeRef = useRef(onBoundsChange);
  const tourRouteRef = useRef(tourRouteEvents);

  useEffect(() => {
    pinGroupsRef.current = pinGroups;
    pinGroupByKeyRef.current = pinGroupByKey;
  }, [pinGroups, pinGroupByKey]);

  useEffect(() => {
    activeKeyRef.current = activeKey;
  }, [activeKey]);

  useEffect(() => {
    onSelectEventRef.current = onSelectEvent;
  }, [onSelectEvent]);

  useEffect(() => {
    onBoundsChangeRef.current = onBoundsChange;
  }, [onBoundsChange]);

  useEffect(() => {
    tourRouteRef.current = tourRouteEvents;
  }, [tourRouteEvents]);

  // Initialize Mapbox GL JS in Mercator projection (100% WebGL pins, zero DOM drift)
  useEffect(() => {
    if (!token || !containerRef.current) return;
    let cancelled = false;
    const runtime = spriteRuntimeRef.current;

    async function initMapbox() {
      try {
        try {
          const res = await fetch(DEFAULT_POSTER_URL);
          if (res.ok && !cancelled) {
            const blob = await res.blob();
            runtime.defaultBitmap = await createImageBitmap(blob);
          }
        } catch {
          // Ignore optional default bitmap preload failure
        }

        const mapboxModule = await import('mapbox-gl');
        const mapboxgl = mapboxModule.default;
        if (cancelled || !containerRef.current) return;

        mapboxgl.accessToken = token;

        const map = new mapboxgl.Map({
          container: containerRef.current,
          style: MAPBOX_STYLE_URLS[activeStyleRef.current],
          projection: 'mercator',
          center: [106.5, 34.0],
          zoom: 4.1,
          pitch: 0,
          attributionControl: true,
        });

        map.addControl(new mapboxgl.NavigationControl({ showCompass: false }), 'bottom-right');

        const emitBounds = () => {
          const cb = onBoundsChangeRef.current;
          if (!cb || cancelled) return;
          const b = map.getBounds();
          const c = map.getCenter();
          if (!b || !c) return;
          cb({
            minLng: b.getWest(),
            minLat: b.getSouth(),
            maxLng: b.getEast(),
            maxLat: b.getNorth(),
            centerLng: c.lng,
            centerLat: c.lat,
          });
        };

        map.on('load', () => {
          if (cancelled) return;
          runtime.registeredIcons.clear();
          ensureVenueLayers(runtime, map, pinGroupsRef, activeKeyRef);
          ensureTourRouteLayers(map, tourRouteRef.current);
          setMapReady(true);
          setMapError(null);
          emitBounds();
          loadVisiblePosterSprites(runtime, map, pinGroupsRef, pinGroupByKeyRef);
          prewarmTopVenueSprites(runtime, map, pinGroupsRef);
        });

        map.on('style.load', () => {
          if (cancelled) return;
          runtime.registeredIcons.clear();
          ensureVenueLayers(runtime, map, pinGroupsRef, activeKeyRef);
          ensureTourRouteLayers(map, tourRouteRef.current);
          loadVisiblePosterSprites(runtime, map, pinGroupsRef, pinGroupByKeyRef);
          prewarmTopVenueSprites(runtime, map, pinGroupsRef);
        });

        map.on('zoomend', () => {
          if (!cancelled) loadVisiblePosterSprites(runtime, map, pinGroupsRef, pinGroupByKeyRef);
        });

        map.on('moveend', () => {
          if (!cancelled) {
            emitBounds();
            loadVisiblePosterSprites(runtime, map, pinGroupsRef, pinGroupByKeyRef);
          }
        });

        map.on('idle', () => {
          if (!cancelled) loadVisiblePosterSprites(runtime, map, pinGroupsRef, pinGroupByKeyRef);
        });

        map.on('click', 'rapmap-clusters', (e) => {
          const features = (
            e.features && e.features.length > 0
              ? e.features
              : map.queryRenderedFeatures(e.point, { layers: ['rapmap-clusters'] })
          ) as unknown as Array<{
            properties?: { cluster_id?: number };
            geometry?: { coordinates?: [number, number] };
          }>;
          const clusterId = features[0]?.properties?.cluster_id;
          const coords = features[0]?.geometry?.coordinates;
          if (clusterId === undefined || !coords) return;

          const zoomToTarget = (zoom: number) => {
            if (prefersReducedMotion()) {
              map.jumpTo({ center: coords, zoom });
            } else {
              map.easeTo({ center: coords, zoom, duration: 450 });
            }
          };

          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          const src = map.getSource('rapmap-venues') as any;
          if (src?.getClusterExpansionZoom) {
            src.getClusterExpansionZoom(clusterId, (err: unknown, zoom: number) => {
              zoomToTarget(
                !err && typeof zoom === 'number' ? zoom : Math.min((map.getZoom() ?? 4) + 2.5, 13),
              );
            });
          } else {
            zoomToTarget(Math.min((map.getZoom() ?? 4) + 2.5, 13));
          }
        });

        map.on('click', 'rapmap-unclustered-posters', (e) => {
          const features = (
            e.features && e.features.length > 0
              ? e.features
              : map.queryRenderedFeatures(e.point, { layers: ['rapmap-unclustered-posters'] })
          ) as unknown as Array<{ properties?: { key?: string } }>;
          const key = features[0]?.properties?.key;
          if (!key) return;
          const group = pinGroupByKeyRef.current.get(key);
          if (group?.events[0]) {
            onSelectEventRef.current(group.events[0]);
          }
        });

        for (const layerId of ['rapmap-clusters', 'rapmap-unclustered-posters']) {
          map.on('mouseenter', layerId, () => {
            map.getCanvas().style.cursor = 'pointer';
          });
          map.on('mouseleave', layerId, () => {
            map.getCanvas().style.cursor = '';
          });
        }

        map.on('error', (ev) => {
          const msg = (ev as { error?: { message?: string } })?.error?.message;
          if (msg && msg.toLowerCase().includes('access token')) {
            setMapError(msg);
          }
        });

        runtime.map = map;
      } catch (err) {
        if (!cancelled) {
          setMapError(err instanceof Error ? err.message : 'Failed to initialize Mapbox');
        }
      }
    }

    initMapbox();

    return () => {
      cancelled = true;
      runtime.registeredIcons.clear();
      runtime.loadingIcons.clear();
      if (runtime.flushTimer) {
        clearTimeout(runtime.flushTimer);
        runtime.flushTimer = null;
      }
      if (runtime.defaultBitmap) {
        runtime.defaultBitmap.close();
        runtime.defaultBitmap = null;
      }
      if (runtime.map) {
        runtime.map.remove();
        runtime.map = null;
      }
      setMapReady(false);
    };
  }, [token]);

  // Switch Mapbox basemap style dynamically
  useEffect(() => {
    const runtime = spriteRuntimeRef.current;
    const map = runtime.map;
    if (!mapReady || !map) return;
    if (activeStyleRef.current === mapStyle) return;
    activeStyleRef.current = mapStyle;
    runtime.registeredIcons.clear();
    map.setStyle(MAPBOX_STYLE_URLS[mapStyle]);
  }, [mapReady, mapStyle]);

  // Update GeoJSON data when filtered events change
  useEffect(() => {
    const runtime = spriteRuntimeRef.current;
    const map = runtime.map;
    if (!mapReady || !map) return;
    ensureVenueLayers(runtime, map, pinGroupsRef, activeKeyRef);
    ensureTourRouteLayers(map, tourRouteEvents);
    loadVisiblePosterSprites(runtime, map, pinGroupsRef, pinGroupByKeyRef);
    prewarmTopVenueSprites(runtime, map, pinGroupsRef);
  }, [mapReady, pinGroups, tourRouteEvents]);

  // Center camera on user GPS coordinates when LOCATE ME fires
  useEffect(() => {
    const map = spriteRuntimeRef.current.map;
    if (!mapReady || !map || !locateTarget) return;
    if (prefersReducedMotion()) {
      map.jumpTo({ center: [locateTarget.lng, locateTarget.lat], zoom: 11.2 });
    } else {
      map.flyTo({
        center: [locateTarget.lng, locateTarget.lat],
        zoom: 11.2,
        duration: 650,
        essential: true,
      });
    }
  }, [mapReady, locateTarget]);

  // Update active poster scale without altering Mapbox top-level zoom interpolation
  useEffect(() => {
    const map = spriteRuntimeRef.current.map;
    if (!mapReady || !map) return;
    if (map.getLayer('rapmap-unclustered-posters')) {
      map.setLayoutProperty(
        'rapmap-unclustered-posters',
        'icon-size',
        buildIconSizeExpression(activeKey),
      );
    }
  }, [mapReady, activeKey]);

  // Smooth camera transition when selected event or city changes
  useEffect(() => {
    const map = spriteRuntimeRef.current.map;
    if (!mapReady || !map) return;

    const reduce = prefersReducedMotion();

    if (selectedEventSlug) {
      const target = events.find((e) => e.slug === selectedEventSlug);
      if (target) {
        const wgs = gcj02ToWgs84(target.lng, target.lat);
        if (reduce) {
          map.jumpTo({ center: [wgs.lng, wgs.lat], zoom: 12.6 });
        } else {
          map.flyTo({ center: [wgs.lng, wgs.lat], zoom: 12.6, duration: 650, essential: true });
        }
        return;
      }
    }

    if (selectedCity && selectedCity !== 'all') {
      const city = resolveChinaCity(selectedCity);
      if (city) {
        const wgs = gcj02ToWgs84(city.lng, city.lat);
        if (reduce) {
          map.jumpTo({ center: [wgs.lng, wgs.lat], zoom: 10.2 });
        } else {
          map.flyTo({ center: [wgs.lng, wgs.lat], zoom: 10.2, duration: 650, essential: true });
        }
        return;
      }
    }

    if (tourRouteEvents.length >= 2) {
      const pts = tourRouteEvents.map((ev) => gcj02ToWgs84(ev.lng, ev.lat));
      const lngs = pts.map((p) => p.lng);
      const lats = pts.map((p) => p.lat);
      const sw: [number, number] = [Math.min(...lngs), Math.min(...lats)];
      const ne: [number, number] = [Math.max(...lngs), Math.max(...lats)];
      map.fitBounds([sw, ne], {
        padding: { top: 100, bottom: 80, left: 360, right: 60 },
        maxZoom: 10.5,
        duration: reduce ? 0 : 650,
      });
      return;
    }

    if (reduce) {
      map.jumpTo({ center: [106.5, 34.0], zoom: 4.1 });
    } else {
      map.flyTo({ center: [106.5, 34.0], zoom: 4.1, duration: 650, essential: true });
    }
  }, [mapReady, selectedCity, selectedEventSlug, events, tourRouteEvents]);

  if (!token || mapError) {
    return (
      <div className="flex h-full w-full items-center justify-center bg-[var(--surface-bg)] p-6">
        <div className="max-w-md border border-[var(--surface-border)] bg-[var(--surface-panel)] p-5 font-mono text-xs text-[var(--surface-ink)]">
          <div className="flex items-center gap-2 font-bold uppercase">
            <AlertTriangle className="h-4 w-4 text-[#E51919]" aria-hidden="true" />
            <span>{mapError ? 'MAPBOX ERROR' : t.map.missingTokenTitle}</span>
          </div>
          <p className="mt-1.5 leading-relaxed text-[var(--surface-secondary)]">
            {mapError ?? t.map.missingTokenBody}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="relative h-full w-full bg-[var(--surface-bg)]">
      <div ref={containerRef} className="h-full w-full" />
      {!mapReady && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-[var(--surface-bg)]/85">
          <div className="border border-[var(--surface-border)] bg-[var(--surface-panel)] px-4 py-2 font-mono text-xs text-[var(--surface-ink)] uppercase">
            {t.map.loading}
          </div>
        </div>
      )}
    </div>
  );
}
