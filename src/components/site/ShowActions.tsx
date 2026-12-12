'use client';

import { CalendarPlus, Heart, Share2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { buildShowIcs } from '@/lib/calendar';
import { useSavedShows } from '@/lib/client/saved-shows';
import { haptic } from '@/lib/client/haptics';
import { getMessages, type Locale } from '@/lib/i18n';

export interface ShowActionTarget {
  slug: string;
  title: string;
  startTime: string;
  endTime: string | null;
  venueName: string;
  cityZh: string;
  address: string | null;
}

function showUrl(slug: string, locale: Locale): string {
  const base = typeof window !== 'undefined' ? window.location.origin : '';
  return `${base}/shows/${encodeURIComponent(slug)}${locale === 'en' ? '?lang=en' : ''}`;
}

/** Share, "want to go" and add-to-calendar for one show. */
export function ShowActions({
  show,
  locale,
  compact = false,
  className = '',
}: {
  show: ShowActionTarget;
  locale: Locale;
  compact?: boolean;
  className?: string;
}) {
  const t = getMessages(locale);
  const { isSaved, toggle } = useSavedShows();
  const saved = isSaved(show.slug);
  const [note, setNote] = useState<string | null>(null);

  useEffect(() => {
    if (!note) return;
    const timer = setTimeout(() => setNote(null), 1800);
    return () => clearTimeout(timer);
  }, [note]);

  async function share() {
    const url = showUrl(show.slug, locale);
    const nav = navigator as Navigator & { share?: (data: ShareData) => Promise<void> };
    if (nav.share) {
      try {
        await nav.share({ title: show.title, text: `${show.title} · ${show.cityZh} ${show.venueName}`, url });
        return;
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') return;
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      setNote(t.pages.linkCopied);
    } catch {
      window.prompt(t.pages.share, url);
    }
  }

  function addToCalendar() {
    const ics = buildShowIcs({ ...show, url: showUrl(show.slug, locale) });
    const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
    const href = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = href;
    a.download = `${show.slug}.ics`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(href), 4000);
  }

  const btn = `rr-press inline-flex cursor-pointer items-center justify-center gap-1.5 border font-medium transition-colors ${
    compact ? 'h-8 px-2 text-[13px]' : 'h-10 px-3 text-[14px]'
  }`;

  return (
    <div className={`relative flex flex-wrap items-center gap-1.5 ${className}`}>
      <button
        type="button"
        onClick={() => {
          toggle(show.slug);
          haptic(saved ? 6 : 14);
        }}
        aria-pressed={saved}
        className={`${btn} ${
          saved
            ? 'border-[#E51919] bg-[#E51919] text-[#efefef]'
            : 'border-[#161616] hover:border-[#E51919] hover:text-[#E51919]'
        }`}
      >
        <Heart className={`h-3.5 w-3.5 ${saved ? 'fill-current' : ''}`} aria-hidden="true" />
        {saved ? t.pages.saved : t.pages.save}
      </button>
      <button type="button" onClick={share} className={`${btn} border-[#161616] hover:border-[#E51919] hover:text-[#E51919]`}>
        <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
        {t.pages.share}
      </button>
      <button
        type="button"
        onClick={addToCalendar}
        className={`${btn} border-[#161616] hover:border-[#E51919] hover:text-[#E51919]`}
      >
        <CalendarPlus className="h-3.5 w-3.5" aria-hidden="true" />
        {t.pages.addToCalendar}
      </button>
      <span role="status" aria-live="polite" className={`text-[13px] font-medium text-[#E51919] ${note ? '' : 'sr-only'}`}>
        {note ?? ''}
      </span>
    </div>
  );
}
