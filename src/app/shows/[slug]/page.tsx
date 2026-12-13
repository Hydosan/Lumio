import { MapPin, Navigation } from 'lucide-react';
import type { Metadata } from 'next';
import { IntentLink as Link } from '@/components/site/IntentLink';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { ExpandablePoster } from '@/components/site/ExpandablePoster';
import { PosterFrame } from '@/components/map/PosterFrame';
import {
  buildTicketSerial,
  formatCstDateTime,
  formatPlatformLabel,
  formatPriceRange,
} from '@/components/map/formatters';
import { PageFallback } from '@/components/site/PageFallback';
import { PosterTransitionTarget } from '@/components/site/PosterTransitionTarget';
import { ShowActions } from '@/components/site/ShowActions';
import { TicketButton } from '@/components/site/TicketButton';
import { ShowCard } from '@/components/site/ShowCard';
import { SiteFooter } from '@/components/site/SiteFooter';
import { SiteHeader } from '@/components/site/SiteHeader';
import { RollText } from '@/components/ui/RollText';
import { citySlug } from '@/lib/cities';
import { orderedArtists, showTitle, usefulDescription } from '@/lib/events/display';
import { getShowBySlug } from '@/lib/events/server';
import { HotTag, hotLabelFor } from '@/components/site/HotTag';
import { artistHref } from '@/lib/artists';
import { showJsonLd, showOgImage } from '@/lib/seo';
import { getMessages } from '@/lib/i18n';
import { langFromSearchParams, withLang, type PageSearchParams } from '@/lib/site';

type Params = Promise<{ slug: string }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { slug } = await params;
  const found = await getShowBySlug(decodeURIComponent(slug));
  if (!found) return { title: 'LUMIO' };
  const { show } = found;
  const title = `${showTitle(show, 'zh')} · ${show.cityZh}`;
  const description = [
    formatCstDateTime(show.startTime, 'zh'),
    `${show.cityZh} · ${show.venueName}`,
    orderedArtists(show).slice(0, 6).join(' / '),
  ]
    .filter(Boolean)
    .join(' ｜ ');
  const image = showOgImage(show);
  return {
    title: `${title} · LUMIO`,
    description,
    alternates: { canonical: `/shows/${encodeURIComponent(show.slug)}` },
    openGraph: {
      title,
      description,
      type: 'website',
      siteName: 'LUMIO',
      locale: 'zh_CN',
      images: [image ? { url: image, alt: title } : { url: '/og.png', width: 1200, height: 630, alt: 'LUMIO' }],
    },
    twitter: { card: 'summary_large_image', title, description, images: [image ?? '/og.png'] },
  };
}

export default function ShowPage({ params, searchParams }: { params: Params; searchParams: PageSearchParams }) {
  return (
    <Suspense fallback={<PageFallback />}>
      <ShowContent params={params} searchParams={searchParams} />
    </Suspense>
  );
}

const DOT = 'pointer-events-none absolute h-[6px] w-[6px] bg-[#161616]';

