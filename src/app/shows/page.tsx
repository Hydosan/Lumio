import type { Metadata } from 'next';
import { Suspense } from 'react';
import { PageFallback } from '@/components/site/PageFallback';
import { ShowFilters, type ShowFilterState } from '@/components/site/ShowFilters';
import { ShowGroups } from '@/components/site/ShowGroups';
import { SiteFooter } from '@/components/site/SiteFooter';
import { SiteHeader } from '@/components/site/SiteHeader';
import { resolveChinaCity } from '@/lib/cities';
import { DATE_PRESETS, EVENT_TYPE_FILTERS, type DatePreset, type EventTypeFilter } from '@/lib/events/query';
import { listCityCounts, listFilteredShows, PRICE_FILTERS, type PriceFilter } from '@/lib/events/server';
import { getMessages } from '@/lib/i18n';
import { langFromSearchParams, type PageSearchParams } from '@/lib/site';

function pick<T extends string>(raw: unknown, allowed: readonly T[]): T {
  return typeof raw === 'string' && (allowed as readonly string[]).includes(raw) ? (raw as T) : allowed[0];
}

export const metadata: Metadata = {
  title: '近期演出 · LUMIO',
  description: 'Upcoming hip-hop and rap shows across China, by date.',
};

export default function ShowsPage({ searchParams }: { searchParams: PageSearchParams }) {
  return (
    <Suspense fallback={<PageFallback />}>
      <ShowsContent searchParams={searchParams} />
    </Suspense>
  );
}

async function ShowsContent({ searchParams }: { searchParams: PageSearchParams }) {
  const params = await searchParams;
  const locale = langFromSearchParams(params);
  const t = getMessages(locale);
  const state: ShowFilterState = {
    city: typeof params.city === 'string' ? (resolveChinaCity(params.city)?.cityZh ?? params.city.slice(0, 40)) : null,
    type: pick<EventTypeFilter>(params.type, EVENT_TYPE_FILTERS),
    date: pick<DatePreset>(params.date, DATE_PRESETS),
    price: pick<PriceFilter>(params.price, PRICE_FILTERS),
    q: typeof params.q === 'string' ? params.q.trim().slice(0, 120) : '',
  };
  const filtered = Boolean(state.city || state.type !== 'all' || state.date !== 'all' || state.price !== 'all' || state.q);
  const [shows, cities] = await Promise.all([
    listFilteredShows({ cityZh: state.city, type: state.type, date: state.date, price: state.price, q: state.q }),
    listCityCounts(),
  ]);

  return (
    <div className="rr-cursor min-h-[100dvh] bg-[var(--rr-paper)] text-[#161616]">
      <SiteHeader locale={locale} path="/shows" current="shows" />
      <main className="mx-auto max-w-[1440px] px-3 sm:px-5">
        <div className="flex items-end justify-between gap-4 pt-8 sm:pt-14">
          <h1 data-print={t.pages.showsTitle} className="rr-print text-[44px] leading-[0.9] font-medium tracking-[-0.04em] sm:text-[clamp(64px,8vw,128px)]">
            {t.pages.showsTitle}
          </h1>
          <span className="text-[44px] leading-[0.9] font-medium tracking-[-0.04em] text-[#E51919] tabular-nums sm:text-[clamp(64px,8vw,128px)]">
            {shows.length}
          </span>
        </div>
        <p className="mt-4 max-w-[48ch] text-[16px] leading-snug text-[#161616]/70">{t.pages.showsLede}</p>

        <ShowFilters state={state} cities={cities} locale={locale} count={shows.length} />

        {shows.length === 0 ? (
          <div className="mt-16 max-w-[40ch] pb-10">
            <p className="text-[24px] leading-tight font-medium tracking-[-0.02em]">
              {filtered ? t.pages.noMatches : t.pages.noShows}
            </p>
            <p className="mt-2 text-[15px] text-[#161616]/65">{filtered ? t.pages.noMatchesHint : t.pages.noShowsHint}</p>
          </div>
        ) : (
          <ShowGroups shows={shows} locale={locale} />
        )}
      </main>
      <SiteFooter locale={locale} />
    </div>
  );
}
