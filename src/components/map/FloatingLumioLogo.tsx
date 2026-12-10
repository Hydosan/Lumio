'use client';

import type { CSSProperties, MouseEvent } from 'react';
import { useState } from 'react';

interface FloatingLumioLogoProps {
  onClick: () => void;
}

interface PointerState {
  rx: number;
  ry: number;
  mx: number;
  my: number;
  hovering: boolean;
}

const INITIAL_POINTER: PointerState = {
  rx: 0,
  ry: 0,
  mx: 28,
  my: 24,
  hovering: false,
};

const LOGO_MASK_STYLE: CSSProperties = {
  maskImage: "url('/lumio-logo.png?v=3')",
  WebkitMaskImage: "url('/lumio-logo.png?v=3')",
  maskSize: '100% 100%',
  WebkitMaskSize: '100% 100%',
  maskRepeat: 'no-repeat',
  WebkitMaskRepeat: 'no-repeat',
};

/**
 * Naked floating 3D liquid-chrome & crimson LUMIO wordmark in Rebellion Records'
 * brutalist chrome-industrial style, with continuous levitation, obsidian parallax
 * extrusion, pointer-tracked tilt, and silhouette-masked metallic shimmer.
 */
export function FloatingLumioLogo({ onClick }: FloatingLumioLogoProps) {
  const [pointer, setPointer] = useState<PointerState>(INITIAL_POINTER);

  function handleMouseMove(e: MouseEvent<HTMLButtonElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const nx = (e.clientX - rect.left) / rect.width;
    const ny = (e.clientY - rect.top) / rect.height;
    const clampedX = Math.max(0, Math.min(1, nx));
    const clampedY = Math.max(0, Math.min(1, ny));

    setPointer({
      rx: (0.5 - clampedY) * 20,
      ry: (clampedX - 0.5) * 26,
      mx: Math.round(clampedX * 100),
      my: Math.round(clampedY * 100),
      hovering: true,
    });
  }

  function handleMouseLeave() {
    setPointer(INITIAL_POINTER);
  }

  return (
    <button
      type="button"
      onClick={onClick}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      aria-label="LUMIO Home"
      style={{ perspective: '720px' }}
      className="pointer-events-auto relative shrink-0 cursor-pointer select-none bg-transparent p-0.5 focus-visible:outline-2 focus-visible:outline-[#E51919]"
    >
      <div
        className="transition-transform duration-200 ease-out"
        style={{
          transformStyle: 'preserve-3d',
          transform: `rotateX(${pointer.rx.toFixed(2)}deg) rotateY(${pointer.ry.toFixed(2)}deg) scale(${pointer.hovering ? 1.06 : 1})`,
        }}
      >
        <div className="lumio-float relative" style={{ transformStyle: 'preserve-3d' }}>
          {/* Extruded matte obsidian 3D depth back-plate */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0"
            style={{
              ...LOGO_MASK_STYLE,
              background:
                'linear-gradient(180deg, rgba(40,40,40,0.92) 0%, rgba(16,16,16,0.98) 100%)',
              transform: 'translateZ(-6px) translateY(2.5px)',
              opacity: 0.84,
            }}
          />

          {/* Primary 3D chrome-obsidian-crimson sculpted wordmark */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/lumio-logo.png?v=3"
            alt="LUMIO"
            draggable={false}
            className="relative z-10 h-10 w-auto object-contain sm:h-12 [filter:drop-shadow(0_5px_12px_rgba(22,22,22,0.55))_drop-shadow(0_0_12px_rgba(229,25,25,0.22))]"
            style={{ transform: 'translateZ(4px)' }}
          />

          {/* Silhouette-clipped chrome metallic shimmer & pointer reflection */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-20 overflow-hidden"
            style={{
              ...LOGO_MASK_STYLE,
              transform: 'translateZ(5px)',
            }}
          >
            {/* Periodic diagonal silver/crimson specular light sweep */}
            <div
              className="lumio-shimmer absolute -inset-y-4 w-[52%]"
              style={{
                background:
                  'linear-gradient(90deg, transparent 0%, rgba(229,25,25,0.22) 22%, rgba(255,255,255,0.92) 50%, rgba(220,220,220,0.28) 78%, transparent 100%)',
                mixBlendMode: 'screen',
              }}
            />

            {/* Pointer-tracked chrome reflection hotspot */}
            <div
              className="absolute inset-0 transition-opacity duration-200"
              style={{
                background: `radial-gradient(circle 68px at ${pointer.mx}% ${pointer.my}%, rgba(255,255,255,0.78) 0%, rgba(229,25,25,0.24) 42%, transparent 74%)`,
                mixBlendMode: 'screen',
                opacity: pointer.hovering ? 0.92 : 0.28,
              }}
            />
          </div>
        </div>

        {/* Breathing hover shadow beneath the levitating emblem */}
        <div
          aria-hidden="true"
          className="lumio-shadow pointer-events-none mx-auto mt-0.5 h-1.5 w-[74%] rounded-full bg-[radial-gradient(ellipse_at_center,rgba(229,25,25,0.32)_0%,rgba(22,22,22,0.65)_48%,transparent_76%)] blur-[2.5px]"
        />
      </div>
    </button>
  );
}
