/**
 * Mapbox requests the map makes before it can draw anything: the basemap
 * style, its icon set and the label fonts. The home page's HTML preloads
 * them, so they download while the app's scripts are still loading instead
 * of one after another once the map has started.
 *
 * The URLs must match what Mapbox GL JS requests exactly (query order
 * included), or the browser downloads them twice; the test pins them.
 */

/** Version of mapbox-gl in package.json: it goes into the style URL. */
export const MAPBOX_GL_VERSION = '3.37.0';

/** The default basemap (the "paper" style). */
export const DEFAULT_MAPBOX_STYLE = 'mapbox/light-v11';

/**
 * Label font ranges the opening view of China asks for (CJK is drawn by the
 * browser, so only these small Latin and symbol ranges come from Mapbox).
 */
const LABEL_GLYPHS = [
  'DIN Pro Regular/0-255',
  'Arial Unicode MS Regular/0-255',
  'DIN Pro Bold/0-255',
  'Arial Unicode MS Bold/0-255',
  'DIN Pro Regular/1792-2047',
  'Arial Unicode MS Regular/1792-2047',
];

export function mapboxPreloadUrls(token: string, style = DEFAULT_MAPBOX_STYLE): string[] {
  if (!token) return [];
  const tok = `access_token=${encodeURIComponent(token)}`;
  const base = 'https://api.mapbox.com';
  return [
    `${base}/styles/v1/${style}?sdk=js-${MAPBOX_GL_VERSION}&${tok}`,
    `${base}/styles/v1/${style}/iconset.pbf?${tok}`,
    ...LABEL_GLYPHS.map((glyphs) => {
      const [font, range] = glyphs.split('/');
      return `${base}/fonts/v1/mapbox/${encodeURIComponent(font)}/${range}.pbf?${tok}`;
    }),
  ];
}
