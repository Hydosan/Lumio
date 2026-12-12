import type { Metadata } from 'next';
import { IntentLink as Link } from '@/components/site/IntentLink';
import { Suspense } from 'react';
import { PageFallback } from '@/components/site/PageFallback';
import { SiteFooter } from '@/components/site/SiteFooter';
import { SiteHeader } from '@/components/site/SiteHeader';
import { citySlug, FEATURED_CITIES, resolveChinaCity } from '@/lib/cities';
import { listCityCounts } from '@/lib/events/server';
import { getMessages } from '@/lib/i18n';
import { langFromSearchParams, withLang, type PageSearchParams } from '@/lib/site';

export const metadata: Metadata = {
  title: '城市 · LUMIO',
  description: 'Hip-hop and rap shows coming up in each city in China.',
};

export default function CitiesPage({ searchParams }: { searchParams: PageSearchParams }) {
  return (
    <Suspense fallback={<PageFallback />}>
      <CitiesContent searchParams={searchParams} />
    </Suspense>
  );
}

async function CitiesContent({ searchParams }: { searchParams: PageSearchParams }) {
  const locale = langFromSearchParams(await searchParams);
  const t = getMessages(locale);
  const counts = await listCityCounts();
  const withShows = counts.filter((c) => c.count > 0);
  const seen = new Set(withShows.map((c) => c.cityZh));
  const quiet = FEATURED_CITIES.filter((c) => !seen.has(c.cityZh));

  return (
    <div className="rr-cursor min-h-[100dvh] bg-[var(--rr-paper)] text-[#161616]">
      <SiteHeader locale={locale} path="/cities" current="cities" />
      <main className="mx-auto max-w-[1440px] px-3 sm:px-5">
        <div className="flex items-end justify-between gap-4 pt-8 sm:pt-14">
          <h1 data-print={t.pages.citiesTitle} className="rr-print text-[44px] leading-[0.9] font-medium tracking-[-0.04em] sm:text-[clamp(64px,8vw,128px)]">
            {t.pages.citiesTitle}
          </h1>
          <span className="text-[44px] leading-[0.9] font-medium tracking-[-0.04em] text-[#E51919] tabular-nums sm:text-[clamp(64px,8vw,128px)]">
            {withShows.length}
          </span>
        </div>
        <p className="mt-4 max-w-[48ch] text-[16px] leading-snug text-[#161616]/70">{t.pages.citiesLede}</p>

        <ul className="mt-8 border-t border-[#161616]">
          {withShows.map((c) => {
            const info = resolveChinaCity(c.cityZh);
            return (
              <li key={c.cityZh} className="border-b border-[#161616]">
                <Link
                  href={withLang(`/cities/${citySlug(c.cityZh)}`, locale)}
                  className="rr-city-row group relative grid grid-cols-[1fr_auto] items-baseline gap-4 py-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] sm:py-4"
                >
                  <span className="relative z-[1] text-[36px] leading-none font-medium tracking-[-0.035em] sm:text-[clamp(44px,5vw,72px)]">
                    {locale === 'zh' ? c.cityZh : c.cityEn}
                  </span>
                  <span className="relative z-[1] hidden text-[16px] font-medium opacity-60 sm:block">
                    {locale === 'zh' ? c.cityEn : c.cityZh}
                    {info && info.provinceZh !== info.cityZh ? ` · ${info.provinceZh}` : ''}
                  </span>
                  <span className="relative z-[1] text-[22px] leading-none font-medium text-[#E51919] tabular-nums sm:text-[32px]">
                    {c.count}
                    <span className="ml-1 text-[14px] text-current opacity-70">{t.pages.showsCount}</span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>

        {quiet.length > 0 && (
          <div className="mt-10">
            <h2 className="text-[14px] font-medium text-[#161616]/55">{t.pages.noShowsYet}</h2>
            <ul className="mt-2 flex flex-wrap gap-x-5 gap-y-1">
              {quiet.map((c) => (
                <li key={c.cityZh}>
                  <Link
                    href={withLang(`/cities/${citySlug(c.cityZh)}`, locale)}
                    className="text-[22px] font-medium tracking-[-0.02em] text-[#161616]/45 hover:text-[#161616]"
                  >
                    {locale === 'zh' ? c.cityZh : c.cityEn}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        )}
      </main>
      <SiteFooter locale={locale} />
    </div>
  );
}
