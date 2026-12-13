'use client';

import { useEffect, useRef, useState } from 'react';

interface JumpGroup {
  id: string;
  label: string;
  count: number;
}

/**
 * Sticky row of date chips above a long show list: tap one to jump to that
 * group; the chip of the group on screen stays highlighted while scrolling.
 */
export function GroupJumpStrip({ groups, label }: { groups: JumpGroup[]; label: string }) {
  const [active, setActive] = useState(groups[0]?.id ?? '');
  const stripRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const sections = groups
      .map((g) => document.getElementById(g.id))
      .filter((el): el is HTMLElement => Boolean(el));
    if (sections.length === 0) return;
    // The group whose top has most recently passed under the sticky header
    const update = () => {
      const line = 140;
      let current = sections[0].id;
      for (const el of sections) {
        if (el.getBoundingClientRect().top - line <= 0) current = el.id;
      }
      setActive((prev) => (prev === current ? prev : current));
    };
    let frame = 0;
    const onScroll = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(update);
    };
    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('scroll', onScroll);
    };
  }, [groups]);

  // Keep the active chip in view inside the strip
  useEffect(() => {
    const chip = stripRef.current?.querySelector<HTMLElement>(`[data-group="${active}"]`);
    const strip = stripRef.current;
    if (!chip || !strip) return;
    const left = chip.offsetLeft - strip.clientWidth / 2 + chip.clientWidth / 2;
    strip.scrollTo({ left, behavior: 'smooth' });
  }, [active]);

  if (groups.length < 2) return null;

  return (
    <nav
      aria-label={label}
      className="sticky top-14 z-30 -mx-3 border-b border-[#161616] bg-[var(--rr-paper)] px-3 sm:top-16 sm:-mx-5 sm:px-5"
    >
      <div ref={stripRef} className="flex gap-1.5 overflow-x-auto py-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {groups.map((g) => {
          const on = g.id === active;
          return (
            <a
              key={g.id}
              href={`#${g.id}`}
              data-group={g.id}
              aria-current={on ? 'location' : undefined}
              onClick={(e) => {
                const target = document.getElementById(g.id);
                if (!target) return;
                e.preventDefault();
                const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
                target.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
                history.replaceState(null, '', `#${g.id}`);
                setActive(g.id);
              }}
              className={`inline-flex h-9 shrink-0 items-center gap-1.5 border px-3 text-[14px] font-medium whitespace-nowrap ${
                on
                  ? 'border-[#161616] bg-[#161616] text-[#EFEFEF]'
                  : 'border-[#161616]/25 hover:border-[#161616]'
              }`}
            >
              {g.label}
              <span className={`text-[12px] tabular-nums ${on ? 'opacity-70' : 'text-[#161616]/45'}`}>{g.count}</span>
            </a>
          );
        })}
      </div>
    </nav>
  );
}
