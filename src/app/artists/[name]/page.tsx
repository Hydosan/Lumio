import { MapPin } from 'lucide-react';
import type { Metadata } from 'next';
import { Suspense } from 'react';
import { formatEditorialDate, formatPriceRange } from '@/components/map/formatters';
import { HotTag, hotLabelFor } from '@/components/site/HotTag';
import { IntentLink as Link } from '@/components/site/IntentLink';
import { PageFallback } from '@/components/site/PageFallback';
import { SiteFooter } from '@/components/site/SiteFooter';
import { SiteHeader } from '@/components/site/SiteHeader';
import { RollText } from '@/components/ui/RollText';
import { artistFromParam, artistHref } from '@/lib/artists';
import { getArtistTour } from '@/lib/events/artists-server';
import { showTitle } from '@/lib/events/display';
import { getMessages } from '@/lib/i18n';
import { staticTourMapUrl } from '@/lib/mapbox/static-route';
import { getDisplayPosterUrl } from '@/lib/posters/proxy';
import { langFromSearchParams, withLang, type PageSearchParams } from '@/lib/site';

type Params = Promise<{ name: string }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const name = artistFromParam((await params).name);
  const tour = await getArtistTour(name);
  const cities = tour ? [...new Set(tour.shows.map((s) => s.cityZh))] : [];
  const description = tour
    ? `${tour.name} 近期 ${tour.shows.length} 场演出：${cities.slice(0, 8).join('、')}`
    : `${name} · LUMIO`;
  return {
    title: `${tour?.name ?? name} · 巡演 · LUMIO`,
    description,
    alternates: { canonical: artistHref(tour?.name ?? name) },
    openGraph: { title: `${tour?.name ?? name} · LUMIO`, description, images: [{ url: '/og.png', width: 1200, height: 630 }] },
  };
}

export default function ArtistPage({ params, searchParams }: { params: Params; searchParams: PageSearchParams }) {
  return (
    <Suspense fallback={<PageFallback />}>
      <ArtistContent params={params} searchParams={searchParams} />
    </Suspense>
  );
}

const DOT = 'pointer-events-none absolute h-[6px] w-[6px] bg-[#161616]';

