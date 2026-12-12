'use client';

import { CheckCircle2, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { EventType, SourcePlatform } from '@/db/schema';
import { CHINA_CITIES } from '@/lib/cities';
import type { VenueSearchItem } from '@/lib/events/types';
import type { Locale, Messages } from '@/lib/i18n';
import { CalendarPicker } from '../ui/CalendarPicker';

interface SubmitEventModalProps {
  open: boolean;
  onClose: () => void;
  defaultCity: string;
  locale: Locale;
  t: Messages;
  /** `modal` (default) floats over the page; `page` sits in the /submit page. */
  variant?: 'modal' | 'page';
}

const UNDERLINE_INPUT =
  'h-10 w-full rounded-none border-b border-[var(--surface-border-subtle)] bg-transparent text-[15px] sm:h-9 sm:text-[13px] text-[var(--surface-ink)] placeholder:text-[var(--surface-ink)]/40 focus:border-[var(--surface-border)] focus:outline-none';

export function SubmitEventModal({
  open,
  onClose,
  defaultCity,
  locale,
  t,
  variant = 'modal',
}: SubmitEventModalProps) {
  const isPage = variant === 'page';
  const [title, setTitle] = useState('');
  const [artistsRaw, setArtistsRaw] = useState('');
  const [eventType, setEventType] = useState<EventType>('livehouse');
  const [cityOverride, setCityOverride] = useState<string | null>(null);
  const cityZh = cityOverride ?? (defaultCity !== 'all' ? defaultCity : '成都');
  const [venueName, setVenueName] = useState('');
  const [address, setAddress] = useState('');
  const [startTimeLocal, setStartTimeLocal] = useState('');
  const [priceMin, setPriceMin] = useState('');
  const [priceMax, setPriceMax] = useState('');
  const [sourcePlatform, setSourcePlatform] = useState<SourcePlatform>('damai');
  const [ticketUrl, setTicketUrl] = useState('');
  const [posterUrl, setPosterUrl] = useState('');
  const [notes, setNotes] = useState('');
  const [website, setWebsite] = useState('');

  const [suggestionResult, setSuggestionResult] = useState<{
    query: string;
    items: VenueSearchItem[];
  }>({ query: '', items: [] });
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);

  const trimmedVenue = venueName.trim();
  const venueSuggestions =
    open && trimmedVenue.length >= 2 && suggestionResult.query === `${cityZh}|${trimmedVenue}`
      ? suggestionResult.items
      : [];

  useEffect(() => {
    if (!open || trimmedVenue.length < 2) {
      return;
    }
    const controller = new AbortController();
    const targetKey = `${cityZh}|${trimmedVenue}`;
    const timer = setTimeout(() => {
      const params = new URLSearchParams({ q: trimmedVenue, city: cityZh });
      fetch(`/api/venues/search?${params.toString()}`, { signal: controller.signal })
        .then((res) => (res.ok ? res.json() : { venues: [] }))
        .then((data: { venues: VenueSearchItem[] }) => {
          if (!controller.signal.aborted) {
            setSuggestionResult({ query: targetKey, items: data.venues ?? [] });
          }
        })
        .catch(() => {
          if (!controller.signal.aborted) {
            setSuggestionResult({ query: targetKey, items: [] });
          }
        });
    }, 200);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [open, trimmedVenue, cityZh]);

  if (!open) return null;

  function resetForm() {
    setTitle('');
    setArtistsRaw('');
    setVenueName('');
    setAddress('');
    setStartTimeLocal('');
    setPriceMin('');
    setPriceMax('');
    setTicketUrl('');
    setPosterUrl('');
    setNotes('');
    setErrorMsg(null);
    setSubmitted(false);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!startTimeLocal) {
      setErrorMsg(locale === 'zh' ? '请选择开演时间' : 'PLEASE SELECT A START TIME');
      return;
    }
    setSubmitting(true);
    setErrorMsg(null);

    try {
      const res = await fetch('/api/submissions', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          title,
          artistsRaw,
          eventType,
          cityZh,
          venueName,
          address,
          startTimeLocal,
          priceMin: priceMin ? Number(priceMin) : null,
          priceMax: priceMax ? Number(priceMax) : null,
          sourcePlatform,
          ticketUrl,
          posterUrl,
          notes,
          website,
        }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        setErrorMsg(json.error ?? 'Submission failed');
        return;
      }
      setSubmitted(true);
    } catch {
      setErrorMsg('Network error');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className={
        isPage
          ? 'w-full'
          : 'fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm'
      }
      role={isPage ? undefined : 'dialog'}
      aria-modal={isPage ? undefined : true}
      aria-label={t.submit.title}
    >
      <div
        className={`flex w-full flex-col rounded-none border border-[var(--surface-border)] bg-[var(--surface-bg)] text-[var(--surface-ink)] ${
          isPage ? '' : 'max-h-[90dvh] max-w-xl overflow-hidden'
        }`}
      >
        <div className={`items-start justify-between border-b border-[var(--surface-border-subtle)] px-5 py-4 ${isPage ? 'hidden' : 'flex'}`}>
          <div>
            <h2 className="text-lg font-semibold tracking-tight">④ {t.submit.title}</h2>
            <p className="mt-0.5 text-[11px] text-[var(--surface-secondary)]">
              {t.submit.subtitle}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer rounded-none border border-[var(--surface-border)] p-1.5 text-[var(--surface-ink)] hover:bg-[var(--surface-invert-bg)] hover:text-[var(--surface-invert-ink)]"
            aria-label={t.drawer.close}
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {submitted ? (
          <div className="flex flex-col items-center justify-center space-y-3 p-8 text-center">
            <CheckCircle2 className="h-10 w-10 text-[#E51919]" aria-hidden="true" />
            <h3 className="text-base font-semibold uppercase">{t.submit.successTitle}</h3>
            <p className="max-w-sm text-xs leading-relaxed text-[var(--surface-secondary)]">
              {t.submit.successBody}
            </p>
            <div className="flex items-center gap-2 pt-2">
              <button
                type="button"
                onClick={resetForm}
                className="cursor-pointer rounded-none border border-[var(--surface-border)] px-4 py-2 text-xs font-semibold uppercase hover:bg-[var(--surface-invert-bg)] hover:text-[var(--surface-invert-ink)]"
              >
                {t.submit.submitAnother}
              </button>
              <button
                type="button"
                onClick={() => {
                  resetForm();
                  onClose();
                }}
                className="cursor-pointer rounded-none border border-[var(--surface-border)] bg-[var(--surface-invert-bg)] px-4 py-2 text-xs font-semibold text-[var(--surface-invert-ink)] uppercase hover:opacity-85"
              >
                {t.drawer.close}
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col text-xs">
            <div className={`flex-1 space-y-4 p-5 ${isPage ? 'text-[13px]' : 'overflow-y-auto'}`}>
            {errorMsg && (
              <div className="border border-[#E51919] bg-[#E51919]/10 px-3 py-2 text-xs text-[#E51919] uppercase">
                {errorMsg}
              </div>
            )}

            {/* Honeypot */}
            <input
              type="text"
              name="website"
              value={website}
              onChange={(e) => setWebsite(e.target.value)}
              tabIndex={-1}
              autoComplete="off"
              className="hidden"
              aria-hidden="true"
            />

            <div>
              <label className="mb-1 block text-[12px] font-semibold text-[var(--surface-secondary)] uppercase sm:text-[11px]">
                {t.submit.eventTitle}
              </label>
              <input
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={t.submit.eventTitlePlaceholder}
                className={UNDERLINE_INPUT}
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-[12px] font-semibold text-[var(--surface-secondary)] uppercase sm:text-[11px]">
                  {t.submit.eventType}
                </label>
                <select
                  value={eventType}
                  onChange={(e) => setEventType(e.target.value as EventType)}
                  className="h-9 w-full rounded-none border-b border-[var(--surface-border-subtle)] bg-[var(--surface-bg)] text-xs text-[var(--surface-ink)] focus:border-[var(--surface-border)] focus:outline-none"
                >
                  <option value="livehouse">{t.filters.livehouse}</option>
                  <option value="concert">{t.filters.concert}</option>
                  <option value="festival">{t.filters.festival}</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[12px] font-semibold text-[var(--surface-secondary)] uppercase sm:text-[11px]">
                  {t.submit.platform}
                </label>
                <select
                  value={sourcePlatform}
                  onChange={(e) => setSourcePlatform(e.target.value as SourcePlatform)}
                  className="h-9 w-full rounded-none border-b border-[var(--surface-border-subtle)] bg-[var(--surface-bg)] text-xs text-[var(--surface-ink)] focus:border-[var(--surface-border)] focus:outline-none"
                >
                  {(['damai', 'maoyan', 'showstart', 'xiaohongshu', 'wechat', 'other'] as const).map(
                    (p) => (
                      <option key={p} value={p}>
                        {t.submit.platforms[p]}
                      </option>
                    ),
                  )}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-[12px] font-semibold text-[var(--surface-secondary)] uppercase sm:text-[11px]">
                  {t.submit.city}
                </label>
                <select
                  value={cityZh}
                  onChange={(e) => setCityOverride(e.target.value)}
                  className="h-9 w-full rounded-none border-b border-[var(--surface-border-subtle)] bg-[var(--surface-bg)] text-xs text-[var(--surface-ink)] focus:border-[var(--surface-border)] focus:outline-none"
                >
                  {CHINA_CITIES.map((c) => (
                    <option key={c.cityZh} value={c.cityZh}>
                      {locale === 'zh' ? `${c.cityZh} (${c.cityEn})` : `${c.cityEn} (${c.cityZh})`}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-[12px] font-semibold text-[var(--surface-secondary)] uppercase sm:text-[11px]">
                  {t.submit.startTime}
                </label>
                <CalendarPicker
                  withTime
                  variant="subtle"
                  value={startTimeLocal}
                  onChange={setStartTimeLocal}
                  locale={locale}
                  ariaLabel={t.submit.startTime}
                />
              </div>
            </div>

            <div className="relative">
              <label className="mb-1 block text-[12px] font-semibold text-[var(--surface-secondary)] uppercase sm:text-[11px]">
                {t.submit.venueName}
              </label>
              <input
                required
                value={venueName}
                onChange={(e) => setVenueName(e.target.value)}
                placeholder={t.submit.venuePlaceholder}
                className={UNDERLINE_INPUT}
              />
              {venueSuggestions.length > 0 && (
                <ul className="mt-1 max-h-32 overflow-y-auto border border-[var(--surface-border)] bg-[var(--surface-bg)] p-1">
                  {venueSuggestions.map((v) => (
                    <li key={v.id}>
                      <button
                        type="button"
                        onClick={() => {
                          setVenueName(v.nameZh);
                          if (v.address) setAddress(v.address);
                          setSuggestionResult({ query: '', items: [] });
                        }}
                        className="flex w-full cursor-pointer items-center justify-between px-2.5 py-1.5 text-left text-xs hover:bg-[var(--surface-invert-bg)] hover:text-[var(--surface-invert-ink)]"
                      >
                        <span className="font-semibold">{v.nameZh}</span>
                        <span className="truncate pl-2 text-[11px] opacity-70">
                          {v.address ?? v.cityZh}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div>
              <label className="mb-1 block text-[12px] font-semibold text-[var(--surface-secondary)] uppercase sm:text-[11px]">
                {t.submit.address}
              </label>
              <input
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder={t.submit.addressPlaceholder}
                className={UNDERLINE_INPUT}
              />
            </div>

            <div>
              <label className="mb-1 block text-[12px] font-semibold text-[var(--surface-secondary)] uppercase sm:text-[11px]">
                {t.submit.artists}
              </label>
              <input
                value={artistsRaw}
                onChange={(e) => setArtistsRaw(e.target.value)}
                placeholder={t.submit.artistsPlaceholder}
                className={UNDERLINE_INPUT}
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="mb-1 block text-[12px] font-semibold text-[var(--surface-secondary)] uppercase sm:text-[11px]">
                  {t.submit.priceMin}
                </label>
                <input
                  type="number"
                  min={0}
                  value={priceMin}
                  onChange={(e) => setPriceMin(e.target.value)}
                  className={UNDERLINE_INPUT}
                />
              </div>
              <div>
                <label className="mb-1 block text-[12px] font-semibold text-[var(--surface-secondary)] uppercase sm:text-[11px]">
                  {t.submit.priceMax}
                </label>
                <input
                  type="number"
                  min={0}
                  value={priceMax}
                  onChange={(e) => setPriceMax(e.target.value)}
                  className={UNDERLINE_INPUT}
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-[12px] font-semibold text-[var(--surface-secondary)] uppercase sm:text-[11px]">
                {t.submit.ticketUrl}
              </label>
              <input
                required
                type="url"
                value={ticketUrl}
                onChange={(e) => setTicketUrl(e.target.value)}
                placeholder="HTTPS://..."
                className={UNDERLINE_INPUT}
              />
            </div>

            <div>
              <label className="mb-1 block text-[12px] font-semibold text-[var(--surface-secondary)] uppercase sm:text-[11px]">
                {t.submit.posterUrl}
              </label>
              <input
                type="url"
                value={posterUrl}
                onChange={(e) => setPosterUrl(e.target.value)}
                placeholder="HTTPS://..."
                className={UNDERLINE_INPUT}
              />
            </div>

            <div>
              <label className="mb-1 block text-[12px] font-semibold text-[var(--surface-secondary)] uppercase sm:text-[11px]">
                {t.submit.notes}
              </label>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="w-full rounded-none border-b border-[var(--surface-border-subtle)] bg-transparent py-2 text-xs text-[var(--surface-ink)] focus:border-[var(--surface-border)] focus:outline-none"
              />
            </div>
            </div>

            <div
              className={`flex shrink-0 items-center justify-end gap-2 border-t border-[var(--surface-border-subtle)] bg-[var(--surface-bg)] px-5 py-3 ${
                isPage ? 'sticky bottom-0 pb-[max(12px,env(safe-area-inset-bottom))]' : ''
              }`}
            >
              <button
                type="button"
                onClick={onClose}
                className="h-9 cursor-pointer rounded-none border border-[var(--surface-border)] px-4 font-semibold uppercase hover:bg-[var(--surface-invert-bg)] hover:text-[var(--surface-invert-ink)]"
              >
                {t.submit.cancel}
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="h-9 cursor-pointer rounded-none border border-[var(--surface-border)] bg-[var(--surface-invert-bg)] px-5 font-semibold text-[var(--surface-invert-ink)] uppercase transition-opacity hover:opacity-85 disabled:opacity-40"
              >
                {submitting ? t.submit.submitting : t.submit.submitBtn}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
