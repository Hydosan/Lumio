import { getLegalDoc, type LegalKey } from '@/lib/legal';
import { langFromSearchParams, LEGAL_UPDATED, type PageSearchParams } from '@/lib/site';
import { SiteFooter } from './SiteFooter';
import { SiteHeader } from './SiteHeader';

/** A legal document set on paper: big title, short lede, numbered sections. */
export async function LegalContent({ docKey, searchParams }: { docKey: LegalKey; searchParams: PageSearchParams }) {
  const locale = langFromSearchParams(await searchParams);
  const doc = getLegalDoc(docKey, locale);
  return (
    <div className="rr-cursor min-h-[100dvh] bg-[var(--rr-paper)] text-[#161616]">
      <SiteHeader locale={locale} path={`/${docKey}`} />
      <main className="mx-auto max-w-[1440px] px-3 sm:px-5">
        <div className="grid gap-8 pt-8 sm:pt-14 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-14">
          <div className="lg:sticky lg:top-24 lg:self-start">
            <h1 className="text-[44px] leading-[0.9] font-medium tracking-[-0.04em] sm:text-[clamp(56px,6vw,96px)]">
              {doc.title}
            </h1>
            <p className="mt-4 text-[13px] text-[#161616]/55">
              {locale === 'zh' ? '更新于' : 'Updated'} {LEGAL_UPDATED}
            </p>
          </div>
          <div className="max-w-[64ch]">
            <p className="text-[20px] leading-snug font-medium tracking-[-0.01em]">{doc.lede}</p>
            <ol className="mt-8 border-t border-[#161616]">
              {doc.sections.map((section, i) => (
                <li key={section.heading} className="border-b border-[#161616]/20 py-6">
                  <h2 className="flex gap-3 text-[20px] font-medium tracking-[-0.01em]">
                    <span className="text-[#E51919] tabular-nums">{String(i + 1).padStart(2, '0')}</span>
                    {section.heading}
                  </h2>
                  {section.body.map((para) => (
                    <p key={para} className="mt-3 text-[15px] leading-relaxed text-[#161616]/80">
                      {para}
                    </p>
                  ))}
                </li>
              ))}
            </ol>
          </div>
        </div>
      </main>
      <SiteFooter locale={locale} />
    </div>
  );
}
