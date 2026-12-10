import { MESSAGES, type Locale, type Messages } from './messages';

export type { Locale, Messages };

export function normalizeLocale(input: string | null | undefined): Locale {
  return input === 'en' ? 'en' : 'zh';
}

export function getMessages(locale: Locale): Messages {
  return MESSAGES[locale];
}
