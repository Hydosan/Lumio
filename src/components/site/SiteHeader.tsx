import { IntentLink as Link } from './IntentLink';
import { getMessages, type Locale } from '@/lib/i18n';
import { withLang } from '@/lib/site';
import { LumioLogo } from '../brand/LumioLogo';
import { RollText } from '../ui/RollText';

interface SiteHeaderProps {
  locale: Locale;
  /** Path of this page (without ?lang), for the language switch. */
  path: string;
  current?: 'shows' | 'cities' | 'submit';
}

/** Paper band shared by the show, city and legal pages. */
export function SiteHeader({ locale, path, current }: SiteHeaderProps) {
  const t = getMessages(locale);
  const nav: Array<{ key: 'map' | 'shows' | 'cities' | 'submit'; label: string; href: string }> = [
    { key: 'map', label: t.pages.navMap, href: withLang('/', locale) },
    { key: 'shows', label: t.pages.navShows, href: withLang('/shows', locale) },
    { key: 'cities', label: t.pages.navCities, href: withLang('/cities', locale) },
    { key: 'submit', label: t.pages.navSubmit, href: withLang('/submit', locale) },
  ];

  return (
    <header className="sticky top-0 z-40 bg-[var(--rr-paper)] text-[#161616]">
      <div className="mx-auto flex h-14 max-w-[1440px] items-center justify-between gap-3 px-3 sm:h-16 sm:px-5">
        <div className="flex min-w-0 items-center gap-2.5 sm:gap-5">
          <Link
            href={withLang('/?home=1', locale)}
            className="rr-btn group shrink-0 border border-[#161616] px-2 py-1 text-[14px] font-medium sm:px-2.5"
          >
            <RollText>← {t.header.backHome}</RollText>
          </Link>
          <Link href={withLang('/?home=1', locale)} aria-label="LUMIO" className="-my-2 shrink-0">
            <LumioLogo title="" className="h-8 w-auto sm:h-11" />
          </Link>
        </div>

        <nav aria-label="LUMIO" className="flex items-center gap-2.5 text-[14px] font-medium sm:gap-6">
          {nav.map((item) => (
            <Link
              key={item.key}
              href={item.href}
              aria-current={current === item.key ? 'page' : undefined}
              className={`group ${current === item.key ? 'text-[#E51919]' : 'hover:text-[#E51919]'}`}
            >
              <RollText>{item.label}</RollText>
            </Link>
          ))}
          <span className="hidden items-center gap-1.5 sm:flex">
            <Link
              href={path}
              aria-current={locale === 'zh' ? 'true' : undefined}
              className={locale === 'zh' ? '' : 'opacity-45 hover:opacity-100'}
            >
              中
            </Link>
            <span className="opacity-35">/</span>
            <Link
              href={withLang(path, 'en')}
              aria-current={locale === 'en' ? 'true' : undefined}
              className={locale === 'en' ? '' : 'opacity-45 hover:opacity-100'}
            >
              EN
            </Link>
          </span>
        </nav>
      </div>
      <div className="mx-3 h-px bg-[#161616] sm:mx-5" aria-hidden="true" />
    </header>
  );
}
