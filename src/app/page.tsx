import { connection } from 'next/server';
import { Suspense } from 'react';
import { MapExplorer } from '@/components/map/MapExplorer';
import { loadInitialEventsSnapshot } from '@/lib/events/load-initial';

// Shows are read on the server, so the map and list have pins and cards on
// first paint instead of an empty loading state
async function InitialMapLoader() {
  await connection();
  const initialData = await loadInitialEventsSnapshot();
  return <MapExplorer initialData={initialData} />;
}

export default function HomePage() {
  return (
    <>
      {/* Map tiles, style and fonts come from Mapbox: open the connections early */}
      <link rel="preconnect" href="https://api.mapbox.com" crossOrigin="anonymous" />
      <link rel="dns-prefetch" href="https://api.mapbox.com" />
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
