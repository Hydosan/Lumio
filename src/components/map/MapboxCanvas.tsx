'use client';

import 'mapbox-gl/dist/mapbox-gl.css';
import { AlertTriangle } from 'lucide-react';
import type { MutableRefObject } from 'react';
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { resolveChinaCity } from '@/lib/cities';
import type { EventListItem } from '@/lib/events/types';
import { gcj02ToWgs84 } from '@/lib/geo/coord-transform';
import type { Locale, Messages } from '@/lib/i18n';
import { DEFAULT_POSTER_URL, getDisplayPosterUrl } from '@/lib/posters/proxy';
import { EVENT_TYPE_TOKENS } from './formatters';

export type MapboxStyleKey = 'paper' | 'dark' | 'streets' | 'satellite';

const MAPBOX_STYLE_URLS: Record<MapboxStyleKey, string> = {
  paper: 'mapbox://styles/mapbox/light-v11',
  dark: 'mapbox://styles/mapbox/dark-v11',
  streets: 'mapbox://styles/mapbox/streets-v12',
  satellite: 'mapbox://styles/mapbox/satellite-streets-v12',
};

const LOADING_ICON_ID = 'lumio-pin-loading';
const SELECTED_ICON_ID = 'lumio-selected-mark';
const DEFAULT_ICON_ID = 'lumio-pin-default';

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

interface MapboxCanvasProps {
  /** Public token from the server; when absent it's fetched from /api/public-config. */
  token?: string;
  events: EventListItem[];
  selectedCity: string;
  selectedEventSlug: string | null;
  hoveredEventId: string | null;
  /** Phones: the show centred in the peek strip; the map glides to it. */
  previewEventId?: string | null;
  mapStyle: MapboxStyleKey;
  onSelectEvent: (event: EventListItem) => void;
  /** Called after each move with the visible area, for the "in view" list. */
  onBoundsChange?: (bounds: MapViewportBounds) => void;
  /** Browser location to fly to (locate me). */
  locateTarget?: LocateTarget | null;
  /** Changes (a timestamp) each time the user asks to see every show on the map again. */
  fitAllRequest?: number;
  /** An artist's tour stops in date order, drawn as a numbered route. */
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
    /** 1 when a show here starts within the next 36 hours. */
    soon: number;
    /** 1 when a show here has a top or featured artist (HOT). */
    hot: number;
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

const SOON_MS = 36 * 60 * 60 * 1000;

function toGeoJson(
  groups: VenuePinGroup[],
  registeredIcons: Set<string>,
  failedIcons: Set<string>,
): {
  type: 'FeatureCollection';
  features: VenueGeoJsonFeature[];
} {
  const now = Date.now();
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
          soon: g.events.some((e) => Date.parse(e.startTime) - now < SOON_MS) ? 1 : 0,
          hot: g.events.some((e) => e.hotArtist) ? 1 : 0,
        },
      };
    }),
  };
}

/**
 * Top-level Mapbox zoom interpolate expression so poster sprites scale smoothly
 * as the user zooms closer and cap cleanly above zoom 14.5.
 */
function buildIconSizeExpression(activeKey: string, scale = 1) {
  const stop = (active: number, rest: number) => ['case', ['==', ['get', 'key'], activeKey], active * scale, rest * scale];
  return [
    'interpolate',
    ['linear'],
    ['zoom'],
    4.5,
    stop(0.56, 0.48),
    7.5,
    stop(0.76, 0.66),
    10.0,
    stop(1.0, 0.88),
    12.5,
    stop(1.26, 1.12),
    14.5,
    stop(1.46, 1.32),
  ];
}

/** Phones get smaller posters on the map so streets and labels stay readable. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function posterScale(map: any): number {
  return (map?.getContainer?.().clientWidth ?? 1024) < 640 ? 0.66 : 1;
}

/** Cluster disc radius, growing with how many venues it holds. */
const CLUSTER_RADIUS = ['interpolate', ['linear'], ['get', 'point_count'], 2, 15, 10, 20, 40, 27];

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

