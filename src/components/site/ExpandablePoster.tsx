'use client';

import { Maximize2, X } from 'lucide-react';
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { getMessages, type Locale } from '@/lib/i18n';
import { DEFAULT_POSTER_URL, getDisplayPosterUrl } from '@/lib/posters/proxy';

interface ExpandablePosterProps {
  posterUrl: string | null;
  title: string;
  locale: Locale;
  /** The poster as shown on the page; tapping it opens the viewer. */
  children: ReactNode;
  className?: string;
}

const ZOOM = 2.4;

/**
 * Wraps a poster so a tap opens it full screen, large enough to read the small
 * print. In the viewer a tap zooms in on that spot (drag to pan), another tap
 * zooms back out; Escape, the close button or a tap outside closes it.
 */
export function ExpandablePoster({ posterUrl, title, locale, children, className }: ExpandablePosterProps) {
  const t = getMessages(locale);
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement | null>(null);

  const close = useCallback(() => {
    setOpen(false);
    triggerRef.current?.focus({ preventScroll: true });
  }, []);

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen(true)}
        aria-label={`${t.pages.expandPoster}: ${title}`}
        className={`group/expand relative block w-full cursor-zoom-in text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E51919] ${className ?? ''}`}
      >
        {children}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute right-2.5 bottom-2.5 z-30 inline-flex h-8 w-8 items-center justify-center border border-[#efefef]/60 bg-[#161616]/85 text-[#efefef] transition-colors group-hover/expand:bg-[#E51919]"
        >
          <Maximize2 className="h-4 w-4" />
        </span>
      </button>
      {open && <PosterViewer posterUrl={posterUrl} title={title} locale={locale} onClose={close} />}
    </>
  );
}

function PosterViewer({
  posterUrl,
  title,
  locale,
  onClose,
}: {
  posterUrl: string | null;
  title: string;
  locale: Locale;
  onClose: () => void;
}) {
  const t = getMessages(locale);
  // The 720px copy is usually cached already: show it at once, swap in the
  // sharper 1080px copy when it arrives
  const preview = getDisplayPosterUrl(posterUrl, 720) ?? DEFAULT_POSTER_URL;
  const full = getDisplayPosterUrl(posterUrl, 1080) ?? DEFAULT_POSTER_URL;
  const [src, setSrc] = useState(preview);
  const [zoom, setZoom] = useState<{ width: number; fx: number; fy: number; px: number; py: number } | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const closeRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (full === preview) return;
    const img = new Image();
    img.onload = () => setSrc(full);
    img.src = full;
    return () => {
      img.onload = null;
    };
  }, [full, preview]);

  // Lock page scroll, focus the close button, close on Escape
  useEffect(() => {
    const root = document.documentElement;
    const prevOverflow = root.style.overflow;
    root.style.overflow = 'hidden';
    closeRef.current?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        // Only the viewer closes, not the map's show detail behind it
        e.stopImmediatePropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => {
      root.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKey, true);
    };
  }, [onClose]);

  // After zooming in, scroll so the tapped spot stays under the finger
  useLayoutEffect(() => {
    const box = scrollRef.current;
    const img = imgRef.current;
    if (!zoom || !box || !img) return;
    const rect = img.getBoundingClientRect();
    const boxRect = box.getBoundingClientRect();
    box.scrollLeft += rect.left - boxRect.left + zoom.fx * rect.width - zoom.px;
    box.scrollTop += rect.top - boxRect.top + zoom.fy * rect.height - zoom.py;
  }, [zoom]);

  function toggleZoom(e: React.MouseEvent<HTMLImageElement>) {
    e.stopPropagation();
    if (zoom) {
      setZoom(null);
      return;
    }
    const img = e.currentTarget;
    const rect = img.getBoundingClientRect();
    const boxRect = scrollRef.current?.getBoundingClientRect() ?? rect;
    setZoom({
      width: rect.width * ZOOM,
      fx: (e.clientX - rect.left) / rect.width,
      fy: (e.clientY - rect.top) / rect.height,
      px: e.clientX - boxRect.left,
      py: e.clientY - boxRect.top,
    });
  }

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className="rr-viewer-in fixed inset-0 z-[90] flex flex-col bg-[#161616]/95 text-[#efefef]"
    >
      <div className="flex shrink-0 items-center justify-between gap-3 px-3 pt-[max(12px,env(safe-area-inset-top))] pb-3 sm:px-5">
        <p className="min-w-0 truncate text-[14px] font-medium">{title}</p>
        <div className="flex shrink-0 items-center gap-3">
          <span className="hidden text-[12px] text-[#efefef]/55 sm:inline">{t.pages.zoomPoster}</span>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            aria-label={t.pages.closePoster}
            className="inline-flex h-10 w-10 cursor-pointer items-center justify-center border border-[#efefef] transition-colors hover:bg-[#efefef] hover:text-[#161616] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E51919]"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>
      </div>
      <div
        ref={scrollRef}
        onClick={onClose}
        className={`min-h-0 flex-1 overscroll-contain ${zoom ? 'overflow-auto' : 'overflow-hidden'}`}
      >
        <div
          className={`flex min-h-full min-w-full items-center justify-center ${
            zoom ? 'w-max p-0' : 'h-full px-3 pb-[max(12px,env(safe-area-inset-bottom))] sm:px-5'
          }`}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            ref={imgRef}
            src={src}
            alt={title}
            onClick={toggleZoom}
            draggable={false}
            style={zoom ? { width: zoom.width, maxWidth: 'none' } : undefined}
            className={`block select-none ${zoom ? 'h-auto cursor-zoom-out' : 'max-h-full max-w-full cursor-zoom-in object-contain'}`}
          />
        </div>
      </div>
    </div>,
    document.body,
  );
}
