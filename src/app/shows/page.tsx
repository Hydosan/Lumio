import type { Metadata } from 'next';
import Link from 'next/link';
import { Suspense } from 'react';
import { PageFallback } from '@/components/site/PageFallback';
import { ShowGroups } from '@/components/site/ShowGroups';
import { SiteFooter } from '@/components/site/SiteFooter';
import { SiteHeader } from '@/components/site/SiteHeader';
import { citySlug } from '@/lib/cities';
import { listCityCounts, listUpcomingShows } from '@/lib/events/server';
import { getMessages } from '@/lib/i18n';
import { langFromSearchParams, withLang, type PageSearchParams } from '@/lib/site';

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
  const locale = langFromSearchParams(await searchParams);
  const t = getMessages(locale);
  const [shows, cities] = await Promise.all([listUpcomingShows(), listCityCounts()]);

  return (
    <div className="rr-cursor min-h-[100dvh] bg-[var(--rr-paper)] text-[#161616]">
      <SiteHeader locale={locale} path="/shows" current="shows" />
      <main className="mx-auto max-w-[1440px] px-3 sm:px-5">
        <div className="flex items-end justify-between gap-4 pt-8 sm:pt-14">
          <h1 className="text-[44px] leading-[0.9] font-medium tracking-[-0.04em] sm:text-[clamp(64px,8vw,128px)]">
            {t.pages.showsTitle}
          </h1>
          <span className="text-[44px] leading-[0.9] font-medium tracking-[-0.04em] text-[#E51919] tabular-nums sm:text-[clamp(64px,8vw,128px)]">
            {shows.length}
          </span>
        </div>
        <p className="mt-4 max-w-[48ch] text-[16px] leading-snug text-[#161616]/70">{t.pages.showsLede}</p>

        {cities.length > 0 && (
          <nav aria-label={t.pages.citiesTitle} className="mt-6 flex flex-wrap gap-1.5">
            {cities.slice(0, 14).map((c) => (
              <Link
                key={c.cityZh}
                href={withLang(`/cities/${citySlug(c.cityZh)}`, locale)}
                className="rr-btn inline-flex items-baseline gap-1.5 border border-[#161616] px-2.5 py-1 text-[14px] font-medium"
              >
                <span>{locale === 'zh' ? c.cityZh : c.cityEn}</span>
                <span className="text-[12px] opacity-55 tabular-nums">{c.count}</span>
              </Link>
            ))}
            <Link
              href={withLang('/cities', locale)}
              className="inline-flex items-center px-2 py-1 text-[14px] font-medium underline decoration-1 underline-offset-[3px] hover:text-[#E51919]"
            >
              {t.pages.navCities}
            </Link>
          </nav>
        )}

        {shows.length === 0 ? (
          <div className="mt-16 max-w-[40ch]">
            <p className="text-[24px] leading-tight font-medium tracking-[-0.02em]">{t.pages.noShows}</p>
            <p className="mt-2 text-[15px] text-[#161616]/65">{t.pages.noShowsHint}</p>
          </div>
        ) : (
          <ShowGroups shows={shows} locale={locale} />
        )}
      </main>
      <SiteFooter locale={locale} />
    </div>
  );
}
