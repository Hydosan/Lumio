import Link from 'next/link';
import { Search, X } from 'lucide-react';
import type { DatePreset, EventTypeFilter } from '@/lib/events/filters';
import type { PriceFilter } from '@/lib/events/server';
import type { CityCountItem } from '@/lib/events/types';
import { getMessages, type Locale } from '@/lib/i18n';
import { FilterSheet } from './FilterSheet';

export interface ShowFilterState {
  city: string | null;
  type: EventTypeFilter;
  date: DatePreset;
  price: PriceFilter;
  q: string;
}

type FilterKey = 'city' | 'type' | 'date' | 'price' | 'q';

/** /shows URL for the current filters with some of them changed. */
function hrefWith(state: ShowFilterState, locale: Locale, changes: Partial<Record<FilterKey, string | null>>): string {
  const merged: Record<FilterKey, string | null> = {
    city: state.city,
    type: state.type,
    date: state.date,
    price: state.price,
    q: state.q || null,
    ...changes,
  };
  const qs = new URLSearchParams();
  if (locale === 'en') qs.set('lang', 'en');
  for (const key of ['city', 'date', 'type', 'price', 'q'] as const) {
    const value = merged[key];
    if (value && value !== 'all') qs.set(key, value);
  }
  const str = qs.toString();
  return str ? `/shows?${str}` : '/shows';
}

function Chip({ href, active, children }: { href: string; active: boolean; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      scroll={false}
      aria-current={active ? 'true' : undefined}
      className={`rr-press inline-flex shrink-0 items-baseline gap-1.5 border px-2.5 py-1.5 text-[14px] font-medium whitespace-nowrap transition-colors sm:py-1 ${
        active
          ? 'border-[#161616] bg-[#161616] text-[#efefef]'
          : 'border-[#161616]/30 hover:border-[#161616]'
      }`}
    >
      {children}
    </Link>
  );
}

/** Cities shown before "More cities": two rows on a laptop. */
const TOP_CITIES = 11;

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-1 gap-2 border-b border-[#161616]/20 py-3 sm:grid-cols-[72px_minmax(0,1fr)] sm:items-center sm:py-2">
      <span className="text-[13px] text-[#161616]/55">{label}</span>
      <div className="flex flex-wrap gap-1.5">{children}</div>
    </div>
  );
}

