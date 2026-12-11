'use client';

import { useEffect, useRef, useState } from 'react';
import type { Messages } from '@/lib/i18n';

interface ArcadeCoinSlotProps {
  onClick: () => void;
  t: Messages;
  /** Positioning classes; defaults to the fixed bottom-right cabinet. */
  className?: string;
}

function playCoinClinkSound() {
  try {
    const AudioCtx = window.AudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(988, ctx.currentTime);
    osc.frequency.setValueAtTime(1319, ctx.currentTime + 0.07);
    gain.gain.setValueAtTime(0.045, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.26);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.28);
    setTimeout(() => {
      void ctx.close();
    }, 360);
  } catch {
    // Ignore browser autoplay or AudioContext restrictions
  }
}

/** 9x11 pixel-art microphone drawn as crisp SVG rects. */
function PixelMic() {
  const rows = [
    '..XXXXX..',
    '.XX.X.XX.',
    '.X.X.X.X.',
    '.XX.X.XX.',
    '..XXXXX..',
    '...XXX...',
    '...XXX...',
    '...XXX...',
    '....X....',
    '....X....',
    '..XXXXX..',
  ];
  return (
    <svg viewBox="0 0 9 11" className="h-9 w-[30px] sm:h-11 sm:w-9" shapeRendering="crispEdges" aria-hidden="true">
      {rows.flatMap((row, y) =>
        row.split('').map((ch, x) =>
          ch === 'X' ? <rect key={`${x}-${y}`} x={x} y={y} width={1} height={1} fill="#ff2a2a" /> : null,
        ),
      )}
    </svg>
  );
}

/**
 * Arcade-cabinet coin slot anchored bottom-right: chrome bezel, curved CRT
 * with scanlines and crimson pixel type. Pressing it drops a coin into the
 * slit on screen, flips the readout to "CREDIT 01", then opens the form.
 */
export function ArcadeCoinSlot({ onClick, t, className }: ArcadeCoinSlotProps) {
  const [dropping, setDropping] = useState(false);
  const dropTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (dropTimerRef.current) clearTimeout(dropTimerRef.current);
    };
  }, []);

  function handleInsertCoin() {
    if (dropping) return;
    setDropping(true);
    playCoinClinkSound();
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    dropTimerRef.current = setTimeout(
      () => {
        setDropping(false);
        onClick();
      },
      reducedMotion ? 80 : 700,
    );
  }

  const [creditLine, unlockLine] = t.submit.coinAccepted.split(' · ');

  return (
    <button
      type="button"
      onClick={handleInsertCoin}
      disabled={dropping}
      aria-label={t.submit.insertCoinTitle}
      aria-live="polite"
      className={`group rr-cabinet pointer-events-auto cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#E51919] disabled:cursor-default ${
        className ?? 'fixed right-3 bottom-0 z-20 sm:right-5'
      }`}
    >
      {/* Cabinet shell: chrome bezel that runs off the bottom edge */}
      <div className="rounded-t-[16px] bg-gradient-to-b from-[#3a3a3a] via-[#141414] to-[#0b0b0b] p-[5px] pb-3 shadow-[0_-2px_0_rgba(255,255,255,0.08)_inset,0_10px_30px_rgba(0,0,0,0.35)] transition-transform duration-200 ease-out group-hover:-translate-y-1 sm:p-[7px] sm:pb-5">
        <div className="rounded-[11px] bg-gradient-to-b from-[#d9d9d9] via-[#8a8a8a] to-[#4a4a4a] p-[3px]">
          {/* CRT glass */}
          <div className="rr-crt relative flex h-[84px] w-[118px] items-center gap-2 overflow-hidden rounded-[9px] bg-[#170303] px-2.5 sm:h-[104px] sm:w-[140px] sm:px-3">
            {/* Coin slit with the dropping coin */}
            <div
              aria-hidden="true"
              className="relative flex h-10 w-4 shrink-0 flex-col items-center justify-end overflow-hidden border border-[#5a1010] bg-[#0a0101] pb-0.5 sm:h-12 sm:w-5"
            >
              <span
                className={`absolute top-0.5 left-1/2 -ml-[5px] h-[10px] w-[10px] rounded-full border border-[#ffd1d1] bg-gradient-to-b from-[#fff] via-[#b8b8b8] to-[#5a5a5a] ${
                  dropping ? 'rr-coin-drop' : 'rr-coin-idle'
                }`}
              />
              <span
                className={`h-4 w-[3px] transition-colors sm:h-5 ${
                  dropping ? 'bg-[#ff2a2a] shadow-[0_0_8px_#ff2a2a]' : 'bg-[#3a0606]'
                }`}
              />
            </div>

            <div className="flex min-w-0 flex-1 flex-col items-center gap-1 text-center">
              <span className="rr-crt-flicker">
                <PixelMic />
              </span>
              <span
                style={{ fontFamily: 'var(--font-pixel)' }}
                className="block text-[8px] leading-[1.15] text-[#ff3030] uppercase [text-shadow:0_0_6px_rgba(255,40,40,0.85)] sm:text-[9px]"
              >
                {dropping ? (
                  <>
                    {creditLine}
                    <br />
                    {unlockLine ?? ''}
                  </>
                ) : (
                  t.landing.coinScreen
                )}
              </span>
            </div>
          </div>
        </div>
      </div>
    </button>
  );
}
