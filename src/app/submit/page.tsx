import type { Metadata } from 'next';
import { Suspense } from 'react';
import { PageFallback } from '@/components/site/PageFallback';
import { SiteFooter } from '@/components/site/SiteFooter';
import { SiteHeader } from '@/components/site/SiteHeader';
import { SubmitPageForm } from '@/components/submit/SubmitPageForm';
import { resolveChinaCity } from '@/lib/cities';
import { getMessages } from '@/lib/i18n';
import { langFromSearchParams, type PageSearchParams } from '@/lib/site';

export const metadata: Metadata = {
  title: '投稿 · LUMIO',
  description: 'Submit a hip-hop or rap show in China to LUMIO.',
};

export default function SubmitPage({ searchParams }: { searchParams: PageSearchParams }) {
  return (
    <Suspense fallback={<PageFallback />}>
      <SubmitContent searchParams={searchParams} />
    </Suspense>
  );
}

async function SubmitContent({ searchParams }: { searchParams: PageSearchParams }) {
  const params = await searchParams;
  const locale = langFromSearchParams(params);
  const t = getMessages(locale);
  const rawCity = typeof params.city === 'string' ? params.city : '';
  const defaultCity = resolveChinaCity(rawCity)?.cityZh ?? 'all';

  return (
    <div className="rr-cursor min-h-[100dvh] bg-[var(--rr-paper)] text-[#161616]">
      <SiteHeader locale={locale} path="/submit" current="submit" />
      <main className="mx-auto grid max-w-[1440px] gap-8 px-3 pb-16 sm:px-5 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-14">
        <div className="pt-8 sm:pt-14 lg:sticky lg:top-16 lg:self-start">
          <h1 data-print={t.pages.submitTitle} className="rr-print text-[44px] leading-[0.9] font-medium tracking-[-0.04em] sm:text-[clamp(64px,7vw,112px)]">
            {t.pages.submitTitle}
          </h1>
          <p className="mt-4 max-w-[40ch] text-[16px] leading-snug text-[#161616]/70">{t.pages.submitLede}</p>
        </div>
        <div className="min-w-0 lg:pt-14">
          <SubmitPageForm locale={locale} defaultCity={defaultCity} />
        </div>
      </main>
      <SiteFooter locale={locale} />
    </div>
  );
}
