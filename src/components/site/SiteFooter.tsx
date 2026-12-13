import Link from 'next/link';
import type { Locale } from '@/lib/i18n';
import { withLang } from '@/lib/site';

const COPY = {
  zh: {
    privacy: '隐私政策',
    terms: '服务条款',
    copyright: '版权与下架',
    disclaimer: 'LUMIO 不售票。演出信息整理自公开渠道，时间、票价与购票以主办方和官方平台为准。',
    rights: '保留所有权利',
  },
  en: {
    privacy: 'Privacy',
    terms: 'Terms',
    copyright: 'Copyright & takedown',
    disclaimer:
      'LUMIO does not sell tickets. Listings are gathered from public sources; the organiser and the official ticketing platform have the final word on times, prices and tickets.',
    rights: 'All rights reserved',
  },
} as const;

interface SiteFooterProps {
  locale: Locale;
  /** `bar` is a single quiet line for full-screen pages like the landing. */
  variant?: 'full' | 'bar';
  className?: string;
}

export function SiteFooter({ locale, variant = 'full', className }: SiteFooterProps) {
  const c = COPY[locale];
  const year = 2026;
  const links = (
    <>
      <Link href={withLang('/privacy', locale)} className="inline-flex min-h-6 items-center hover:text-[#E51919]">
        {c.privacy}
      </Link>
      <Link href={withLang('/terms', locale)} className="inline-flex min-h-6 items-center hover:text-[#E51919]">
        {c.terms}
      </Link>
      <Link href={withLang('/copyright', locale)} className="inline-flex min-h-6 items-center hover:text-[#E51919]">
        {c.copyright}
      </Link>
    </>
  );

  if (variant === 'bar') {
    return (
      <footer className={`flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px] font-medium ${className ?? ''}`}>
        <span className="opacity-60">© {year} LUMIO</span>
        {links}
      </footer>
    );
  }

  return (
    <footer className={`mx-auto max-w-[1440px] px-3 pt-10 pb-8 text-[#161616] sm:px-5 ${className ?? ''}`}>
      <div className="h-px bg-[#161616]" aria-hidden="true" />
      <div className="mt-4 flex flex-col gap-4 text-[13px] sm:flex-row sm:items-start sm:justify-between">
        <p className="max-w-[60ch] leading-relaxed text-[#161616]/65">{c.disclaimer}</p>
        <nav aria-label={c.terms} className="flex shrink-0 flex-wrap gap-x-5 gap-y-1 font-medium">
          {links}
        </nav>
      </div>
      <p className="mt-6 text-[12px] text-[#161616]/50">
        © {year} LUMIO · {c.rights}
      </p>
    </footer>
  );
}
