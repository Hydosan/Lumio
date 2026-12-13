import { gcj02ToWgs84 } from '@/lib/geo/coord-transform';
import { DEFAULT_MAPBOX_STYLE } from './preload';

/** Google polyline encoding (precision 5), which Mapbox's path overlay takes. */
export function encodePolyline(points: Array<[lng: number, lat: number]>): string {
  let out = '';
  let prevLat = 0;
  let prevLng = 0;
  const encode = (value: number) => {
    let v = value < 0 ? ~(value << 1) : value << 1;
    let chunk = '';
    while (v >= 0x20) {
      chunk += String.fromCharCode((0x20 | (v & 0x1f)) + 63);
      v >>= 5;
    }
    return chunk + String.fromCharCode(v + 63);
  };
  for (const [lng, lat] of points) {
    const la = Math.round(lat * 1e5);
    const ln = Math.round(lng * 1e5);
    out += encode(la - prevLat) + encode(ln - prevLng);
    prevLat = la;
    prevLng = ln;
  }
  return out;
}

const MAX_PINS = 30;

/**
 * A Mapbox Static Images URL showing a tour: the stops joined in date order
 * and numbered pins (1 = first date). Coordinates are stored in GCJ-02 (the
 * Chinese map datum) and converted to the WGS-84 Mapbox expects.
 */
export function staticTourMapUrl(
  stops: Array<{ lng: number; lat: number }>,
  token: string | undefined,
  size: { width: number; height: number } = { width: 1200, height: 640 },
): string | null {
  if (!token || stops.length === 0) return null;
  const points = stops.slice(0, MAX_PINS).map((s) => {
    const w = gcj02ToWgs84(s.lng, s.lat);
    return [Number(w.lng.toFixed(5)), Number(w.lat.toFixed(5))] as [number, number];
  });
  const overlays: string[] = [];
  if (points.length >= 2) overlays.push(`path-3+161616-0.85(${encodeURIComponent(encodePolyline(points))})`);
  // Later stops first, so the first date is drawn on top where pins overlap
  for (let i = points.length - 1; i >= 0; i--) {
    const [lng, lat] = points[i];
    overlays.push(`pin-s-${i + 1}+${i === 0 ? 'e51919' : '161616'}(${lng},${lat})`);
  }
  const w = Math.min(1280, size.width);
  const h = Math.min(1280, size.height);
  const position = points.length === 1 ? `${points[0][0]},${points[0][1]},9` : 'auto';
  const params = new URLSearchParams({ access_token: token, padding: '60' });
  if (points.length === 1) params.delete('padding');
  return `https://api.mapbox.com/styles/v1/${DEFAULT_MAPBOX_STYLE}/static/${overlays.join(',')}/${position}/${w}x${h}@2x?${params}`;
}
