'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { Locale, Messages } from '@/lib/i18n';
import { LumioLogo } from '../brand/LumioLogo';
import { SiteFooter } from '../site/SiteFooter';
import { BurnReveal } from '../three/BurnReveal';
import { HeroScene, type HeroPhase } from '../three/HeroScene';
import { OilSlick } from '../three/OilSlick';
import { RollText } from '../ui/RollText';
import { Starfield } from './Starfield';

export type EntryAction = 'map' | 'shows' | 'cities' | 'submit';

/** A show in the phone landing's "coming up" row. */
export interface EntryShow {
  slug: string;
  title: string;
  thumbUrl: string;
  dateLabel: string;
}

interface EntrySequenceProps {
  /** `intro` plays the black loader first; `landing` jumps straight to the hero. */
  startAt: 'intro' | 'landing';
  locale: Locale;
  onSelectLocale: (locale: Locale) => void;
  t: Messages;
  /** Poster URLs for the burn-reveal wall (same-origin only). */
  posters: string[];
  /** `map`: called once the exit wipe has finished. Other pages: straight away. */
  onEnter: (action: EntryAction, showSlug?: string) => void;
  /** Phones: the next few shows, filling the space under the mic. */
  upcoming?: EntryShow[];
}

type Stage = 'intro' | 'landing' | 'leaving';
type IntroStep = 'boot' | 'pin' | 'drop';

const INTRO_PIN_AT = 700;
const INTRO_DROP_AT = 3000;
const INTRO_END_AT = 5300;
const EXIT_WIPE_MS = 1150;

function playMicThump() {
  try {
    const ctx = new window.AudioContext();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(140, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(48, ctx.currentTime + 0.18);
    gain.gain.setValueAtTime(0.16, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.3);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.32);
    setTimeout(() => void ctx.close(), 400);
  } catch {
    // Audio is a bonus; ignore autoplay restrictions.
  }
}

/**
 * Full-screen entry experience in front of the map:
 * black intro loader (spinning chrome pin → warp streaks + mic drop) with a
 * Skip button, then a paper landing hero with the swinging 3D mic, a spread
 * menu whose hover burns through to a wall of gig posters, and an exit wipe
 * that yanks the mic up and reveals the live map underneath.
 */
