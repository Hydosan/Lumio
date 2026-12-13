import type { Metadata } from 'next';
import { Suspense } from 'react';
import { formatEditorialDate } from '@/components/map/formatters';
import { HotTag, hotLabelFor } from '@/components/site/HotTag';
import { IntentLink as Link } from '@/components/site/IntentLink';
import { PageFallback } from '@/components/site/PageFallback';
import { SiteFooter } from '@/components/site/SiteFooter';
import { SiteHeader } from '@/components/site/SiteHeader';
import { artistHref } from '@/lib/artists';
import { listTouringArtists, type ArtistSummary } from '@/lib/events/artists-server';
import { getMessages, type Locale, type Messages } from '@/lib/i18n';
import { getDisplayPosterUrl } from '@/lib/posters/proxy';
import { langFromSearchParams, withLang, type PageSearchParams } from '@/lib/site';

export const metadata: Metadata = {
  title: '艺人 · LUMIO',
  description: '正在全国巡演的说唱艺人和他们的巡演路线。Rappers on tour across China.',
};

export default function ArtistsPage({ searchParams }: { searchParams: PageSearchParams }) {
  return (
    <Suspense fallback={<PageFallback />}>
      <ArtistsContent searchParams={searchParams} />
    </Suspense>
  );
}

function ArtistRow({ artist, locale, t }: { artist: ArtistSummary; locale: Locale; t: Messages }) {
  const thumb = getDisplayPosterUrl(artist.posterUrl, 120);
  const hotLabel = artist.hot ? hotLabelFor(artist.name, t.extra.hotLabel) : null;
  return (
    <li className="border-b border-[#161616]">
      <Link
        href={withLang(artistHref(artist.name), locale)}
        className="rr-city-row group relative grid grid-cols-[minmax(0,1fr)_auto] items-center gap-4 py-3 sm:grid-cols-[minmax(0,1fr)_10rem_auto] sm:py-4"
      >
        <span className="relative z-[1] flex min-w-0 items-center gap-3">
          {thumb && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={thumb} alt="" loading="lazy" decoding="async" className="h-12 w-9 shrink-0 bg-[#161616] object-cover sm:h-16 sm:w-12" />
          )}
          <span className="min-w-0">
            <span className="flex items-center gap-2">
              <span className="truncate text-[28px] leading-none font-medium tracking-[-0.035em] sm:text-[clamp(36px,4vw,56px)]">
                {artist.name}
              </span>
              {hotLabel && <HotTag label={hotLabel} size="sm" className="shrink-0" />}
            </span>
            <span className="mt-1 block text-[13px] font-medium opacity-60 tabular-nums">
              {formatEditorialDate(artist.nextStart, locale)}
            </span>
          </span>
        </span>
        <span className="relative z-[1] hidden text-[16px] font-medium opacity-60 sm:block">
          {t.extra.citiesCount.replace('{n}', String(artist.cities))}
        </span>
        <span className="relative z-[1] text-[20px] leading-none font-medium text-[#E51919] tabular-nums sm:text-[28px]">
          {t.extra.stopsCount.replace('{n}', String(artist.shows))}
        </span>
      </Link>
    </li>
  );
}

async function ArtistsContent({ searchParams }: { searchParams: PageSearchParams }) {
  const locale = langFromSearchParams(await searchParams);
  const t = getMessages(locale);
  const { hot, touring } = await listTouringArtists();

  return (
    <div className="rr-cursor min-h-[100dvh] bg-[var(--rr-paper)] text-[#161616]">
      <SiteHeader locale={locale} path="/artists" current="artists" />
      <main className="mx-auto max-w-[1440px] px-3 sm:px-5">
        <div className="flex items-end justify-between gap-4 pt-8 sm:pt-14">
          <h1
            data-print={t.extra.artistsTitle}
            className="rr-print text-[44px] leading-[0.9] font-medium tracking-[-0.04em] sm:text-[clamp(64px,8vw,128px)]"
          >
            {t.extra.artistsTitle}
          </h1>
          <span className="text-[44px] leading-[0.9] font-medium tracking-[-0.04em] text-[#E51919] tabular-nums sm:text-[clamp(64px,8vw,128px)]">
            {hot.length + touring.length}
          </span>
        </div>
        <p className="mt-4 max-w-[48ch] text-[16px] leading-snug text-[#161616]/70">{t.extra.artistsLede}</p>

        {hot.length > 0 && (
          <section aria-label={t.extra.hotArtists} className="mt-8">
            <h2 className="pb-2 text-[14px] font-medium text-[#161616]/55">{t.extra.hotArtists}</h2>
            <ul className="border-t border-[#161616]">
              {hot.map((a) => (
                <ArtistRow key={a.name} artist={a} locale={locale} t={t} />
              ))}
            </ul>
          </section>
        )}

        {touring.length > 0 && (
          <section aria-label={t.extra.touringArtists} className="mt-10">
            <h2 className="pb-2 text-[14px] font-medium text-[#161616]/55">{t.extra.touringArtists}</h2>
            <ul className="border-t border-[#161616]">
              {touring.map((a) => (
                <ArtistRow key={a.name} artist={a} locale={locale} t={t} />
              ))}
            </ul>
          </section>
        )}
      </main>
      <SiteFooter locale={locale} />
    </div>
  );
}
