import type { EventListItem } from './types';

/**
 * Readable show titles. Showstart titles are promoter copy: the city stop, the
 * guest list, a leading date and promo brackets all packed into one line, and
 * the page already shows city, date and line-up on their own. These helpers
 * derive a short title for display; the original stays in `title` for search
 * and for the "original title" line on the show page.
 */

const CJK = /[㐀-鿿]/;
const CJK_G = /[㐀-鿿]/g;
const SEP = '[\\s\\-－—–·・|｜/／:：,，、~～]';
const EDGE_SEPARATORS = new RegExp(`^${SEP}+|${SEP}+$`, 'g');

function normalizeSpaces(s: string): string {
  return s.replace(/[ 　]/g, ' ').replace(/\s+/g, ' ').trim();
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Short Chinese display title: no city stop, guest list, leading date or promo brackets. */
export function cleanShowTitle(title: string, cityZh?: string | null): string {
  const original = normalizeSpaces(title);
  let t = original;

  // Date tokens: "12.17 ", "12.20 | ", "1.23 | ", "12/19 ", "redpower12.25"
  t = t.replace(/^\d{1,2}[./月]\d{1,2}日?\s*(?:[|｜·\-—]\s*)?/, '');
  t = t.replace(/(?<![\d.])(?:1[0-2]|0?[1-9])\.(?:3[01]|[12]\d|0?[1-9])(?![\d.])/g, ' ');

  // Guest lists run to the end of the line: "嘉宾：A&B", "| 嘉宾A", "特邀嘉宾：…"
  t = t.replace(new RegExp(`${SEP}*[（(［\\[]?\\s*(?:特邀)?嘉宾.*$`), '');

  // Bilingual titles: keep the first half of "中文 —— English"
  const halves = t.split(/\s*——\s*/);
  if (halves.length > 1 && halves[0].length >= 4) t = halves[0];

  // City stop: "-成都站", "广州站", "（佛山站）", "苏州收官站", "·广州" at a boundary
  if (cityZh) {
    const city = escapeRegExp(cityZh);
    t = t.replace(new RegExp(`${SEP}*[（(]?${city}(?:收官|先导|首|终)?站[)）]?`, 'g'), ' ');
    t = t.replace(new RegExp(`${SEP}+${city}(?=$|${SEP})`, 'g'), ' ');
  }
  // Any other "XX站" left at the very end (a stop named differently from the city)
  t = t.replace(new RegExp(`${SEP}+[\\u3400-\\u9fff]{2,4}站$`), '');

  // Asides about the theme or the tour leg
  t = t.replace(/[（(][^（()）]*(?:主题|巡演|专场|嘉宾)[^（()）]*[)）]/g, ' ');

  // Promo brackets 【…】: drop them, unless they are the whole name
  const withoutPromo = t.replace(/【[^】]*】/g, ' ');
  t = normalizeSpaces(withoutPromo).replace(EDGE_SEPARATORS, '').length >= 4 ? withoutPromo : t.replace(/[【】]/g, ' ');

  t = normalizeSpaces(t)
    .replace(/[!！]+(?=\s|$)/g, '')
    .replace(/\s*([|｜])\s*/g, ' $1 ')
    .replace(EDGE_SEPARATORS, '')
    .trim();

  return t.length >= 2 ? t : original;
}

const GLOSSARY: Array<[RegExp, string]> = [
  [/中文说唱派对/g, ' Chinese Rap Party '],
  [/说唱派对/g, ' Rap Party '],
  [/说唱封箱派对/g, ' Year-End Rap Party '],
  [/嘻哈派对/g, ' Hip-Hop Party '],
  [/个人巡回演唱会|巡回演唱会/g, ' Tour '],
  [/个人专场/g, ' Solo Show '],
  [/特别专场/g, ' Special Show '],
  [/联合专场/g, ' Joint Show '],
  [/专场/g, ' Show '],
  [/巡演|巡回/g, ' Tour '],
  [/演唱会/g, ' Concert '],
  [/音乐节/g, ' Festival '],
  [/音乐嘉年华|嘉年华/g, ' Carnival '],
  [/跨年夜?/g, ' NYE '],
  [/圣诞(?:特别版|特辑)?/g, ' Christmas '],
  [/元旦/g, ' New Year '],
  [/新年/g, ' New Year '],
  [/派对/g, ' Party '],
  [/街头/g, ' Street '],
  [/说唱/g, ' Rap '],
  [/限定/g, ' Limited '],
  [/特别企划/g, ' Special '],
  [/生日/g, ' Birthday '],
];

/** Party brands, organisers and labels listed as artists; never a headliner. */
const BRAND = /派对|说唱演出|party|筹备|音乐$|厂牌|^出来玩|whynot|redpower|撑台脚/i;

export function isBrandName(name: string): boolean {
  return BRAND.test(name);
}

/**
 * The Latin part of a name like "陈苛铭DiorGoFlex" ("DiorGoFlex"). Short Latin
 * parts are not the name on their own ("绵阳Star", "TuTu图图"), so those and
 * all-Chinese names stay whole.
 */
export function artistLatin(name: string): string {
  const whole = normalizeSpaces(name);
  const clean = whole.replace(/\*+/g, ' ');
  const runs = clean.match(/[A-Za-z0-9][A-Za-z0-9 .'&\-_!]*[A-Za-z0-9!.]|[A-Za-z]{2,}/g) ?? [];
  const best = runs.map((r) => r.trim()).filter((r) => /[A-Za-z]{2,}/.test(r)).sort((a, b) => b.length - a.length)[0];
  if (!best) return whole;
  return best.replace(/[^A-Za-z]/g, '').length >= 5 ? best : whole;
}

function cjkCount(s: string): number {
  return (s.match(CJK_G) ?? []).length;
}

/**
 * Lookup keys for an artist name: the whole name, its Latin part and its
 * Chinese part ("陈苛铭DiorGoFlex" → 陈苛铭diorgoflex, diorgoflex, 陈苛铭).
 * Lower-case, so names match however a title spells them.
 */
export function artistKeys(name: string): string[] {
  const whole = normalizeSpaces(name).toLowerCase();
  const keys = new Set<string>([whole]);
  for (const m of whole.match(/[a-z0-9][a-z0-9 .\-_!']{2,}/g) ?? []) keys.add(m.trim());
  for (const m of whole.match(/[\u3400-\u9fff]{2,}/g) ?? []) keys.add(m);
  return [...keys].filter((k) => k.length >= 2 && /[a-z\u3400-\u9fff]/.test(k));
}

/** Whether a title names this artist. */
export function titleNamesArtist(title: string, name: string): boolean {
  const t = normalizeSpaces(title).toLowerCase();
  return artistKeys(name).some((k) => t.includes(k));
}

/** Artists named in the title first (the headliners), then the rest; no duplicates. */
export function orderedArtists(ev: Pick<EventListItem, 'title' | 'artists'>): string[] {
  const unique = [...new Set(ev.artists.map(normalizeSpaces))].filter(Boolean);
  const named = unique.filter((a) => titleNamesArtist(ev.title, a));
  return [...named, ...unique.filter((a) => !named.includes(a))];
}

/** Tidies text after Chinese has been taken out: empty brackets, lone x / &, stray marks. */
function tidyLatin(s: string): string {
  let t = s;
  for (let i = 0; i < 2; i++) {
    t = t
      .replace(/[「『《“"（(［[]\s*[^A-Za-z0-9「『《“"（(［[]*?\s*[」』》”"）)］\]]/g, ' ')
      .replace(/(^|\s)[x×X](?=\s|$)/g, ' ')
      .replace(/[？?！!]+(?=\s|$)/g, ' ')
      .replace(/(^|\s)[&·・\-|｜](?=\s|$)/g, ' ');
    t = normalizeSpaces(t).replace(EDGE_SEPARATORS, '');
  }
  return t.replace(/\s*&\s*/g, ' & ');
}

/** Last pass on any English title: doubled or dangling "&", padded brackets. */
function finishEnglish(s: string): string {
  return normalizeSpaces(
    s
      .replace(/(?:\s*&\s*){2,}/g, ' & ')
      .replace(/([[［「『《“(（])\s+/g, '$1')
      .replace(/\s+([\]］」』》”)）])/g, '$1')
      .replace(/(?:\s*[&/|｜\-—]\s*)+$/, '')
      .replace(/^(?:\s*[&/|｜\-—]\s*)+/, ''),
  );
}

/** English display title: the stored English title, else a translated, bilingual or line-up title. */
export function englishShowTitle(ev: Pick<EventListItem, 'title' | 'titleEn' | 'artists' | 'cityZh' | 'eventType'>): string {
  if (ev.titleEn?.trim()) return normalizeSpaces(ev.titleEn);
  const zh = cleanShowTitle(ev.title, ev.cityZh);
  let en = zh;
  for (const [pattern, word] of GLOSSARY) en = en.replace(pattern, word);
  en = normalizeSpaces(en).replace(EDGE_SEPARATORS, '');
  if (!CJK.test(en)) return tidyLatin(en);

  // Chinese left only inside artist names reads fine: names stay as written
  let leftover = en;
  for (const a of ev.artists) leftover = leftover.split(normalizeSpaces(a)).join('');
  if (cjkCount(leftover) <= 2) return en;

  // Bilingual titles: the English words alone usually read as the title
  const latinOnly = tidyLatin(en.replace(/[\u3400-\u9fff]+/g, ' '));
  const latinWords = latinOnly.match(/[A-Za-z]{2,}/g) ?? [];
  const glossaryWords = new Set(GLOSSARY.map(([, w]) => w.trim()).join(' ').split(' '));
  const ownWords = latinWords.filter((w) => !glossaryWords.has(w));
  if (ownWords.join('').length >= 6 && latinWords.length >= 2) return latinOnly;

  // Otherwise: the headliners, then what kind of show it is
  const headliners = orderedArtists(ev).filter((a) => !isBrandName(a)).slice(0, 3).map(artistLatin);
  if (headliners.length === 0) return latinWords.length >= 2 ? latinOnly : en;
  const year = /(?<!\d)(20\d\d)(?!\d)/.exec(zh)?.[1];
  const kind =
    ev.eventType === 'festival'
      ? 'Festival'
      : / Tour\b/.test(` ${en}`)
        ? year ? `${year} Tour` : 'Tour'
        : /Birthday/.test(en)
          ? 'Birthday Show'
          : /Christmas/.test(en)
            ? 'Christmas Show'
            : /NYE/.test(en)
              ? 'NYE Show'
              : /Rap Party/.test(en)
                ? 'Rap Party'
                : 'Live';
  return `${headliners.join(' & ')} ${kind}`;
}

const memo = { zh: new WeakMap<object, string>(), en: new WeakMap<object, string>() };

/** The title to show for a show in a given language (memoised per object). */
export function showTitle(
  ev: Pick<EventListItem, 'title' | 'titleEn' | 'artists' | 'cityZh' | 'eventType'>,
  locale: 'zh' | 'en',
): string {
  const cache = memo[locale];
  const hit = cache.get(ev);
  if (hit !== undefined) return hit;
  const value = locale === 'en' ? finishEnglish(englishShowTitle(ev)) : cleanShowTitle(ev.title, ev.cityZh);
  cache.set(ev, value);
  return value;
}

/**
 * Descriptions built by the Showstart import only repeat the date, venue,
 * line-up and price shown right above them; real ones (submissions, admin
 * edits) are kept.
 */
export function usefulDescription(description: string | null | undefined): string | null {
  const d = description?.trim();
  if (!d) return null;
  if (/^演出时间[:：]/.test(d) && d.includes(' | ')) return null;
  return d;
}
