import { connection } from 'next/server';
import { Suspense } from 'react';
import { MapExplorer } from '@/components/map/MapExplorer';
import { loadInitialEventsSnapshot } from '@/lib/events/load-initial';

async function InitialMapLoader() {
  await connection();
  const initialData = await loadInitialEventsSnapshot();
  return <MapExplorer initialData={initialData} />;
}

export default function HomePage() {
  return (
    <Suspense
      fallback={
        <div className="flex h-[100dvh] w-screen items-center justify-center bg-[#E2E2E2] font-mono text-xs tracking-[0.12em] text-[#161616] uppercase">
          LUMIO · LOADING LIVE RAP MAP...
        </div>
      }
    >
      <InitialMapLoader />
    </Suspense>
  );
}