/** Crimson registration target (circle, cross hairs, ink centre) for the selected venue. */
function createCrosshairImageData(): ImageData {
  const size = 112;
  const c = size / 2;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.strokeStyle = '#E51919';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(c, c, 30, 0, Math.PI * 2);
  ctx.stroke();
  ctx.lineWidth = 3;
  ctx.beginPath();
  for (const [x1, y1, x2, y2] of [
    [c, 4, c, c - 14],
    [c, c + 14, c, size - 4],
    [4, c, c - 14, c],
    [c + 14, c, size - 4, c],
  ]) {
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
  }
  ctx.stroke();
  ctx.fillStyle = '#161616';
  ctx.fillRect(c - 5, c - 5, 10, 10);
  return ctx.getImageData(0, 0, size, size);
}

const PAPER = '#e4e4e4';
const INK = '#161616';

/**
 * Recolours the basemap to the site's paper and ink, puts labels in Chinese
 * for the Chinese site, thins out labels on small screens and adds 3D
 * buildings from zoom 14. Runs after every style load.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function styleBasemap(map: any, styleKey: MapboxStyleKey, locale: Locale) {
  const style = map.getStyle?.();
  if (!style?.layers) return;
  const small = window.matchMedia('(max-width: 1023px)').matches;
  const paper = styleKey === 'paper';
  let firstSymbolId: string | undefined;

  for (const layer of style.layers as Array<{ id: string; type: string; layout?: Record<string, unknown> }>) {
    const id = layer.id;
    if (id.startsWith('rapmap-')) continue; // our own layers keep their colours
    try {
      if (layer.type === 'symbol') {
        firstSymbolId ??= id;
        const field = layer.layout?.['text-field'];
        if (locale === 'zh' && field) {
          const zh = JSON.stringify(field).replaceAll('"name_en"', '"name_zh-Hans"');
          if (zh !== JSON.stringify(field)) map.setLayoutProperty(id, 'text-field', JSON.parse(zh));
        }
        // Phones: drop the busiest label sets so cities and posters stay legible
        if (small && /^(poi-label|transit-label|airport-label|natural-point-label|natural-line-label|road-label|waterway-label|state-label)/.test(id)) {
          map.setLayoutProperty(id, 'visibility', 'none');
        }
        if (paper && field) {
          const major = /settlement-major|country-label|settlement-subdivision/.test(id);
          map.setPaintProperty(id, 'text-color', major ? INK : 'rgba(22,22,22,0.62)');
          map.setPaintProperty(id, 'text-halo-color', PAPER);
          map.setPaintProperty(id, 'text-halo-width', 1.4);
        }
        continue;
      }
      if (!paper) continue;
      if (layer.type === 'background') map.setPaintProperty(id, 'background-color', PAPER);
      else if (layer.type === 'fill' && /water/.test(id)) map.setPaintProperty(id, 'fill-color', '#c8c8c8');
      else if (layer.type === 'fill' && /building/.test(id)) map.setPaintProperty(id, 'fill-color', '#d3d3d3');
      else if (layer.type === 'fill' && /land|park|national/.test(id)) map.setPaintProperty(id, 'fill-color', '#dcdcdc');
      else if (layer.type === 'line' && /water/.test(id)) map.setPaintProperty(id, 'line-color', '#c8c8c8');
      else if (layer.type === 'line' && /admin-0-boundary-bg/.test(id)) map.setPaintProperty(id, 'line-color', 'rgba(22,22,22,0.06)');
      else if (layer.type === 'line' && /admin-0/.test(id)) map.setPaintProperty(id, 'line-color', INK);
      else if (layer.type === 'line' && /admin-1/.test(id)) map.setPaintProperty(id, 'line-color', 'rgba(22,22,22,0.35)');
      else if (layer.type === 'line' && /road|bridge|tunnel/.test(id)) map.setPaintProperty(id, 'line-color', '#f4f4f4');
    } catch {
      // A layer without that property: leave it as the style made it
    }
  }

  if (!map.getLayer('rapmap-3d-buildings') && map.getSource('composite')) {
    const ramp = (prop: string) => ['interpolate', ['linear'], ['zoom'], 14, 0, 15, ['get', prop]];
    map.addLayer(
      {
        id: 'rapmap-3d-buildings',
        source: 'composite',
        'source-layer': 'building',
        filter: ['==', 'extrude', 'true'],
        type: 'fill-extrusion',
        minzoom: 14,
        paint: {
          'fill-extrusion-color': styleKey === 'dark' ? '#2a2a2a' : styleKey === 'paper' ? '#d0d0d0' : '#cfcac2',
          'fill-extrusion-height': ramp('height'),
          'fill-extrusion-base': ramp('min_height'),
          'fill-extrusion-opacity': 0.9,
          'fill-extrusion-vertical-gradient': true,
        },
      },
      firstSymbolId,
    );
  }
}

/** High-resolution 176x216 (2x HiDPI = 88x108 logical) Rebellion-framed poster sprite. */
const HOT_BADGE_ICON_ID = 'lumio-hot-badge';
const HOT_POSTER_LAYERS = ['rapmap-unclustered-posters', 'rapmap-hot-badges'] as const;

