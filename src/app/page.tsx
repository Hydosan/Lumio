import { headers } from 'next/headers';
import { connection } from 'next/server';
import { Suspense } from 'react';
import { preload } from 'react-dom';
import { MapExplorer } from '@/components/map/MapExplorer';
import { MapboxWarmup } from '@/components/map/MapboxWarmup';
import { loadInitialEventsSnapshot } from '@/lib/events/load-initial';
import { mapboxPreloadUrls } from '@/lib/mapbox/preload';

function mapboxToken(): string {
  return process.env.NEXT_PUBLIC_MAPBOX_ACCESS_TOKEN?.trim() ?? '';
}

// Shows are read on the server, so the map and list have pins and cards on
// first paint instead of an empty loading state
async function InitialMapLoader() {
  await connection();
  const [initialData, requestHeaders] = await Promise.all([loadInitialEventsSnapshot(), headers()]);
  return (
    <MapExplorer
      initialData={initialData}
      initialDesktop={!isPhoneOrTabletRequest(requestHeaders)}
      mapboxToken={mapboxToken()}
    />
  );
}

/**
 * Phones and tablets get the bottom-sheet layout in the server HTML; the
 * browser corrects it after load if the guess was wrong (e.g. an iPad in
 * landscape). The page is never cached, so this is safe per request.
 */
function isPhoneOrTabletRequest(h: Headers): boolean {
  if (h.get('sec-ch-ua-mobile') === '?1') return true;
  return /Mobi|Android|iPhone|iPad|iPod/i.test(h.get('user-agent') ?? '');
}

export default async function HomePage() {
  // Per request: the token is a runtime setting, not known at build time
  await connection();
  // The map's style and label fonts start downloading with the HTML, in
  // parallel with the app's scripts, instead of after the map has started
  for (const href of mapboxPreloadUrls(mapboxToken())) {
    preload(href, { as: 'fetch', crossOrigin: 'anonymous' });
  }
  return (
    <>
      {/* Map tiles, style and fonts come from Mapbox: open the connections early */}
      <link rel="preconnect" href="https://api.mapbox.com" crossOrigin="anonymous" />
      <link rel="dns-prefetch" href="https://api.mapbox.com" />
      <MapboxWarmup />
      <h1 className="sr-only">LUMIO 全国说唱现场地图 · Hip-hop and rap shows across China</h1>
      <Suspense
        fallback={
          <div className="rr-paper relative flex h-[100dvh] w-screen items-end justify-center pb-5">
            <span className="font-mono text-[11px] tracking-[0.08em] text-[#161616]/60">LUMIO · LOADING...</span>
            {/* First-time visitors see the intro's black screen straight away */}
            <div className="lumio-entry-boot fixed inset-0 bg-[#050505]" aria-hidden="true" />
          </div>
        }
      >
        <InitialMapLoader />
      </Suspense>
    </>
  );
}
