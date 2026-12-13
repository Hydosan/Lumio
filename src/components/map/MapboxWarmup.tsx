'use client';

// The home page renders this in its first chunk of HTML, ahead of the map,
// which streams in later with the show data. Importing the map library here
// starts its download as soon as the app's first scripts run, instead of when
// the map's own code arrives. Both imports share one module, so it's fetched once.
if (typeof window !== 'undefined') void import('mapbox-gl');

export function MapboxWarmup() {
  return null;
}
