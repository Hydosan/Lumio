'use client';

import { useEffect, useRef, useState } from 'react';
import type { Messages } from '@/lib/i18n';

interface ArcadeCoinSlotProps {
  onClick: () => void;
  t: Messages;
  /** Positioning classes; defaults to a fixed bottom-right machine. */
  className?: string;
}

type Phase = 'idle' | 'toss' | 'credit';

/* ── Sound ─────────────────────────────────────────────────────────────── */

function noiseBuffer(ctx: AudioContext, seconds: number): AudioBuffer {
  const buf = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * seconds), ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  return buf;
}

/** A short band-passed noise burst: the knock of metal on metal. */
function knock(ctx: AudioContext, out: AudioNode, at: number, freq: number, level: number, length = 0.035) {
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer(ctx, length + 0.02);
  const band = ctx.createBiquadFilter();
  band.type = 'bandpass';
  band.frequency.value = freq;
  band.Q.value = 2.2;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(level, at);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
  src.connect(band).connect(gain).connect(out);
  src.start(at);
  src.stop(at + length + 0.02);
}

/** Inharmonic sine partials that ring and decay like a struck coin. */
function ring(ctx: AudioContext, out: AudioNode, at: number, scale: number, level: number) {
  const partials: Array<[number, number, number]> = [
    [2210, 1, 0.32],
    [3480, 0.55, 0.2],
    [5130, 0.32, 0.12],
    [6870, 0.16, 0.07],
  ];
  for (const [freq, amp, decay] of partials) {
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = freq * scale;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(level * amp, at + 0.003);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + decay);
    osc.connect(gain).connect(out);
    osc.start(at);
    osc.stop(at + decay + 0.02);
  }
}

/**
 * The coin hits the mech (knock + ring), rattles down the chute and drops
 * into the cash box; then the machine answers with a credit beep.
 * Times are seconds from now.
 */
function playCoinSound(landAt: number, creditAt: number) {
  try {
    const AudioCtx = window.AudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const master = ctx.createGain();
    master.gain.value = 0.5;
    master.connect(ctx.destination);
    const t0 = ctx.currentTime + landAt;

    knock(ctx, master, t0, 1300, 0.5);
    ring(ctx, master, t0, 1, 0.12);
    // Chute rattle: smaller, quicker knocks, falling away
    [0.12, 0.19, 0.24, 0.285, 0.32].forEach((dt, i) => {
      knock(ctx, master, t0 + dt, 900 + i * 260, 0.22 / (i + 1), 0.025);
      if (i < 2) ring(ctx, master, t0 + dt, 0.94 - i * 0.05, 0.035);
    });
    knock(ctx, master, t0 + 0.42, 420, 0.3, 0.06); // lands in the cash box

    // Credit beep: two short square blips
    const tb = ctx.currentTime + creditAt;
    [0, 0.09].forEach((dt, i) => {
      const osc = ctx.createOscillator();
      osc.type = 'square';
      osc.frequency.value = i === 0 ? 1568 : 2093;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, tb + dt);
      gain.gain.exponentialRampToValueAtTime(0.05, tb + dt + 0.005);
      gain.gain.exponentialRampToValueAtTime(0.0001, tb + dt + 0.08);
      osc.connect(gain).connect(master);
      osc.start(tb + dt);
      osc.stop(tb + dt + 0.1);
    });

    setTimeout(() => void ctx.close(), (creditAt + 0.6) * 1000);
  } catch {
    // Autoplay rules or no Web Audio: the machine works silently.
  }
}

/* ── Parts ─────────────────────────────────────────────────────────────── */

