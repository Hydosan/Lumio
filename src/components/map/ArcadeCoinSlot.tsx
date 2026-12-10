'use client';

import { useEffect, useRef, useState } from 'react';
import type { Messages } from '@/lib/i18n';

interface ArcadeCoinSlotProps {
  onClick: () => void;
  t: Messages;
}

function playCoinClinkSound() {
  try {
    const AudioCtx = window.AudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1180, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(1760, ctx.currentTime + 0.08);
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.22);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.24);
    setTimeout(() => {
      void ctx.close();
    }, 320);
  } catch {
    // Ignore browser autoplay or AudioContext restrictions
  }
}

/**
 * Skeuomorphic brushed-chrome & crimson LED arcade coin-slot anchored top-right.
 * Pressing it drops a coin into the slot right on the main screen (no popup),
 * flips the LED to "CREDIT 01", then opens the Submit Show form.
 */
export function ArcadeCoinSlot({ onClick, t }: ArcadeCoinSlotProps) {
  const [dropping, setDropping] = useState(false);
  const dropTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (dropTimerRef.current) {
        clearTimeout(dropTimerRef.current);
      }
    };
  }, []);

  function handleInsertCoin() {
    if (dropping) return;
    setDropping(true);
    playCoinClinkSound();

    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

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
      className="group pointer-events-auto fixed top-[72px] right-3 z-20 flex cursor-pointer items-center border border-[#161616] bg-gradient-to-b from-[#DCDCDC] via-[#B4B4B4] to-[#7D7D7D] p-[2.5px] shadow-[0_6px_18px_rgba(0,0,0,0.4)] transition-transform duration-150 hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-[#E51919] disabled:cursor-default disabled:hover:translate-y-0 sm:top-[82px] sm:right-5 sm:p-[3px]"
    >
      <div className="flex min-w-[132px] items-center gap-2 border border-[#0A0A0A] bg-[#121212] px-2 py-1.5 sm:min-w-[148px] sm:gap-2.5 sm:px-2.5 sm:py-2">
        {/* Recessed vertical coin slit — the coin drops straight into it */}
        <div
          aria-hidden="true"
          className="relative flex h-7 w-4 shrink-0 flex-col items-center justify-end overflow-hidden border border-[#525252] bg-gradient-to-b from-[#3A3A3A] to-[#1A1A1A] pb-0.5 sm:h-9 sm:w-5"
        >
          <span
            className={`absolute top-0.5 left-1/2 -ml-[5px] h-[10px] w-[10px] rounded-full border border-[#EFEFEF] bg-gradient-to-b from-[#F5F5F5] via-[#A3A3A3] to-[#525252] shadow-[0_1px_2px_rgba(0,0,0,0.7)] ${
              dropping ? 'rr-coin-drop' : 'rr-coin-idle'
            }`}
          />
          <span
            className={`h-3 w-[3px] transition-colors sm:h-4 ${
              dropping ? 'bg-[#E51919] shadow-[0_0_8px_#E51919]' : 'bg-[#050505]'
            }`}
          />
        </div>

        {/* Crimson glowing pixel-art LED display */}
        <div className="flex flex-col items-start text-left">
          <div className="flex items-center gap-1.5">
            <span
              className="h-1.5 w-1.5 bg-[#E51919] shadow-[0_0_8px_#E51919] transition-transform group-hover:scale-125"
              aria-hidden="true"
            />
            <span
              style={{ fontFamily: 'var(--font-pixel)' }}
              className="text-[10px] leading-none tracking-[0.08em] text-[#E51919] uppercase [text-shadow:0_0_8px_rgba(229,25,25,0.65)] sm:text-[11px]"
            >
              {dropping ? creditLine : t.submit.insertCoinTitle}
            </span>
          </div>
          <span
            style={{ fontFamily: 'var(--font-pixel)' }}
            className="mt-0.5 text-[9px] leading-none tracking-[0.06em] text-[#EFEFEF]/75 uppercase sm:mt-1 sm:text-[10px]"
          >
            {dropping ? (unlockLine ?? '') : t.submit.insertCoinSub}
          </span>
        </div>
      </div>
    </button>
  );
}
