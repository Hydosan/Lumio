import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { MAPBOX_GL_VERSION, mapboxPreloadUrls } from './preload';

describe('mapboxPreloadUrls', () => {
  it('tracks the installed mapbox-gl version, so the style URL matches its request', () => {
    const pkg = JSON.parse(readFileSync('node_modules/mapbox-gl/package.json', 'utf8')) as { version: string };
    expect(MAPBOX_GL_VERSION).toBe(pkg.version);
  });

  it('builds the URLs in the shape Mapbox GL JS requests them', () => {
    const urls = mapboxPreloadUrls('pk.test');
    expect(urls[0]).toBe(`https://api.mapbox.com/styles/v1/mapbox/light-v11?sdk=js-${MAPBOX_GL_VERSION}&access_token=pk.test`);
    expect(urls[1]).toBe('https://api.mapbox.com/styles/v1/mapbox/light-v11/iconset.pbf?access_token=pk.test');
    expect(urls).toContain('https://api.mapbox.com/fonts/v1/mapbox/DIN%20Pro%20Bold/0-255.pbf?access_token=pk.test');
  });

  it('preloads nothing without a token', () => {
    expect(mapboxPreloadUrls('')).toEqual([]);
  });
});