/** Chrome dome with a Phillips cross, each turned to a different angle. */
function Screw({ className, angle }: { className: string; angle: number }) {
  return (
    <span
      aria-hidden="true"
      className={`absolute h-[7px] w-[7px] rounded-full bg-[radial-gradient(circle_at_35%_30%,#ffffff,#b9b9b9_40%,#4d4d4d_100%)] shadow-[0_1px_1px_rgba(0,0,0,0.8)] ${className}`}
    >
      <span className="absolute inset-0 flex items-center justify-center" style={{ transform: `rotate(${angle}deg)` }}>
        <span className="absolute h-[1px] w-[5px] bg-[#2a2a2a]" />
        <span className="absolute h-[5px] w-[1px] bg-[#2a2a2a]" />
      </span>
    </span>
  );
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
    <svg viewBox="0 0 9 11" className="h-7 w-[23px]" shapeRendering="crispEdges" aria-hidden="true">
      {rows.flatMap((row, y) =>
        row.split('').map((ch, x) =>
          ch === 'X' ? <rect key={`${x}-${y}`} x={x} y={y} width={1} height={1} fill="#ff2a2a" /> : null,
        ),
      )}
    </svg>
  );
}

// Segments a–g, standard seven-segment order
const DIGIT_SEGMENTS: Record<string, string> = {
  '0': 'abcdef',
  '1': 'bc',
  '2': 'abdeg',
  '3': 'abcdg',
  '4': 'bcfg',
  '5': 'acdfg',
  '6': 'acdefg',
  '7': 'abc',
  '8': 'abcdefg',
  '9': 'abcdfg',
};
const SEGMENT_PATHS: Record<string, string> = {
  a: 'M2 1h6l-1 1.5H3z',
  b: 'M8.5 1.6v6.2l-1.3-.9V3.1z',
  c: 'M8.5 9.2v6.2l-1.3-1.5V10.1z',
  d: 'M2 16h6l-1-1.5H3z',
  e: 'M1.5 9.2v6.2l1.3-1.5V10.1z',
  f: 'M1.5 1.6v6.2l1.3-.9V3.1z',
  g: 'M2.2 8.5l1-.8h3.6l1 .8-1 .8H3.2z',
};

function SevenSegment({ value }: { value: string }) {
  return (
    <span className="flex gap-[2px]" aria-hidden="true">
      {value.split('').map((digit, i) => {
        const lit = DIGIT_SEGMENTS[digit] ?? '';
        return (
          <svg key={i} viewBox="0 0 10 17" className="h-[15px] w-[9px] -skew-x-6">
            {Object.entries(SEGMENT_PATHS).map(([seg, d]) => (
              <path
                key={seg}
                d={d}
                fill={lit.includes(seg) ? '#ff3b2a' : '#3a0b08'}
                style={lit.includes(seg) ? { filter: 'drop-shadow(0 0 2px rgba(255,59,42,0.9))' } : undefined}
              />
            ))}
          </svg>
        );
      })}
    </span>
  );
}

/** Struck coin face: milled rim, inner ring and an embossed mic. */
function CoinFace() {
  return (
    <svg viewBox="0 0 40 40" className="h-full w-full" aria-hidden="true">
      <defs>
        <radialGradient id="lumio-coin-metal" cx="35%" cy="30%" r="80%">
          <stop offset="0%" stopColor="#fff8df" />
          <stop offset="35%" stopColor="#e3c77d" />
          <stop offset="70%" stopColor="#a8822f" />
          <stop offset="100%" stopColor="#5c4413" />
        </radialGradient>
        <linearGradient id="lumio-coin-inner" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#f3dc9b" />
          <stop offset="100%" stopColor="#9c7628" />
        </linearGradient>
      </defs>
      <circle cx="20" cy="20" r="19.5" fill="url(#lumio-coin-metal)" />
      {/* Milled edge: short radial ridges */}
      {Array.from({ length: 48 }).map((_, i) => {
        const a = (i / 48) * Math.PI * 2;
        return (
          <line
            key={i}
            x1={20 + Math.cos(a) * 17.4}
            y1={20 + Math.sin(a) * 17.4}
            x2={20 + Math.cos(a) * 19.4}
            y2={20 + Math.sin(a) * 19.4}
            stroke="#6b4f16"
            strokeWidth="0.7"
            opacity="0.7"
          />
        );
      })}
      <circle cx="20" cy="20" r="15.6" fill="url(#lumio-coin-inner)" stroke="#7a5a1c" strokeWidth="0.8" />
      {/* Embossed mic: a light offset under a dark stroke */}
      <g fill="none" strokeLinecap="round" strokeWidth="1.6">
        <g stroke="#fff3c9" opacity="0.8" transform="translate(-0.5 -0.5)">
          <rect x="16.5" y="10" width="7" height="11" rx="3.5" />
          <path d="M14 18.5a6 6 0 0 0 12 0M20 24.5v4M16.5 29h7" />
        </g>
        <g stroke="#6b4f16">
          <rect x="16.5" y="10" width="7" height="11" rx="3.5" />
          <path d="M14 18.5a6 6 0 0 0 12 0M20 24.5v4M16.5 29h7" />
        </g>
      </g>
    </svg>
  );
}

