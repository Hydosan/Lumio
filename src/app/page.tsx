import { Suspense } from 'react';
import { MapExplorer } from '@/components/map/MapExplorer';

export default function HomePage() {
  return (
    <Suspense
      fallback={
        <div className="flex h-[100dvh] w-screen items-center justify-center bg-[#09090B] font-mono text-xs text-zinc-400">
          RAPMAP CN · Loading...
        </div>
      }
    >
      <MapExplorer />
    </Suspense>
  );
}