async function ArtistContent({ params, searchParams }: { params: Params; searchParams: PageSearchParams }) {
  const [{ name: param }, sp] = await Promise.all([params, searchParams]);
  const locale = langFromSearchParams(sp);
  const t = getMessages(locale);
  const requested = artistFromParam(param);
  const tour = await getArtistTour(requested);
  const name = tour?.name ?? requested;
  const path = artistHref(name);
  const shows = tour?.shows ?? [];
  const cityCount = new Set(shows.map((s) => s.cityZh)).size;
  const hotLabel = tour?.hot ? hotLabelFor(name, t.extra.hotLabel) : null;
  const token = process.env.NEXT_PUBLIC_MAPBOX_ACCESS_TOKEN?.trim();
  // Wide and short on big screens, nearer square on phones; each fits the whole route
  const mapUrl = staticTourMapUrl(shows, token, { width: 720, height: 560 });
  const wideMapUrl = staticTourMapUrl(shows, token, { width: 1280, height: 520 });
  const routeHref = withLang(`/?q=${encodeURIComponent(name)}`, locale);

  return (
    <div className="rr-cursor min-h-[100dvh] bg-[var(--rr-paper)] text-[#161616]">
      <SiteHeader locale={locale} path={path} current="artists" />
      <main className="mx-auto max-w-[1440px] px-3 sm:px-5">
        <nav aria-label="breadcrumb" className="flex flex-wrap items-center gap-x-2 pt-4 text-[14px] font-medium text-[#161616]/60">
          <Link href={withLang('/artists', locale)} className="inline-flex min-h-7 items-center hover:text-[#E51919]">
            {t.extra.artistsTitle}
          </Link>
          <span aria-hidden="true">/</span>
          <span className="text-[#161616]/80">{name}</span>
        </nav>

        <div className="mt-5 flex flex-wrap items-end justify-between gap-x-6 gap-y-3 sm:mt-8">
          <div className="min-w-0">
            {hotLabel && <HotTag label={hotLabel} size="md" className="mb-3" />}
            <h1
              data-print={name}
              className="rr-print text-[48px] leading-[0.9] font-medium tracking-[-0.04em] break-words sm:text-[clamp(64px,9vw,148px)]"
            >
              {name}
            </h1>
          </div>
          {shows.length > 0 && (
            <p className="text-[22px] leading-none font-medium text-[#E51919] tabular-nums sm:text-[32px]">
              {t.extra.stopsCount.replace('{n}', String(shows.length))}
              <span className="ml-3 text-[#161616]/45">{t.extra.citiesCount.replace('{n}', String(cityCount))}</span>
            </p>
          )}
        </div>

        {shows.length === 0 ? (
          <div className="mt-10 border-t border-[#161616] pt-6">
            <p className="text-[22px] font-medium tracking-[-0.02em]">{t.extra.artistNotFound}</p>
            <p className="mt-2 max-w-[48ch] text-[15px] text-[#161616]/65">{t.extra.artistNotFoundBody}</p>
            <Link
              href={withLang('/artists', locale)}
              className="rr-btn rr-press group mt-5 inline-flex h-11 items-center border border-[#161616] px-4 text-[15px] font-medium"
            >
              <RollText>{t.extra.artistsTitle}</RollText>
            </Link>
          </div>
        ) : (
          <>
            {mapUrl && (
              <section aria-label={t.extra.tourRoute} className="mt-8">
                <Link href={routeHref} className="group relative block p-1.5" aria-label={t.extra.routeOnMap}>
                  <span aria-hidden="true" className={`${DOT} top-0 left-0`} />
                  <span aria-hidden="true" className={`${DOT} top-0 right-0`} />
                  <span aria-hidden="true" className={`${DOT} bottom-0 left-0`} />
                  <span aria-hidden="true" className={`${DOT} right-0 bottom-0`} />
                  <picture>
                    {wideMapUrl && <source media="(min-width: 768px)" srcSet={wideMapUrl} width={1280} height={520} />}
                    <img
                      src={mapUrl}
                      alt={`${name} · ${t.extra.tourRoute}：${shows.map((s) => s.cityZh).join(' → ')}`}
                      width={720}
                      height={560}
                      loading="eager"
                      decoding="async"
                      className="block aspect-[9/7] w-full bg-[#d8d8d8] object-cover md:aspect-[32/13]"
                    />
                  </picture>
                  <span className="absolute right-4 bottom-4 inline-flex h-10 items-center gap-1.5 border border-[#161616] bg-[var(--rr-paper)] px-3 text-[14px] font-medium group-hover:bg-[#161616] group-hover:text-[#EFEFEF]">
                    <MapPin className="h-4 w-4" aria-hidden="true" />
                    {t.extra.routeOnMap}
                  </span>
                </Link>
              </section>
            )}

            <section aria-label={t.extra.tourStops} className="mt-10">
              <h2 className="border-b border-[#161616] pb-2 text-[22px] leading-none font-medium tracking-[-0.02em] sm:text-[28px]">
                {t.extra.tourStops}
              </h2>
              <ol>
                {shows.map((show, i) => {
                  const thumb = getDisplayPosterUrl(show.posterUrl, 120);
                  return (
                    <li key={show.id} className="border-b border-[#161616]/25">
                      <Link
                        href={withLang(`/shows/${encodeURIComponent(show.slug)}`, locale)}
                        className="group grid grid-cols-[2.25rem_minmax(0,1fr)_auto] items-center gap-3 py-3 sm:grid-cols-[3rem_8rem_minmax(0,1fr)_auto_auto] sm:gap-5"
                      >
                        <span className="text-[15px] font-medium text-[#161616]/45 tabular-nums">
                          {String(i + 1).padStart(2, '0')}
                        </span>
                        <span className="hidden text-[15px] font-medium text-[#E51919] tabular-nums sm:block">
                          {formatEditorialDate(show.startTime, locale)}
                        </span>
                        <span className="min-w-0">
                          <span className="block text-[26px] leading-none font-medium tracking-[-0.03em] group-hover:text-[#E51919] sm:text-[32px]">
                            {locale === 'zh' ? show.cityZh : show.cityEn}
                          </span>
                          <span className="mt-1.5 block truncate text-[13px] text-[#161616]/60">
                            <span className="text-[#E51919] tabular-nums sm:hidden">{formatEditorialDate(show.startTime, locale)} · </span>
                            {show.venueName} · {showTitle(show, locale)}
                          </span>
                        </span>
                        <span className="hidden text-[14px] font-medium tabular-nums sm:block">
                          {formatPriceRange(show.priceMin, show.priceMax, t, locale)}
                        </span>
                        {thumb ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={thumb} alt="" loading="lazy" decoding="async" className="h-14 w-11 bg-[#161616] object-cover" />
                        ) : (
                          <span className="h-14 w-11 bg-[#161616]/10" aria-hidden="true" />
                        )}
                      </Link>
                    </li>
                  );
                })}
              </ol>
            </section>
          </>
        )}
      </main>
      <SiteFooter locale={locale} />
    </div>
  );
}
