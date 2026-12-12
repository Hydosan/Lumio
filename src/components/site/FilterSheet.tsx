'use client';

import { SlidersHorizontal, X } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';

/**
 * Phones: the filter rows live in a bottom sheet behind one button, with the
 * active filters as chips beside it. Tablets and up: rows show inline.
 */
export function FilterSheet({
  label,
  activeCount,
  resultsLabel,
  summary,
  children,
}: {
  label: string;
  activeCount: number;
  resultsLabel: string;
  summary: ReactNode;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <>
      <div className="mt-3 flex items-center gap-2 sm:hidden">
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-expanded={open}
          className="rr-press inline-flex h-9 shrink-0 cursor-pointer items-center gap-1.5 border border-[#161616] bg-[#161616] px-3 text-[14px] font-medium text-[#efefef]"
        >
          <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
          {label}
          {activeCount > 0 && <span className="text-[#E51919] tabular-nums">{activeCount}</span>}
        </button>
        <div className="flex min-w-0 flex-1 gap-1.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {summary}
        </div>
      </div>

      <div
        aria-hidden="true"
        onClick={() => setOpen(false)}
        className={`fixed inset-0 z-50 bg-[#161616]/35 transition-opacity duration-200 sm:hidden ${
          open ? 'opacity-100' : 'pointer-events-none opacity-0'
        }`}
      />
      <div
        role={open ? 'dialog' : undefined}
        aria-modal={open ? true : undefined}
        aria-label={label}
        data-open={open ? 'true' : 'false'}
        className={`max-sm:fixed max-sm:inset-x-0 max-sm:bottom-0 max-sm:z-[51] max-sm:flex max-sm:max-h-[82dvh] max-sm:flex-col max-sm:border-t max-sm:border-[#161616] max-sm:bg-[var(--rr-paper)] max-sm:transition-[transform,visibility] max-sm:duration-300 max-sm:ease-[cubic-bezier(0.22,0.9,0.24,1)] ${
          open ? 'max-sm:visible max-sm:translate-y-0' : 'max-sm:invisible max-sm:translate-y-full'
        }`}
      >
        <div className="flex shrink-0 items-center justify-between px-3 pt-2 pb-1 sm:hidden">
          <span aria-hidden="true" className="absolute top-1.5 left-1/2 h-1 w-9 -translate-x-1/2 bg-[#161616]/30" />
          <span className="pt-2 text-[22px] leading-none font-medium tracking-[-0.02em]">{label}</span>
          <button
            type="button"
            onClick={() => setOpen(false)}
            aria-label="×"
            className="mt-1 inline-flex h-8 w-8 cursor-pointer items-center justify-center border border-[#161616]/25"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 sm:overflow-visible sm:px-0">{children}</div>
        <div className="shrink-0 border-t border-[#161616] px-3 pt-3 pb-[max(12px,env(safe-area-inset-bottom))] sm:hidden">
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="rr-press inline-flex h-11 w-full cursor-pointer items-center justify-center bg-[#161616] text-[15px] font-medium text-[#efefef]"
          >
            {resultsLabel}
          </button>
        </div>
      </div>
    </>
  );
}