/** Filter bar for the /shows page: plain links and a GET form, no client JS. */
export function ShowFilters({
  state,
  cities,
  locale,
  count,
}: {
  state: ShowFilterState;
  cities: CityCountItem[];
  locale: Locale;
  count: number;
}) {
  const t = getMessages(locale);
  const active = Boolean(state.city || state.type !== 'all' || state.date !== 'all' || state.price !== 'all' || state.q);
  // The busiest cities, and the selected one wherever it ranks; the rest fold away
  const withShows = cities.filter((c) => c.count > 0);
  const topCities = withShows.slice(0, TOP_CITIES);
  const picked = state.city ? cities.find((c) => c.cityZh === state.city) : undefined;
  if (picked && !topCities.includes(picked)) topCities.push(picked);
  const moreCities = withShows.filter((c) => !topCities.includes(c));
  const dates: Array<[DatePreset, string]> = [
    ['all', t.pages.anyTime],
    ['tonight', t.filters.tonight],
    ['weekend', t.filters.weekend],
    ['30d', t.filters.next30d],
  ];
  const types: Array<[EventTypeFilter, string]> = [
    ['all', t.pages.anyType],
    ['livehouse', t.filters.livehouse],
    ['concert', t.filters.concert],
    ['festival', t.filters.festival],
  ];
  const prices: Array<[PriceFilter, string]> = [
    ['all', t.pages.anyPrice],
    ['free', t.pages.priceFree],
    ['150', t.pages.priceUnder.replace('{n}', '150')],
    ['300', t.pages.priceUnder.replace('{n}', '300')],
  ];

  const cityLabel = state.city
    ? (cities.find((c) => c.cityZh === state.city)?.[locale === 'zh' ? 'cityZh' : 'cityEn'] ?? state.city)
    : null;
  const summary: Array<{ key: string; label: string; href: string }> = [];
  if (cityLabel) summary.push({ key: 'city', label: cityLabel, href: hrefWith(state, locale, { city: null }) });
  if (state.date !== 'all')
    summary.push({ key: 'date', label: dates.find(([v]) => v === state.date)?.[1] ?? '', href: hrefWith(state, locale, { date: null }) });
  if (state.type !== 'all')
    summary.push({ key: 'type', label: types.find(([v]) => v === state.type)?.[1] ?? '', href: hrefWith(state, locale, { type: null }) });
  if (state.price !== 'all')
    summary.push({ key: 'price', label: prices.find(([v]) => v === state.price)?.[1] ?? '', href: hrefWith(state, locale, { price: null }) });

  return (
    <div className="mt-6">
      <form action="/shows" method="get" role="search" className="flex h-11 items-center gap-2 border-b border-[#161616] focus-within:border-[#E51919]">
        {locale === 'en' && <input type="hidden" name="lang" value="en" />}
        {state.city && <input type="hidden" name="city" value={state.city} />}
        {state.date !== 'all' && <input type="hidden" name="date" value={state.date} />}
        {state.type !== 'all' && <input type="hidden" name="type" value={state.type} />}
        {state.price !== 'all' && <input type="hidden" name="price" value={state.price} />}
        <Search className="h-4 w-4 shrink-0 text-[#161616]/60" aria-hidden="true" />
        <input
          type="search"
          name="q"
          defaultValue={state.q}
          placeholder={t.pages.searchPlaceholder}
          enterKeyHint="search"
          aria-label={t.pages.searchPlaceholder}
          className="h-full min-w-0 flex-1 bg-transparent text-[16px] font-medium placeholder:text-[#161616]/40 focus:outline-none"
        />
        <button type="submit" className="rr-btn group shrink-0 cursor-pointer border border-[#161616] px-2.5 py-1 text-[14px] font-medium">
          {t.pages.searchBtn}
        </button>
      </form>

      <FilterSheet
        label={t.pages.filtersBtn}
        activeCount={summary.length}
        resultsLabel={t.pages.showResults.replace('{n}', String(count))}
        summary={summary.map((item) => (
          <Link
            key={item.key}
            href={item.href}
            scroll={false}
            className="rr-press inline-flex h-9 shrink-0 items-center gap-1 border border-[#161616] px-2.5 text-[14px] font-medium whitespace-nowrap"
          >
            {item.label}
            <X className="h-3 w-3" aria-hidden="true" />
          </Link>
        ))}
      >
      <div className="sm:mt-2">
        <Row label={t.pages.filterCity}>
          <Chip href={hrefWith(state, locale, { city: null })} active={!state.city}>
            {t.pages.allCities}
          </Chip>
          {topCities.map((c) => (
            <Chip key={c.cityZh} href={hrefWith(state, locale, { city: c.cityZh })} active={state.city === c.cityZh}>
              <span>{locale === 'zh' ? c.cityZh : c.cityEn}</span>
              <span className="text-[12px] opacity-55 tabular-nums">{c.count}</span>
            </Chip>
          ))}
          {moreCities.length > 0 && (
            <>
              {/* No-JS toggle: the checkbox reveals the quieter cities after it */}
              <input id="more-cities" type="checkbox" className="peer sr-only" />
              <label
                htmlFor="more-cities"
                className="rr-press inline-flex shrink-0 cursor-pointer items-baseline gap-1.5 border border-dashed border-[#161616]/40 px-2.5 py-1.5 text-[14px] font-medium whitespace-nowrap text-[#161616]/65 peer-checked:hidden peer-focus-visible:outline-2 peer-focus-visible:outline-[#E51919] hover:border-[#161616] sm:py-1"
              >
                {t.filters.moreCities}
                <span className="text-[12px] tabular-nums">+{moreCities.length}</span>
              </label>
              {moreCities.map((c) => (
                <span key={c.cityZh} className="hidden peer-checked:inline-flex">
                  <Chip href={hrefWith(state, locale, { city: c.cityZh })} active={false}>
                    <span>{locale === 'zh' ? c.cityZh : c.cityEn}</span>
                    <span className="text-[12px] opacity-55 tabular-nums">{c.count}</span>
                  </Chip>
                </span>
              ))}
            </>
          )}
        </Row>
        <Row label={t.pages.filterDate}>
          {dates.map(([value, label]) => (
            <Chip key={value} href={hrefWith(state, locale, { date: value })} active={state.date === value}>
              {label}
            </Chip>
          ))}
        </Row>
        <Row label={t.pages.filterType}>
          {types.map(([value, label]) => (
            <Chip key={value} href={hrefWith(state, locale, { type: value })} active={state.type === value}>
              {label}
            </Chip>
          ))}
        </Row>
        <Row label={t.pages.filterPrice}>
          {prices.map(([value, label]) => (
            <Chip key={value} href={hrefWith(state, locale, { price: value })} active={state.price === value}>
              {label}
            </Chip>
          ))}
        </Row>
      </div>
      </FilterSheet>

      {active && (
        <Link
          href={hrefWith(state, locale, { city: null, type: null, date: null, price: null, q: null })}
          scroll={false}
          className="mt-3 hidden items-center gap-1 text-[14px] font-medium underline sm:inline-flex decoration-1 underline-offset-[3px] hover:text-[#E51919]"
        >
          <X className="h-3.5 w-3.5" aria-hidden="true" />
          {t.pages.clearFilters}
        </Link>
      )}
    </div>
  );
}