export function EntrySequence({
  startAt,
  locale,
  onSelectLocale,
  t,
  posters,
  onEnter,
  upcoming = [],
}: EntrySequenceProps) {
  const [stage, setStage] = useState<Stage>(startAt === 'intro' ? 'intro' : 'landing');
  const [introStep, setIntroStep] = useState<IntroStep>(startAt === 'intro' ? 'boot' : 'drop');
  const [showSkip, setShowSkip] = useState(false);
  const [hoveredNav, setHoveredNav] = useState<number | null>(null);
  const [micTapped, setMicTapped] = useState(false);
  const leavingRef = useRef(false);
  const timersRef = useRef<ReturnType<typeof setTimeout>[]>([]);
  const rootRef = useRef<HTMLDivElement | null>(null);

  const later = useCallback((fn: () => void, ms: number) => {
    timersRef.current.push(setTimeout(fn, ms));
  }, []);

  useEffect(() => {
    const timers = timersRef.current;
    return () => timers.forEach(clearTimeout);
  }, []);

  // Intro timeline
  useEffect(() => {
    if (startAt !== 'intro') return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const scale = reduced ? 0.35 : 1;
    later(() => setIntroStep((s) => (s === 'boot' ? 'pin' : s)), INTRO_PIN_AT * scale);
    later(() => setShowSkip(true), 1200 * scale);
    later(() => setIntroStep('drop'), INTRO_DROP_AT * scale);
    later(() => setStage((s) => (s === 'intro' ? 'landing' : s)), INTRO_END_AT * scale);
  }, [startAt, later]);

  // Move focus into the dialog so keyboard users start inside it
  useEffect(() => {
    rootRef.current?.focus({ preventScroll: true });
  }, []);

  const skipIntro = useCallback(() => {
    setIntroStep('drop');
    setStage((s) => (s === 'intro' ? 'landing' : s));
  }, []);

  const leave = useCallback(
    (action: EntryAction, showSlug?: string) => {
      if (leavingRef.current) return;
      leavingRef.current = true;
      // Shows, cities and submit are their own pages: go straight there, with
      // the landing still on screen, instead of wiping away to the map first
      if (action !== 'map') {
        onEnter(action);
        return;
      }
      setIntroStep('drop');
      setStage('leaving');
      setHoveredNav(null);
      const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      later(() => onEnter(action, showSlug), reduced ? 60 : EXIT_WIPE_MS);
    },
    [later, onEnter],
  );

  // Keyboard: Escape / Enter skip the intro, then enter the map
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key !== 'Escape') return;
      if (stage === 'intro') skipIntro();
      else if (stage === 'landing') leave('map');
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [stage, skipIntro, leave]);

  const heroPhase: HeroPhase =
    stage === 'leaving' ? 'exit' : stage === 'landing' ? 'hang' : introStep === 'drop' ? 'drop' : 'pin';

  const navItems: { label: string; action: EntryAction }[] = [
    { label: t.landing.navMap, action: 'map' },
    { label: t.landing.navShows, action: 'shows' },
    { label: t.landing.navCities, action: 'cities' },
    { label: t.landing.navSubmit, action: 'submit' },
  ];

  const onLanding = stage !== 'intro';

  return (
    <div
      ref={rootRef}
      role="dialog"
      aria-modal="true"
      aria-label="LUMIO"
      tabIndex={-1}
      data-stage={stage}
      data-wall={hoveredNav !== null && stage === 'landing' ? 'on' : 'off'}
      className={`lumio-entry rr-cursor fixed inset-0 z-[60] overflow-hidden outline-none select-none ${
        stage === 'leaving' ? 'rr-entry-out' : ''
      }`}
    >
      {/* 0 — Paper */}
      <div className="rr-paper absolute inset-0" aria-hidden="true" />
      <div className="rr-grain rr-grain-strong" aria-hidden="true" />

      {/* 1 — Oil spilled on the paper wherever the pointer moves */}
      {onLanding && <OilSlick className="absolute inset-0 z-[1]" />}

      {/* 1 — Burn-through poster wall (menu hover) */}
      {onLanding && <BurnReveal activeIndex={hoveredNav} posters={posters} className="absolute inset-0 z-[1]" />}

      {/* 2 — Black intro screen, wiped away when the landing appears */}
      <div
        className={`absolute inset-0 z-[2] bg-[#050505] ${onLanding ? 'rr-intro-out' : ''}`}
        aria-hidden="true"
      >
        <Starfield
          mode={introStep === 'drop' ? 'streaks' : 'stars'}
          className={`absolute inset-0 h-full w-full transition-opacity duration-700 ${
            introStep === 'boot' ? 'opacity-0' : 'opacity-100'
          }`}
        />
      </div>

      {/* 3 — WebGL chrome mic + pin */}
      <HeroScene
        phase={heroPhase}
        onMicTap={() => {
          setMicTapped(true);
          playMicThump();
        }}
        className={`absolute inset-0 z-[3] transition-opacity duration-700 ${
          introStep === 'boot' ? 'opacity-0' : 'opacity-100'
        }`}
      />

      {/* 4 — Landing UI */}
      {onLanding && (
        <div className="rr-landing-ui pointer-events-none absolute inset-0 z-[4] text-[#161616]">
          {/* Header */}
          <header className="absolute inset-x-0 top-0 flex items-start justify-between p-3 pt-[max(12px,env(safe-area-inset-top))] sm:p-5 sm:pt-[max(20px,env(safe-area-inset-top))]">
            <div className="flex items-start gap-10 lg:gap-24">
              <span className="rr-rise -mt-1 -ml-1 block" style={{ animationDelay: '80ms' }}>
                <LumioLogo className="h-10 w-auto sm:h-12" />
              </span>
              <p className="rr-rise hidden text-[14px] leading-[1.15] font-medium sm:block" style={{ animationDelay: '160ms' }}>
                {t.landing.taglineTop}
                <br />
                {t.landing.taglineBottom}
              </p>
            </div>

            <div className="pointer-events-auto flex items-center gap-4 sm:gap-6">
              <div className="rr-rise flex items-center gap-1.5 text-[14px] font-medium" style={{ animationDelay: '200ms' }}>
                {(['zh', 'en'] as const).map((lng, i) => (
                  <span key={lng} className="flex items-center gap-1.5">
                    {i > 0 && <span className="opacity-35">/</span>}
                    <button
                      type="button"
                      onClick={() => onSelectLocale(lng)}
                      aria-pressed={locale === lng}
                      className={`group cursor-pointer ${locale === lng ? '' : 'opacity-45 hover:opacity-100'}`}
                    >
                      <RollText>{lng === 'zh' ? '中' : 'EN'}</RollText>
                    </button>
                  </span>
                ))}
              </div>
              <button
                type="button"
                onClick={() => leave('map')}
                className="rr-rise rr-btn group cursor-pointer border border-current px-2.5 py-1 text-[14px] font-medium"
                style={{ animationDelay: '240ms' }}
              >
                <RollText>{t.landing.enterMap}</RollText>
              </button>
            </div>
          </header>

          {/* Menu: spread across the middle on desktop, a black block on mobile */}
          <nav
            aria-label="LUMIO"
            className="pointer-events-auto absolute top-[64px] left-3 flex flex-col bg-[#161616] px-2 py-2 sm:top-1/2 sm:right-0 sm:left-0 sm:-translate-y-1/2 sm:flex-row sm:justify-between sm:bg-transparent sm:px-5 sm:py-0"
          >
            {navItems.map((item, i) => (
              <button
                key={item.action}
                type="button"
                onMouseEnter={() => setHoveredNav(i)}
                onMouseLeave={() => setHoveredNav((h) => (h === i ? null : h))}
                onFocus={() => setHoveredNav(i)}
                onBlur={() => setHoveredNav((h) => (h === i ? null : h))}
                onClick={() => leave(item.action)}
                className="rr-rise rr-nav-item group relative cursor-pointer px-1 py-0.5 text-left text-[16px] leading-tight font-medium text-[#efefef] uppercase sm:text-[20px] sm:text-[#161616]"
                style={{ animationDelay: `${300 + i * 70}ms` }}
              >
                <span className="relative z-[1]">
                  <RollText>{item.label}</RollText>
                </span>
              </button>
            ))}
          </nav>

          {/* Tap-the-mic hint */}
          {!micTapped && stage === 'landing' && (
            <p
              className="rr-hint absolute top-[calc(50%+56px)] left-[calc(50%+150px)] hidden font-mono text-[11px] uppercase opacity-55 lg:block"
              aria-hidden="true"
            >
              ← {t.landing.micHint}
            </p>
          )}

          {/* Bottom-left copy */}
          <div className="absolute inset-x-3 bottom-[calc(56px+env(safe-area-inset-bottom))] flex flex-col-reverse gap-3 sm:inset-x-5 sm:bottom-[calc(60px+env(safe-area-inset-bottom))] sm:flex-row sm:items-end sm:gap-0">
            <p
              className="rr-rise text-[14px] leading-[1.15] font-medium sm:w-[18vw] sm:max-w-[240px]"
              style={{ animationDelay: '420ms' }}
            >
              {t.landing.regionTop}
              <br />
              {t.landing.regionBottom}
            </p>
            <h1 className="max-w-[92vw] text-[clamp(36px,11.5vw,52px)] leading-[0.92] font-medium tracking-[-0.03em] sm:max-w-[60vw] sm:text-[clamp(40px,calc(2.6vw+2.8vh),84px)]">
              <span className="-mt-[0.14em] block overflow-hidden pt-[0.14em] pb-[0.08em]">
                <span className="rr-line block" style={{ animationDelay: '360ms' }}>
                  ① {t.landing.headlineTop}
                </span>
              </span>
              <span className="-mt-[0.14em] block overflow-hidden pt-[0.14em] pb-[0.08em]">
                <span className="rr-line block" style={{ animationDelay: '440ms' }}>
                  {t.landing.headlineBottom}
                </span>
              </span>
            </h1>
            {upcoming.length > 0 && (
              <div className="rr-rise mb-3 sm:hidden [@media(max-height:700px)]:hidden" style={{ animationDelay: '520ms' }}>
                <p className="text-[13px] font-medium">{t.pages.upNext}</p>
                <ul className="mt-2 grid grid-cols-4 gap-2">
                  {upcoming.slice(0, 4).map((show) => (
                    <li key={show.slug} className="min-w-0">
                      <button
                        type="button"
                        onClick={() => leave('map', show.slug)}
                        aria-label={`${show.dateLabel} ${show.title}`}
                        className="rr-press pointer-events-auto block w-full cursor-pointer text-left"
                      >
                        <span className="block aspect-[4/5] overflow-hidden bg-[#161616]">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={show.thumbUrl}
                            alt=""
                            fetchPriority="high"
                            decoding="async"
                            className="h-full w-full object-cover"
                          />
                        </span>
                        <span className="mt-1 block truncate text-[12px] font-medium text-[#E51919] tabular-nums">
                          {show.dateLabel}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          {/* Legal footer */}
          <div
            className="rr-rise pointer-events-auto absolute inset-x-3 bottom-0 border-t border-current pt-3 pb-[max(12px,env(safe-area-inset-bottom))] sm:inset-x-5"
            style={{ animationDelay: '560ms' }}
          >
            <SiteFooter locale={locale} variant="bar" />
          </div>
        </div>
      )}

      {/* 5 — Intro UI */}
      {stage === 'intro' && (
        <div className="absolute inset-0 z-[5] text-[#efefef]">
          <LumioLogo
            className={`absolute left-1/2 -translate-x-1/2 transition-all duration-700 ease-[cubic-bezier(0.7,0,0.2,1)] ${
              introStep === 'drop'
                ? 'top-4 h-10 -translate-y-0 sm:top-5 sm:h-12'
                : 'top-1/2 h-[min(22vw,150px)] -translate-y-1/2'
            } ${introStep === 'boot' ? 'opacity-0' : 'opacity-100'}`}
          />
          <div className="absolute inset-x-0 bottom-5 flex justify-center">
            {showSkip ? (
              <button
                type="button"
                onClick={skipIntro}
                className="rr-btn rr-btn-light group cursor-pointer border border-[#efefef] px-2.5 py-1 text-[14px] font-medium"
              >
                <RollText>{t.landing.skip}</RollText>
              </button>
            ) : (
              <span className="rr-blink font-mono text-[11px] tracking-[0.08em] text-[#efefef]/70">
                {t.landing.loading}
              </span>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
