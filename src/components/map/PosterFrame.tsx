'use client';

import { useCallback, useState } from 'react';
import { HotTag } from '@/components/site/HotTag';
import {
  DEFAULT_POSTER_URL,
  getDisplayPosterUrl,
  type PosterWidthBucket,
} from '@/lib/posters/proxy';

interface PosterFrameProps {
  posterUrl: string | null;
  title: string;
  serial?: string;
  className?: string;
  imageWidth?: PosterWidthBucket;
  priority?: boolean;
  showSeeMoreHover?: boolean;
  seeMoreLabel?: string;
  /** View-transition name, for the poster a tapped card grows into. */
  transitionName?: string;
  /** Marks this poster as the one a tap morphs from. */
  dataVtPoster?: boolean;
  /** Screen-reader text for the HOT stamp; no stamp when absent. */
  hotLabel?: string | null;
  hotSize?: 'xs' | 'sm' | 'md';
}

/**
 * Razor-sharp zero-radius print-proof poster frame in Rebellion Records style:
 * renders un-cropped `object-contain` artwork for real tour flyers or falls back
 * seamlessly to the Nano Banana Chinese underground hip-hop poster when a show has no poster.
 */
export function PosterFrame({
  posterUrl,
  title,
  serial,
  className = 'aspect-[4/5]',
  imageWidth = 360,
  priority = false,
  showSeeMoreHover = false,
  seeMoreLabel = 'SEE MORE',
  transitionName,
  dataVtPoster = false,
  hotLabel,
  hotSize = 'sm',
}: PosterFrameProps) {
  const remoteSrc = getDisplayPosterUrl(posterUrl, imageWidth);
  // A 120px copy (a few KB, usually cached from the lists) shows at once,
  // blurred, while the full poster loads; it also fills the letterbox.
  const thumbSrc = getDisplayPosterUrl(posterUrl, 120);
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const [loadedSrc, setLoadedSrc] = useState<string | null>(null);
  const useDefaultPoster = !remoteSrc || failedSrc === remoteSrc;
  const activeSrc = useDefaultPoster ? DEFAULT_POSTER_URL : remoteSrc;
  const loaded = useDefaultPoster || loadedSrc === activeSrc;
  // Images already in the cache can finish before hydration attaches onLoad
  const markIfComplete = useCallback(
    (img: HTMLImageElement | null) => {
      if (img?.complete && img.naturalWidth > 0) setLoadedSrc(activeSrc);
    },
    [activeSrc],
  );

  return (
    <div
      className={`group/poster relative w-full overflow-hidden rounded-none bg-[#161616] select-none ${className}`}
      data-serial={serial}
      data-vt-poster={dataVtPoster ? '' : undefined}
      style={transitionName ? { viewTransitionName: transitionName } : undefined}
    >
      {!useDefaultPoster && thumbSrc && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={thumbSrc}
          alt=""
          aria-hidden="true"
          loading={priority ? 'eager' : 'lazy'}
          decoding="async"
          className="pointer-events-none absolute inset-0 h-full w-full scale-110 object-cover opacity-50 blur-xl saturate-125"
        />
      )}
      {!useDefaultPoster && thumbSrc && thumbSrc !== activeSrc && (
        // Blurred stand-in in the poster's own shape until the sharp one arrives
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={thumbSrc}
          alt=""
          aria-hidden="true"
          loading={priority ? 'eager' : 'lazy'}
          decoding="async"
          className={`pointer-events-none absolute inset-0 z-[5] h-full w-full object-contain blur-[6px] transition-opacity duration-300 ${
            loaded ? 'opacity-0' : 'opacity-100'
          }`}
        />
      )}

      {/* Crisp un-cropped flyer (or full-bleed 4:5 Nano Banana Chinese default poster) */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={activeSrc}
        alt={title}
        loading={priority ? 'eager' : 'lazy'}
        decoding="async"
        ref={markIfComplete}
        onLoad={() => setLoadedSrc(activeSrc)}
        onError={() => {
          if (!useDefaultPoster && remoteSrc) {
            setFailedSrc(remoteSrc);
          }
        }}
        className={`relative z-10 h-full w-full transition-opacity duration-300 ${
          useDefaultPoster ? 'object-cover' : 'object-contain'
        } ${loaded ? 'opacity-100' : 'opacity-0'}`}
      />

      {hotLabel && (
        <HotTag label={hotLabel} size={hotSize} className="pointer-events-none absolute top-1.5 left-1.5 z-[15]" />
      )}

      {showSeeMoreHover && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center border-[8px] border-[#161616] bg-[#161616]/25 opacity-0 transition-opacity duration-200 ease-out group-hover:opacity-100 group-focus-visible:opacity-100"
        >
          <span className="border border-[#EFEFEF] bg-[#161616] px-2.5 py-1 font-mono text-[10px] font-semibold tracking-[0.14em] text-[#EFEFEF] uppercase">
            {seeMoreLabel}
          </span>
        </div>
      )}
    </div>
  );
}