/**
 * The HOT stamp for map posters: drawn on a transparent canvas the size of a
 * poster pin, in its top-left corner, so a layer with the same size, anchor
 * and offset as the posters lands it exactly on each poster's corner.
 */
function createHotBadgeImageData(): ImageData {
  const canvas = document.createElement('canvas');
  canvas.width = 176;
  canvas.height = 216;
  const ctx = canvas.getContext('2d')!;
  const x = 4;
  const y = 4;
  const w = 84;
  const h = 36;
  ctx.fillStyle = '#E51919';
  ctx.fillRect(x, y, w, h);
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#161616';
  ctx.strokeRect(x, y, w, h);
  ctx.fillStyle = '#EFEFEF';
  ctx.font = '700 24px "DIN Pro", "Inter Tight", "Helvetica Neue", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('HOT', x + w / 2, y + h / 2 + 1);
  return ctx.getImageData(0, 0, canvas.width, canvas.height);
}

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

/**
 * Pins draw the poster into a 156×196 px canvas, so a 180 px wide source is
 * already sharper than the pin can show; 360 px cost ~3× the bytes for
 * the 100+ pins loaded on first view.
 */
async function fetchPosterBitmap(posterUrl: string | null): Promise<ImageBitmap | null> {
  const src = getDisplayPosterUrl(posterUrl, 180);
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
      // How many venues in the cluster have a show in the next 36 hours
      clusterProperties: { soon: ['+', ['get', 'soon']] },
    });
  }

  if (!map.getSource('rapmap-selected')) {
    map.addSource('rapmap-selected', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
  }

  const isCluster = ['has', 'point_count'];
  const isVenue = ['!', ['has', 'point_count']];
  const hasSoon = ['>', ['get', 'soon'], 0];

  // Tonight's venues: a soft crimson glow under the dot that flickers now and
  // then like a neon sign (driven by the flicker timer in MapboxCanvas)
  if (!map.getLayer('rapmap-venue-live')) {
    map.addLayer({
      id: 'rapmap-venue-live',
      type: 'circle',
      source: 'rapmap-venues',
      filter: ['all', isVenue, hasSoon],
      paint: {
        'circle-color': '#E51919',
        'circle-blur': 0.9,
        'circle-radius': ['interpolate', ['linear'], ['zoom'], 4, 9, 12, 16],
        'circle-opacity': 0.45,
        'circle-opacity-transition': { duration: 60 },
      },
    });
  }

  if (!map.getLayer('rapmap-venue-dot')) {
    map.addLayer({
      id: 'rapmap-venue-dot',
      type: 'circle',
      source: 'rapmap-venues',
      filter: isVenue,
      paint: {
        'circle-color': ['case', hasSoon, '#E51919', '#161616'],
        'circle-radius': ['interpolate', ['linear'], ['zoom'], 4, 3.5, 12, 5.5],
        'circle-stroke-width': 1.5,
        'circle-stroke-color': '#EFEFEF',
      },
    });
  }

  // Registration-mark crosshair on the selected show's venue
  if (!map.hasImage(SELECTED_ICON_ID)) {
    map.addImage(SELECTED_ICON_ID, createCrosshairImageData(), { pixelRatio: 2 });
  }
  if (!map.getLayer('rapmap-selected-mark')) {
    map.addLayer({
      id: 'rapmap-selected-mark',
      type: 'symbol',
      source: 'rapmap-selected',
      layout: {
        'icon-image': SELECTED_ICON_ID,
        'icon-allow-overlap': true,
        'icon-ignore-placement': true,
      },
      paint: {
        'icon-opacity': 1,
        'icon-opacity-transition': { duration: 300 },
      },
    });
  }

  // Misprinted offset under each cluster, like a riso print slightly out of
  // register: crimson where a show is imminent, grey otherwise
  if (!map.getLayer('rapmap-cluster-offset')) {
    map.addLayer({
      id: 'rapmap-cluster-offset',
      type: 'circle',
      source: 'rapmap-venues',
      filter: isCluster,
      paint: {
        'circle-color': ['case', hasSoon, '#E51919', 'rgba(22,22,22,0.22)'],
        'circle-radius': CLUSTER_RADIUS,
        'circle-translate': [3, 3],
        'circle-translate-anchor': 'viewport',
      },
    });
  }

  if (!map.getLayer('rapmap-clusters')) {
    map.addLayer({
      id: 'rapmap-clusters',
      type: 'circle',
      source: 'rapmap-venues',
      filter: isCluster,
      paint: {
        'circle-color': '#161616',
        'circle-stroke-color': '#EFEFEF',
        'circle-stroke-width': 1.5,
        'circle-radius': CLUSTER_RADIUS,
        'circle-radius-transition': { duration: 300 },
      },
    });
  }

  if (!map.getLayer('rapmap-cluster-count')) {
    map.addLayer({
      id: 'rapmap-cluster-count',
      type: 'symbol',
      source: 'rapmap-venues',
      filter: isCluster,
      layout: {
        'text-field': ['get', 'point_count_abbreviated'],
        'text-size': ['step', ['get', 'point_count'], 12, 10, 14, 30, 16],
        'text-font': ['DIN Pro Bold', 'Arial Unicode MS Bold'],
        'text-allow-overlap': true,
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
      filter: isVenue,
      layout: {
        'icon-image': ['get', 'iconId'],
        'icon-allow-overlap': true,
        'icon-ignore-placement': true,
        'icon-size': buildIconSizeExpression(activeKeyRef.current, posterScale(map)),
        // Posters stand just above their ground dot, like a flyer on a post
        'icon-anchor': 'bottom',
        'icon-offset': [0, -10],
      },
      paint: {
        'icon-opacity': 1,
        'icon-opacity-transition': { duration: 450 },
        'icon-translate': [0, 0],
        'icon-translate-transition': { duration: 450 },
      },
    });
  }

  // HOT stamps ride on top of their posters: same size, anchor and offset
  if (!map.hasImage(HOT_BADGE_ICON_ID)) {
    map.addImage(HOT_BADGE_ICON_ID, createHotBadgeImageData(), { pixelRatio: 2 });
  }
  if (!map.getLayer('rapmap-hot-badges')) {
    map.addLayer({
      id: 'rapmap-hot-badges',
      type: 'symbol',
      source: 'rapmap-venues',
      filter: ['all', isVenue, ['==', ['get', 'hot'], 1]],
      layout: {
        'icon-image': HOT_BADGE_ICON_ID,
        'icon-allow-overlap': true,
        'icon-ignore-placement': true,
        'icon-size': buildIconSizeExpression(activeKeyRef.current, posterScale(map)),
        'icon-anchor': 'bottom',
        'icon-offset': [0, -10],
      },
      paint: {
        'icon-opacity': 1,
        'icon-opacity-transition': { duration: 450 },
        'icon-translate': [0, 0],
        'icon-translate-transition': { duration: 450 },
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

/**
 * Mapbox bills web usage per map initialisation ("map load"). Tell our own
 * server so the admin panel can show usage against the monthly free tier.
 * Fire-and-forget: a failed beacon must never affect the map.
 */
function reportMapLoad(): void {
  try {
    const url = '/api/telemetry/map-load';
    if (typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function') {
      if (navigator.sendBeacon(url)) return;
    }
    void fetch(url, { method: 'POST', keepalive: true }).catch(() => {});
  } catch {
    // ignore
  }
}

// The Mapbox library is ~1.9 MB: start downloading it as soon as this module
// runs in the browser (before React has even hydrated the page), not when the
// map mounts.
let mapboxModulePromise: Promise<typeof import('mapbox-gl')> | null = null;
function loadMapbox() {
  mapboxModulePromise ??= import('mapbox-gl');
  return mapboxModulePromise;
}
if (typeof window !== 'undefined') void loadMapbox();

const BUILD_TIME_MAPBOX_TOKEN = process.env.NEXT_PUBLIC_MAPBOX_ACCESS_TOKEN?.trim() ?? '';

/**
 * Mapbox token: the build-time value when present, otherwise fetched once at
 * runtime from /api/public-config (so it can live in the host's env settings).
 *
 * Always starts unresolved and settles after mount: on the server
 * process.env can hold the runtime secret while the client bundle has no
 * build-time value, and reading it during render would make the server HTML
 * and the first client render disagree (a hydration mismatch).
 */
function useMapboxToken(serverToken: string | undefined): { token: string; resolved: boolean } {
  const hydrated = useSyncExternalStore(subscribeNoop, () => true, () => false);
  const [runtime, setRuntime] = useState<string | null>(null);
  useEffect(() => {
    if (BUILD_TIME_MAPBOX_TOKEN || serverToken !== undefined) return;
    let cancelled = false;
    fetch('/api/public-config')
      .then((res) => (res.ok ? res.json() : { mapboxToken: '' }))
      .then((data: { mapboxToken?: string }) => {
        if (!cancelled) setRuntime(data.mapboxToken?.trim() ?? '');
      })
      .catch(() => {
        if (!cancelled) setRuntime('');
      });
    return () => {
      cancelled = true;
    };
  }, [serverToken]);
  // A token handed down by the server is the same in the server HTML and
  // the first client render, so it can be used straight away
  if (serverToken !== undefined) return { token: serverToken || BUILD_TIME_MAPBOX_TOKEN, resolved: true };
  if (!hydrated) return { token: '', resolved: false };
  if (BUILD_TIME_MAPBOX_TOKEN) return { token: BUILD_TIME_MAPBOX_TOKEN, resolved: true };
  return { token: runtime ?? '', resolved: runtime !== null };
}

function subscribeNoop(): () => void {
  return () => {};
}

const EMPTY_EVENTS: EventListItem[] = [];

/**
 * Overview camera: frames wherever the shows are, not a fixed view of all
 * China. The far outliers are trimmed (one show in Ürümqi shouldn't zoom the
 * whole country out on a phone), so it frames the middle 90% of venues.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function overviewCamera(map: any, pinGroups: VenuePinGroup[]): Record<string, unknown> {
  const fallback = { center: [112, 31.5], zoom: 4.1, pitch: 0, bearing: 0 };
  if (pinGroups.length === 0) return fallback;
  const lngs = pinGroups.map((g) => g.wgsLng).sort((a, b) => a - b);
  const lats = pinGroups.map((g) => g.wgsLat).sort((a, b) => a - b);
  const trim = pinGroups.length >= 12 ? Math.floor(pinGroups.length * 0.05) : 0;
  const small = map.getContainer().clientWidth < 640;
  const camera = map.cameraForBounds(
    [
      [lngs[trim], lats[trim]],
      [lngs[lngs.length - 1 - trim], lats[lats.length - 1 - trim]],
    ],
    { padding: small ? 48 : 64, maxZoom: 9 },
  );
  return camera ? { ...camera, pitch: 0, bearing: 0 } : fallback;
}

export function MapboxCanvas({
  token: serverToken,
  events,
  selectedCity,
  selectedEventSlug,
  hoveredEventId,
  previewEventId = null,
  mapStyle,
  onSelectEvent,
  onBoundsChange,
  locateTarget = null,
  fitAllRequest = 0,
  tourRouteEvents = EMPTY_EVENTS,
  locale,
  t,
}: MapboxCanvasProps) {
  const { token, resolved: tokenResolved } = useMapboxToken(serverToken);
  const localeRef = useRef(locale);
  const selectedCameraRef = useRef<{ center: [number, number]; zoom: number; pitch: number; bearing: number } | null>(
    null,
  );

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
    const pointedId = hoveredEventId ?? (selectedEventSlug ? null : previewEventId);
    if (pointedId) {
      const h = events.find((e) => e.id === pointedId);
      if (h) return `${h.lng.toFixed(5)},${h.lat.toFixed(5)}`;
    }
    if (selectedEventSlug) {
      const s = events.find((e) => e.slug === selectedEventSlug);
      if (s) return `${s.lng.toFixed(5)},${s.lat.toFixed(5)}`;
    }
    return '';
  }, [events, hoveredEventId, previewEventId, selectedEventSlug]);

  const pinGroupsRef = useRef(pinGroups);
  const pinGroupByKeyRef = useRef(pinGroupByKey);
  const activeKeyRef = useRef(activeKey);
  const onSelectEventRef = useRef(onSelectEvent);
  const onBoundsChangeRef = useRef(onBoundsChange);
  const tourRouteRef = useRef(tourRouteEvents);
  useEffect(() => {
    onBoundsChangeRef.current = onBoundsChange;
    tourRouteRef.current = tourRouteEvents;
  }, [onBoundsChange, tourRouteEvents]);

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

  // Initialize Mapbox GL JS in Mercator projection (100% WebGL pins, zero DOM drift)
  useEffect(() => {
    if (!token || !containerRef.current) return;
    let cancelled = false;
    const runtime = spriteRuntimeRef.current;

    async function initMapbox() {
      try {
        const mapboxgl = (await loadMapbox()).default;
        if (cancelled || !containerRef.current) return;

        mapboxgl.accessToken = token;

        const map = new mapboxgl.Map({
          container: containerRef.current,
          style: MAPBOX_STYLE_URLS[activeStyleRef.current],
          projection: 'mercator',
          // Opens slightly pulled back and tilted; the camera then settles in
          center: [112, 31.5],
          zoom: 3.6,
          pitch: 0,
          bearing: 0,
          attributionControl: false,
        });

        // Controls live inside the framed map window: zoom top-right on
        // desktop (phones pinch), and the Mapbox logo + attribution along the
        // bottom-left edge, collapsed to an (i) on small screens.
        const desktop = window.matchMedia('(min-width: 1024px)').matches;
        if (desktop) map.addControl(new mapboxgl.NavigationControl({ showCompass: false }), 'top-right');
        map.addControl(new mapboxgl.AttributionControl({ compact: !desktop }), 'bottom-left');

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
          reportMapLoad();
          // The stand-in poster (for shows whose own poster fails) is only
          // needed after the map is up, so it doesn't compete with the tiles
          fetch(DEFAULT_POSTER_URL)
            .then(async (res) => (res.ok ? createImageBitmap(await res.blob()) : null))
            .then((bitmap) => {
              if (!bitmap) return;
              if (cancelled) return bitmap.close();
              runtime.defaultBitmap = bitmap;
              if (map.hasImage(DEFAULT_ICON_ID)) map.updateImage(DEFAULT_ICON_ID, renderBitmapToPinImageData(bitmap, 1));
            })
            .catch(() => {
              // The fallback poster is optional
            });
          styleBasemap(map, activeStyleRef.current, localeRef.current);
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
          styleBasemap(map, activeStyleRef.current, localeRef.current);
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
          if (cancelled) return;
          emitBounds();
          loadVisiblePosterSprites(runtime, map, pinGroupsRef, pinGroupByKeyRef);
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

  // The frame changes height on phones (rail list ↔ show detail): keep the
  // canvas the frame's size, centred on the same place
  useEffect(() => {
    const el = containerRef.current;
    if (!mapReady || !el) return;
    let raf = 0;
    const ro = new ResizeObserver(() => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const map = spriteRuntimeRef.current.map;
        if (!map) return;
        map.resize();
        // A selected venue stays in the middle of the (now shorter or taller)
        // frame. A fly-to fixes its screen point when it starts, so one begun
        // before the resize would land off-centre: restart it from here.
        const target = selectedCameraRef.current;
        if (target) {
          map.stop();
          map.easeTo({ ...target, duration: prefersReducedMotion() ? 0 : 500 });
        }
      });
    });
    ro.observe(el);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, [mapReady]);

  // Language switch: reload the style so labels come back in the new language
  useEffect(() => {
    const runtime = spriteRuntimeRef.current;
    const map = runtime.map;
    if (localeRef.current === locale) return;
    localeRef.current = locale;
    if (!mapReady || !map) return;
    runtime.registeredIcons.clear();
    map.setStyle(MAPBOX_STYLE_URLS[activeStyleRef.current], { diff: false });
  }, [mapReady, locale]);

  // Switch Mapbox basemap style dynamically
  useEffect(() => {
    const runtime = spriteRuntimeRef.current;
    const map = runtime.map;
    if (!mapReady || !map) return;
    if (activeStyleRef.current === mapStyle) return;
    activeStyleRef.current = mapStyle;
    runtime.registeredIcons.clear();
    map.setStyle(MAPBOX_STYLE_URLS[mapStyle], { diff: false });
  }, [mapReady, mapStyle]);

  // Update GeoJSON data when filtered events change
  useEffect(() => {
    const runtime = spriteRuntimeRef.current;
    const map = runtime.map;
    if (!mapReady || !map) return;
    // Filter changes: posters dip out and fade back in with the new set
    if (map.getLayer('rapmap-unclustered-posters') && !prefersReducedMotion()) {
      // Posters (and their HOT stamps) drop onto their posts with the new set
      for (const layer of HOT_POSTER_LAYERS) {
        if (!map.getLayer(layer)) continue;
        map.setPaintProperty(layer, 'icon-opacity-transition', { duration: 0 });
        map.setPaintProperty(layer, 'icon-translate-transition', { duration: 0 });
        map.setPaintProperty(layer, 'icon-opacity', 0);
        map.setPaintProperty(layer, 'icon-translate', [0, -16]);
      }
      requestAnimationFrame(() => {
        for (const layer of HOT_POSTER_LAYERS) {
          if (!map.getLayer(layer)) continue;
          map.setPaintProperty(layer, 'icon-opacity-transition', { duration: 450 });
          map.setPaintProperty(layer, 'icon-translate-transition', { duration: 450 });
          map.setPaintProperty(layer, 'icon-opacity', 1);
          map.setPaintProperty(layer, 'icon-translate', [0, 0]);
        }
      });
    }
    ensureVenueLayers(runtime, map, pinGroupsRef, activeKeyRef);
    loadVisiblePosterSprites(runtime, map, pinGroupsRef, pinGroupByKeyRef);
    prewarmTopVenueSprites(runtime, map, pinGroupsRef);
  }, [mapReady, pinGroups]);

  // Tour route (searching an artist on tour)
  useEffect(() => {
    const map = spriteRuntimeRef.current.map;
    if (!mapReady || !map) return;
    ensureTourRouteLayers(map, tourRouteEvents);
  }, [mapReady, tourRouteEvents]);

  // "Show all": back out to frame every show on the map, north up
  useEffect(() => {
    const map = spriteRuntimeRef.current.map;
    if (!mapReady || !map || !fitAllRequest) return;
    const camera = overviewCamera(map, pinGroupsRef.current);
    if (prefersReducedMotion()) map.jumpTo(camera);
    else map.flyTo({ ...camera, duration: 1200, curve: 1.6, essential: true });
  }, [mapReady, fitAllRequest]);

  // Locate me: fly to the browser's position
  useEffect(() => {
    const map = spriteRuntimeRef.current.map;
    if (!mapReady || !map || !locateTarget) return;
    const opts = { center: [locateTarget.lng, locateTarget.lat] as [number, number], zoom: 11.2, pitch: 0, bearing: 0 };
    if (prefersReducedMotion()) map.jumpTo(opts);
    else map.flyTo({ ...opts, duration: 1200, essential: true });
  }, [mapReady, locateTarget]);

  // Update active poster scale without altering Mapbox top-level zoom interpolation
  useEffect(() => {
    const map = spriteRuntimeRef.current.map;
    if (!mapReady || !map) return;
    for (const layer of HOT_POSTER_LAYERS) {
      if (map.getLayer(layer)) {
        map.setLayoutProperty(layer, 'icon-size', buildIconSizeExpression(activeKey, posterScale(map)));
      }
    }
  }, [mapReady, activeKey]);

  // Camera moves when the selected show or city changes; also places the
  // selected-venue radar ring
  useEffect(() => {
    const map = spriteRuntimeRef.current.map;
    if (!mapReady || !map) return;

    const reduce = prefersReducedMotion();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const move = (opts: Record<string, any>, duration: number) => {
      if (reduce) map.jumpTo(opts);
      else map.flyTo({ ...opts, duration, curve: 1.6, essential: true });
    };
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const selectedSource = map.getSource('rapmap-selected') as any;
    const setSelected = (coords: [number, number] | null) => {
      if (!coords) selectedCameraRef.current = null;
      selectedSource?.setData({
        type: 'FeatureCollection',
        features: coords ? [{ type: 'Feature', geometry: { type: 'Point', coordinates: coords }, properties: {} }] : [],
      });
    };

    if (selectedEventSlug) {
      const target = events.find((e) => e.slug === selectedEventSlug);
      if (target) {
        const wgs = gcj02ToWgs84(target.lng, target.lat);
        setSelected([wgs.lng, wgs.lat]);
        // Exact venues: close and tilted so the 3D blocks around it stand up;
        // city-centre fallbacks stay further out
        const exact = target.coordPrecision !== 'city_fallback';
        const camera = {
          center: [wgs.lng, wgs.lat] as [number, number],
          zoom: exact ? 15.4 : 12.4,
          pitch: exact ? 58 : 36,
          bearing: -18,
        };
        selectedCameraRef.current = camera;
        move(camera, 1600);
        return;
      }
    }
    setSelected(null);

    // An artist's tour: frame all the stops
    if (tourRouteEvents.length >= 2) {
      const pts = tourRouteEvents.map((ev) => gcj02ToWgs84(ev.lng, ev.lat));
      const lngs = pts.map((p) => p.lng);
      const lats = pts.map((p) => p.lat);
      const small = map.getContainer().clientWidth < 640;
      map.fitBounds(
        [
          [Math.min(...lngs), Math.min(...lats)],
          [Math.max(...lngs), Math.max(...lats)],
        ],
        { padding: small ? 48 : 80, maxZoom: 10.5, duration: reduce ? 0 : 1400 },
      );
      return;
    }

    // Phones: glide along with the card strip
    if (previewEventId) {
      const target = events.find((e) => e.id === previewEventId);
      if (target) {
        const wgs = gcj02ToWgs84(target.lng, target.lat);
        const opts = { center: [wgs.lng, wgs.lat] as [number, number], zoom: 12.2, pitch: 32, bearing: -8 };
        if (reduce) map.jumpTo(opts);
        else map.easeTo({ ...opts, duration: 900, essential: true });
        return;
      }
    }

    if (selectedCity && selectedCity !== 'all') {
      const city = resolveChinaCity(selectedCity);
      if (city) {
        const wgs = gcj02ToWgs84(city.lng, city.lat);
        move({ center: [wgs.lng, wgs.lat], zoom: 10.4, pitch: 30, bearing: 0 }, 1400);
        return;
      }
    }

    move(overviewCamera(map, pinGroups), 1800);
  }, [mapReady, selectedCity, selectedEventSlug, previewEventId, events, pinGroups, tourRouteEvents]);

  // Tonight's venues flicker now and then like a neon sign: a few quick
  // on/off beats every few seconds. The map only redraws during the beats.
  useEffect(() => {
    const runtime = spriteRuntimeRef.current;
    if (!mapReady || !runtime.map || prefersReducedMotion()) return;
    let timer: ReturnType<typeof setTimeout>;
    const beats = [0.08, 0.5, 0.12, 0.45];
    const setGlow = (v: number) => {
      const map = runtime.map;
      if (!map || document.hidden || !map.getLayer('rapmap-venue-live')) return;
      try {
        map.setPaintProperty('rapmap-venue-live', 'circle-opacity', v);
      } catch {
        // Style reloading (basemap switch)
      }
    };
    const flicker = () => {
      beats.forEach((v, i) => setTimeout(() => setGlow(v), i * 90));
      timer = setTimeout(flicker, 2600 + Math.random() * 3800);
    };
    timer = setTimeout(flicker, 1800);
    return () => clearTimeout(timer);
  }, [mapReady]);

  if (!tokenResolved) {
    return <div className="h-full w-full bg-[var(--surface-bg)]" aria-hidden="true" />;
  }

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
      {/* Until the first tiles draw: a quiet survey grid with a light sweep,
          which fades away as the map appears underneath */}
      <div
        aria-hidden={mapReady}
        className={`lumio-map-skeleton pointer-events-none absolute inset-0 transition-opacity duration-500 ease-out ${
          mapReady ? 'opacity-0' : 'opacity-100'
        }`}
      >
        <span className="absolute bottom-2.5 left-1/2 -translate-x-1/2 font-mono text-[10px] tracking-[0.08em] text-[var(--surface-ink)]/55 uppercase">
          {t.map.loading}
        </span>
      </div>
    </div>
  );
}