async function ShowContent({ params, searchParams }: { params: Params; searchParams: PageSearchParams }) {
  const [{ slug }, sp] = await Promise.all([params, searchParams]);
  const locale = langFromSearchParams(sp);
  const t = getMessages(locale);
  const found = await getShowBySlug(decodeURIComponent(slug));
  if (!found) notFound();
  const { show, atVenue, inCity } = found;
  const city = locale === 'zh' ? show.cityZh : show.cityEn;
  const cityHref = withLang(`/cities/${citySlug(show.cityZh)}`, locale);
  const isXhs = show.sourcePlatform === 'xiaohongshu';
  const amapHref = `https://uri.amap.com/marker?position=${show.lng},${show.lat}&name=${encodeURIComponent(show.venueName)}`;
  const mapHref = withLang(`/?event=${encodeURIComponent(show.slug)}`, locale);
  const displayTitle = showTitle(show, locale);
  const hotLabel = hotLabelFor(show.hotArtist, t.extra.hotLabel);
  const description = usefulDescription(show.description);
  const lineup = orderedArtists(show);
  const actionTarget = {
    slug: show.slug,
    title: displayTitle,
    startTime: show.startTime,
    endTime: show.endTime,
    venueName: show.venueName,
    cityZh: show.cityZh,
    address: show.address,
    artists: show.artists,
    priceMin: show.priceMin,
    priceMax: show.priceMax,
    ticketUrl: show.ticketUrl,
  };

  return (
    <div className="rr-cursor min-h-[100dvh] bg-[var(--rr-paper)] pb-[calc(72px+env(safe-area-inset-bottom))] text-[#161616] lg:pb-0">
      <SiteHeader locale={locale} path={`/shows/${encodeURIComponent(show.slug)}`} current="shows" />
      <main className="mx-auto max-w-[1440px] px-3 sm:px-5">
        <nav aria-label="breadcrumb" className="flex flex-wrap items-center gap-x-2 pt-4 text-[14px] font-medium text-[#161616]/60">
          <Link href={withLang('/shows', locale)} className="inline-flex min-h-7 items-center hover:text-[#E51919]">
            {t.pages.allShows}
          </Link>
          <span aria-hidden="true">/</span>
          <Link href={cityHref} className="inline-flex min-h-7 items-center hover:text-[#E51919]">
            {city}
          </Link>
        </nav>

        <article className="mt-5 grid gap-8 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-14">
          <div className="lg:sticky lg:top-24 lg:self-start">
            <div className="relative mx-auto max-w-[520px] p-1.5">
              <span aria-hidden="true" className={`${DOT} top-0 left-0`} />
              <span aria-hidden="true" className={`${DOT} top-0 right-0`} />
              <span aria-hidden="true" className={`${DOT} bottom-0 left-0`} />
              <span aria-hidden="true" className={`${DOT} right-0 bottom-0`} />
              <ExpandablePoster posterUrl={show.posterUrl} title={displayTitle} locale={locale}>
                <PosterFrame
                  posterUrl={show.posterUrl}
                  title={displayTitle}
                  imageWidth={720}
                  priority
                  transitionName="lumio-poster"
                  hotLabel={hotLabel}
                  hotSize="md"
                />
              </ExpandablePoster>
              <PosterTransitionTarget id={show.slug} />
            </div>
          </div>

          <div className="min-w-0">
            <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[18px] font-medium text-[#E51919] tabular-nums">
              <span>{formatCstDateTime(show.startTime, locale)}</span>
              {hotLabel && show.hotArtist && (
                <Link href={withLang(artistHref(show.hotArtist), locale)} className="inline-flex" aria-label={hotLabel}>
                  <HotTag label={hotLabel} size="sm" />
                </Link>
              )}
            </p>
            <h1
              data-print={displayTitle}
              className="rr-print mt-2 text-[36px] leading-[0.95] font-medium tracking-[-0.035em] break-words sm:text-[clamp(44px,5vw,80px)]"
            >
              {displayTitle}
            </h1>
            {displayTitle !== show.title && (
              <p className="mt-3 max-w-[62ch] text-[13px] leading-snug text-[#161616]/55">
                <span className="text-[#161616]/45">{t.extra.originalTitle}：</span>
                {show.title}
              </p>
            )}

            <ShowActions show={actionTarget} locale={locale} className="mt-5" />

            <dl className="mt-8 grid grid-cols-2 border-t border-[#161616]">
              <div className="col-span-2 border-b border-[#161616]/20 py-3">
                <dt className="text-[13px] text-[#161616]/55">{t.drawer.venueLabel}</dt>
                <dd className="mt-0.5 text-[18px] leading-snug font-medium">
                  <Link href={cityHref} className="inline-block py-0.5 underline decoration-1 underline-offset-[3px] hover:text-[#E51919]">
                    {city}
                  </Link>{' '}
                  · {show.venueName}
                </dd>
                {show.address && <dd className="mt-1 text-[14px] text-[#161616]/60">{show.address}</dd>}
              </div>
              <div className="border-b border-[#161616]/20 py-3 pr-3">
                <dt className="text-[13px] text-[#161616]/55">{t.drawer.admissionLabel}</dt>
                <dd className="mt-0.5 text-[18px] font-medium tabular-nums">
                  {formatPriceRange(show.priceMin, show.priceMax, t, locale)}
                </dd>
              </div>
              <div className="border-b border-l border-[#161616]/20 py-3 pl-3">
                <dt className="text-[13px] text-[#161616]/55">{t.drawer.sourceLabel}</dt>
                <dd className="mt-0.5 text-[18px] font-medium">{formatPlatformLabel(show.sourcePlatform, locale)}</dd>
              </div>
              <div className="col-span-2 border-b border-[#161616]/20 py-3">
                <dt className="text-[13px] text-[#161616]/55">{t.drawer.serialLabel}</dt>
                <dd className="mt-0.5 text-[14px] text-[#161616]/70 tabular-nums">{buildTicketSerial(show)}</dd>
              </div>
            </dl>

            {show.coordPrecision === 'city_fallback' && (
              <p className="mt-3 border-l-2 border-[#E51919] pl-2.5 text-[13px] leading-snug text-[#161616]/70">
                {t.drawer.coordNoteCityFallback}
              </p>
            )}

            {lineup.length > 0 && (
              <div className="mt-7">
                <h2 className="text-[13px] text-[#161616]/55">{t.drawer.artists}</h2>
                <ul className="mt-2 flex flex-wrap gap-1.5">
                  {lineup.map((artist) => (
                    <li key={artist}>
                      <Link
                        href={withLang(artistHref(artist), locale)}
                        className="rr-btn inline-flex min-h-9 items-center gap-1.5 border border-[#161616] px-2.5 py-1 text-[15px] font-medium"
                      >
                        {artist === show.hotArtist && hotLabel && <HotTag label={hotLabel} size="xs" />}
                        {artist}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {description && (
              <p className="mt-7 max-w-[62ch] text-[15px] leading-relaxed whitespace-pre-line text-[#161616]/80">
                {description}
              </p>
            )}

            <div className="mt-8 hidden flex-wrap gap-2 lg:flex">
              {show.ticketUrl ? (
                <TicketButton href={show.ticketUrl} label={isXhs ? t.list.viewPost : t.drawer.getTickets} size="lg" />
              ) : (
                <span className="inline-flex h-12 items-center border border-[#161616]/25 px-5 text-[15px] text-[#161616]/55">
                  {t.drawer.noTicketLink}
                </span>
              )}
              <a
                href={amapHref}
                target="_blank"
                rel="noopener noreferrer"
                className="rr-btn rr-press group inline-flex h-12 items-center gap-2 border border-[#161616] px-5 text-[16px] font-medium"
              >
                <Navigation className="h-4 w-4" aria-hidden="true" />
                <RollText>{t.drawer.openInAmap}</RollText>
              </a>
              <Link
                href={mapHref}
                className="rr-btn rr-press group inline-flex h-12 items-center gap-2 border border-[#161616] px-5 text-[16px] font-medium"
              >
                <MapPin className="h-4 w-4" aria-hidden="true" />
                <RollText>{t.pages.viewOnMap}</RollText>
              </Link>
            </div>
            <Link
              href={mapHref}
              className="mt-6 inline-flex min-h-9 items-center gap-1.5 text-[15px] font-medium underline decoration-1 underline-offset-[3px] hover:text-[#E51919] lg:hidden"
            >
              <MapPin className="h-4 w-4" aria-hidden="true" />
              {t.pages.viewOnMap}
            </Link>
          </div>
        </article>

        {atVenue.length > 0 && (
          <section className="mt-16">
            <h2 className="border-b border-[#161616] pb-2 text-[28px] leading-none font-medium tracking-[-0.02em]">
              {t.pages.moreAtVenue} · {show.venueName}
            </h2>
            <div className="mt-5 grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 lg:grid-cols-5">
              {atVenue.map((s) => (
                <ShowCard key={s.id} show={s} locale={locale} showCity={false} />
              ))}
            </div>
          </section>
        )}

        {inCity.length > 0 && (
          <section className="mt-16">
            <div className="flex items-baseline justify-between border-b border-[#161616] pb-2">
              <h2 className="text-[28px] leading-none font-medium tracking-[-0.02em]">{t.pages.moreInCity}</h2>
              <Link href={cityHref} className="inline-flex min-h-7 items-center text-[14px] font-medium underline decoration-1 underline-offset-[3px] hover:text-[#E51919]">
                {city}
              </Link>
            </div>
            <div className="mt-5 grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
              {inCity.map((s) => (
                <ShowCard key={s.id} show={s} locale={locale} showCity={false} />
              ))}
            </div>
          </section>
        )}
      </main>
      <SiteFooter locale={locale} />
      <script
        type="application/ld+json"
        // Event details for search engines; built from our own data, with < escaped
        dangerouslySetInnerHTML={{ __html: JSON.stringify(showJsonLd(show, displayTitle)).replace(/</g, '\\u003c') }}
      />

      {/* Phones and tablets: buy and directions stay in reach while reading */}
      <div className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-[1fr_auto] gap-2 border-t border-[#161616] bg-[var(--rr-paper)] px-3 pt-3 pb-[max(12px,env(safe-area-inset-bottom))] sm:px-5 lg:hidden">
        {show.ticketUrl ? (
          <TicketButton href={show.ticketUrl} label={isXhs ? t.list.viewPost : t.drawer.getTickets} />
        ) : (
          <span className="inline-flex h-11 items-center justify-center border border-[#161616]/25 px-3 text-[14px] text-[#161616]/55">
            {t.drawer.noTicketLink}
          </span>
        )}
        <a
          href={amapHref}
          target="_blank"
          rel="noopener noreferrer"
          className="rr-btn rr-press group inline-flex h-11 items-center justify-center gap-1.5 border border-[#161616] px-3 text-[15px] font-medium"
        >
          <Navigation className="h-4 w-4" aria-hidden="true" />
          <RollText>{t.drawer.openInAmap}</RollText>
        </a>
      </div>
    </div>
  );
}