/* ── Machine ───────────────────────────────────────────────────────────── */

const TOSS_MS = 680;
const SEAT_MS = 260;
const SINK_MS = 180;
const CREDIT_HOLD_MS = 560;

/** Brushed, slightly speckled black steel. */
const STEEL_TEXTURE =
  "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='120' height='120'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.9 0.04' numOctaves='2' stitchTiles='stitch'/%3E%3CfeColorMatrix values='0 0 0 0 1 0 0 0 0 1 0 0 0 0 1 0 0 0 0.09 0'/%3E%3C/filter%3E%3Crect width='120' height='120' filter='url(%23n)'/%3E%3C/svg%3E\")";

/**
 * A coin-op machine: a small CRT marquee above a steel coin door with a
 * chrome coin mech, backlit price insert, coin-return button and a
 * seven-segment credit counter. Pressing it tosses a coin into the slot
 * (with a synthesised clink and chute rattle), books one credit, then
 * opens the show submission form.
 */
export function ArcadeCoinSlot({ onClick, t, className }: ArcadeCoinSlotProps) {
  const [phase, setPhase] = useState<Phase>('idle');
  const [credits, setCredits] = useState(0);
  const coinRef = useRef<HTMLSpanElement | null>(null);
  const timersRef = useRef<Array<ReturnType<typeof setTimeout>>>([]);

  useEffect(() => {
    const timers = timersRef.current;
    return () => timers.forEach(clearTimeout);
  }, []);

  function later(fn: () => void, ms: number) {
    timersRef.current.push(setTimeout(fn, ms));
  }

  function insertCoin() {
    if (phase !== 'idle') return;
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (reducedMotion) {
      setCredits((c) => (c + 1) % 100);
      setPhase('credit');
      playCoinSound(0, 0.1);
      later(() => {
        setPhase('idle');
        onClick();
      }, 260);
      return;
    }

    setPhase('toss');
    const total = TOSS_MS + SEAT_MS + SINK_MS;
    const creditAt = total + 140;
    playCoinSound(TOSS_MS / 1000, creditAt / 1000);

    const coin = coinRef.current;
    if (coin && typeof coin.animate === 'function') {
      // Flight: a parabola from the lower left into the slot, flipping end over end
      const steps = 12;
      const flight: Keyframe[] = Array.from({ length: steps + 1 }, (_, i) => {
        const p = i / steps;
        const x = -96 * (1 - p);
        const y = 46 * (1 - p) - 4 * 80 * p * (1 - p);
        const scale = 1.3 - 0.3 * p;
        return {
          transform: `perspective(320px) translate(${x}px, ${y}px) scale(${scale}) rotateX(${720 * p}deg) rotateY(0deg)`,
          opacity: i === 0 ? 0 : 1,
          offset: (p * TOSS_MS) / total,
        };
      });
      coin.animate(
        [
          ...flight,
          // Seat: turn edge-on to line up with the vertical slot
          {
            transform: 'perspective(320px) translate(0px, 0px) scale(0.95) rotateX(720deg) rotateY(84deg)',
            opacity: 1,
            offset: (TOSS_MS + SEAT_MS) / total,
          },
          // Sink: pushed in through the slot
          {
            transform: 'perspective(320px) translate(0px, 2px) scale(0.5) rotateX(720deg) rotateY(89deg)',
            opacity: 0,
            offset: 1,
          },
        ],
        { duration: total, easing: 'linear' },
      );
    }

    later(() => {
      setCredits((c) => (c + 1) % 100);
      setPhase('credit');
    }, creditAt);
    later(() => {
      setPhase('idle');
      onClick();
    }, creditAt + CREDIT_HOLD_MS);
  }

  const [creditLine, unlockLine] = t.submit.coinAccepted.split(' · ');
  const creditText = String(credits).padStart(2, '0');

  return (
    <button
      type="button"
      onClick={insertCoin}
      aria-disabled={phase !== 'idle'}
      aria-label={t.submit.insertCoinTitle}
      className={`group pointer-events-auto cursor-pointer select-none focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#E51919] ${
        className ?? 'fixed right-3 bottom-0 z-20 sm:right-5'
      }`}
    >
      <span className="sr-only" aria-live="polite">
        {phase === 'credit' ? t.submit.coinAccepted : ''}
      </span>

      {/* Chrome trim around the whole cabinet */}
      <div className="rounded-t-[10px] bg-[linear-gradient(135deg,#f4f4f4_0%,#9a9a9a_22%,#e9e9e9_45%,#6a6a6a_70%,#cfcfcf_100%)] p-[2px] shadow-[0_14px_28px_rgba(0,0,0,0.38),0_2px_4px_rgba(0,0,0,0.3)] transition-transform duration-200 ease-out group-hover:-translate-y-0.5">
        <div
          className="relative w-[150px] rounded-t-[8px] bg-[#141414] px-2.5 pt-2.5 pb-2 text-left shadow-[inset_0_1px_0_rgba(255,255,255,0.12),inset_0_-8px_14px_rgba(0,0,0,0.6)]"
          style={{ backgroundImage: `${STEEL_TEXTURE}, linear-gradient(180deg,#262626 0%,#111 55%,#0a0a0a 100%)` }}
        >
          <Screw className="top-[3px] left-[3px]" angle={20} />
          <Screw className="top-[3px] right-[3px]" angle={-35} />
          <Screw className="bottom-[3px] left-[3px]" angle={65} />
          <Screw className="right-[3px] bottom-[3px]" angle={5} />

          {/* CRT marquee */}
          <div className="rounded-[7px] bg-[linear-gradient(180deg,#3a3a3a,#0d0d0d)] p-[3px] shadow-[inset_0_1px_2px_rgba(0,0,0,0.9)]">
            <div className="rr-crt relative flex h-[62px] items-center justify-center gap-2 overflow-hidden rounded-[10px/14px] bg-[radial-gradient(ellipse_at_center,#2a0606_0%,#140202_70%,#080000_100%)] px-2">
              <span className="rr-crt-flicker shrink-0">
                <PixelMic />
              </span>
              <span
                style={{ fontFamily: 'var(--font-pixel)' }}
                className="block text-[8px] leading-[1.25] text-[#ff3030] uppercase [text-shadow:0_0_6px_rgba(255,40,40,0.9),0_0_14px_rgba(255,40,40,0.45)]"
              >
                {phase === 'credit' ? (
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

          {/* Coin door */}
          <div className="mt-2.5 flex items-stretch gap-2 rounded-[3px] border border-black/70 bg-[linear-gradient(180deg,#1d1d1d,#0f0f0f)] p-2 shadow-[inset_0_1px_0_rgba(255,255,255,0.07)]">
            {/* Coin mech: chrome bezel, backlit price insert, slot */}
            <div className="relative flex w-[46px] shrink-0 flex-col items-center rounded-[4px] bg-[linear-gradient(160deg,#fafafa_0%,#a5a5a5_30%,#e3e3e3_55%,#7c7c7c_80%,#c9c9c9_100%)] p-[3px] shadow-[0_2px_3px_rgba(0,0,0,0.7)]">
              <div
                className={`relative flex h-[58px] w-full flex-col items-center justify-between overflow-hidden rounded-[2px] px-1 pt-1 pb-1.5 transition-[background-color,box-shadow] duration-200 ${
                  phase === 'credit'
                    ? 'bg-[#ff3b2a] shadow-[0_0_14px_rgba(255,59,42,0.95),inset_0_0_6px_rgba(255,255,255,0.6)]'
                    : 'bg-[#b3170f] shadow-[inset_0_0_8px_rgba(0,0,0,0.55)] group-hover:bg-[#d8241a] group-hover:shadow-[0_0_10px_rgba(229,25,25,0.7),inset_0_0_6px_rgba(0,0,0,0.3)]'
                }`}
              >
                <span
                  style={{ fontFamily: 'var(--font-pixel)' }}
                  className="text-[7px] leading-none text-[#ffe1dc] [text-shadow:0_0_3px_rgba(255,255,255,0.6)]"
                >
                  ¥1
                </span>
                {/* The slot */}
                <span className="relative h-[26px] w-[5px] rounded-[1px] bg-[#050505] shadow-[inset_1px_0_2px_rgba(0,0,0,1),inset_-1px_0_1px_rgba(255,255,255,0.15),0_0_0_1px_rgba(0,0,0,0.5)]" />
                <span style={{ fontFamily: 'var(--font-pixel)' }} className="text-[6px] leading-none text-[#ffe1dc]/90">
                  1 CR
                </span>
              </div>
              {/* The coin, tossed in toward the slot */}
              <span
                ref={coinRef}
                aria-hidden="true"
                className="pointer-events-none absolute top-[calc(50%-11px)] left-[calc(50%-11px)] z-10 h-[22px] w-[22px] opacity-0 drop-shadow-[0_3px_3px_rgba(0,0,0,0.45)]"
              >
                <CoinFace />
              </span>
            </div>

            {/* Credit counter + coin return */}
            <div className="flex min-w-0 flex-1 flex-col justify-between">
              <div className="rounded-[2px] border border-black bg-[#120403] px-1.5 py-1 shadow-[inset_0_1px_4px_rgba(0,0,0,0.9)]">
                <span style={{ fontFamily: 'var(--font-pixel)' }} className="block text-[6px] leading-none text-[#ff3b2a]/70">
                  CREDIT
                </span>
                <span className="mt-1 flex justify-end">
                  <SevenSegment value={creditText} />
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <span
                  aria-hidden="true"
                  className="h-[18px] w-[18px] shrink-0 rounded-full bg-[radial-gradient(circle_at_35%_30%,#fafafa,#9c9c9c_45%,#3d3d3d_100%)] p-[3px] shadow-[0_1px_2px_rgba(0,0,0,0.8)]"
                >
                  <span className="block h-full w-full rounded-full bg-[radial-gradient(circle_at_40%_35%,#3a3a3a,#0b0b0b)] shadow-[inset_0_1px_2px_rgba(0,0,0,0.9)] transition-transform group-active:scale-90" />
                </span>
                <span className="text-[10px] leading-none font-medium text-[#cfcfcf]">退币</span>
              </div>
            </div>
          </div>

          {/* Kick plate */}
          <div
            className="mt-2 h-[5px] rounded-[1px] bg-[repeating-linear-gradient(90deg,#2b2b2b_0_2px,#141414_2px_4px)] opacity-80"
            aria-hidden="true"
          />
        </div>
      </div>
    </button>
  );
}
