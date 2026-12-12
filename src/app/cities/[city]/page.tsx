import { MapPin } from 'lucide-react';
import type { Metadata } from 'next';
import { IntentLink as Link } from '@/components/site/IntentLink';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { PageFallback } from '@/components/site/PageFallback';
import { ShowGroups } from '@/components/site/ShowGroups';
import { SiteFooter } from '@/components/site/SiteFooter';
import { SiteHeader } from '@/components/site/SiteHeader';
import { RollText } from '@/components/ui/RollText';
import { cityZhFromSlug, resolveChinaCity } from '@/lib/cities';
import { listUpcomingShows } from '@/lib/events/server';
import { getMessages } from '@/lib/i18n';
import { langFromSearchParams, withLang, type PageSearchParams } from '@/lib/site';

type Params = Promise<{ city: string }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const cityZh = cityZhFromSlug((await params).city);
  return { title: cityZh ? `${cityZh} · LUMIO` : 'LUMIO' };
}

export default function CityPage({ params, searchParams }: { params: Params; searchParams: PageSearchParams }) {
  return (
    <Suspense fallback={<PageFallback />}>
      <CityContent params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function CityContent({ params, searchParams }: { params: Params; searchParams: PageSearchParams }) {
  const [{ city: slug }, sp] = await Promise.all([params, searchParams]);
  const locale = langFromSearchParams(sp);
  const t = getMessages(locale);
  const cityZh = cityZhFromSlug(slug);
  if (!cityZh) notFound();
  const info = resolveChinaCity(cityZh);
  const shows = await listUpcomingShows({ cityZh });
  if (!info && shows.length === 0) notFound();

  const cityEn = info?.cityEn ?? shows[0]?.cityEn ?? cityZh;
  const venues = new Map<string, number>();
  for (const s of shows) venues.set(s.venueName, (venues.get(s.venueName) ?? 0) + 1);
  const venueList = [...venues.entries()].sort((a, b) => b[1] - a[1]);

  return (
    <div className="rr-cursor min-h-[100dvh] bg-[var(--rr-paper)] text-[#161616]">
      <SiteHeader locale={locale} path={`/cities/${slug}`} current="cities" />
      <main className="mx-auto max-w-[1440px] px-3 sm:px-5">
        <nav aria-label="breadcrumb" className="flex gap-x-2 pt-5 text-[14px] font-medium text-[#161616]/60">
          <Link href={withLang('/cities', locale)} className="hover:text-[#E51919]">
            {t.pages.citiesTitle}
          </Link>
        </nav>

        <div className="mt-4 flex flex-col gap-6 border-b border-[#161616] pb-6 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <h1 data-print={locale === 'zh' ? cityZh : cityEn} className="rr-print -ml-[0.04em] text-[72px] leading-[0.85] font-medium tracking-[-0.05em] sm:text-[clamp(96px,14vw,224px)]">
              {locale === 'zh' ? cityZh : cityEn}
            </h1>
            <p className="mt-5 text-[18px] font-medium sm:mt-8">
              <span className="text-[#E51919] tabular-nums">{shows.length}</span> {t.pages.showsCount}
              <span className="mx-2 opacity-35">/</span>
              <span className="tabular-nums">{venueList.length}</span> {t.pages.venuesCount}
              <span className="ml-3 opacity-55">{locale === 'zh' ? cityEn : cityZh}</span>
            </p>
          </div>
          <Link
            href={withLang(`/?city=${encodeURIComponent(cityZh)}`, locale)}
            className="rr-btn group inline-flex h-12 shrink-0 items-center gap-2 self-start border border-[#161616] px-5 text-[16px] font-medium lg:self-auto"
          >
            <MapPin className="h-4 w-4" aria-hidden="true" />
            <RollText>{t.pages.viewOnMap}</RollText>
          </Link>
        </div>

        {shows.length === 0 ? (
          <div className="mt-12 max-w-[40ch]">
            <p className="text-[24px] leading-tight font-medium tracking-[-0.02em]">{t.pages.noShows}</p>
            <p className="mt-2 text-[15px] text-[#161616]/65">{t.pages.noShowsHint}</p>
          </div>
        ) : (
          <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_260px] lg:gap-12">
            <div>
              <ShowGroups shows={shows} locale={locale} showCity={false} />
            </div>
            <aside className="mt-12 lg:sticky lg:top-24 lg:mt-6 lg:self-start">
              <h2 className="border-b border-[#161616] pb-2 text-[22px] leading-none font-medium tracking-[-0.02em]">
                {t.pages.venues}
              </h2>
              <ul>
                {venueList.map(([name, count]) => (
                  <li key={name} className="flex items-baseline justify-between gap-3 border-b border-[#161616]/20 py-2 text-[15px]">
                    <span className="min-w-0 truncate font-medium">{name}</span>
                    <span className="shrink-0 text-[#161616]/55 tabular-nums">{count}</span>
                  </li>
                ))}
              </ul>
            </aside>
          </div>
        )}
      </main>
      <SiteFooter locale={locale} />
    </div>
  );
}
