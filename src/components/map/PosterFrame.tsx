'use client';

import { useState } from 'react';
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
}: PosterFrameProps) {
  const remoteSrc = getDisplayPosterUrl(posterUrl, imageWidth);
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const useDefaultPoster = !remoteSrc || failedSrc === remoteSrc;
  const activeSrc = useDefaultPoster ? DEFAULT_POSTER_URL : remoteSrc;

  return (
    <div
      className={`group/poster relative w-full overflow-hidden rounded-none bg-[#161616] select-none ${className}`}
      data-serial={serial}
    >
      {!useDefaultPoster && (
        // Ambient blurred backdrop prevents harsh letterboxing on wide/square posters
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={activeSrc}
          alt=""
          aria-hidden="true"
          loading={priority ? 'eager' : 'lazy'}
          decoding="async"
          className="pointer-events-none absolute inset-0 h-full w-full scale-110 object-cover opacity-40 blur-xl saturate-125"
        />
      )}

      {/* Crisp un-cropped flyer (or full-bleed 4:5 Nano Banana Chinese default poster) */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={activeSrc}
        alt={title}
        loading={priority ? 'eager' : 'lazy'}
        decoding="async"
        onError={() => {
          if (!useDefaultPoster && remoteSrc) {
            setFailedSrc(remoteSrc);
          }
        }}
        className={`relative z-10 h-full w-full ${
          useDefaultPoster ? 'object-cover' : 'object-contain'
        }`}
      />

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
