'use client';

import { useRouter } from 'next/navigation';
import { getMessages, type Locale } from '@/lib/i18n';
import { withLang } from '@/lib/site';
import { SubmitEventModal } from './SubmitEventModal';

/** The submission form, laid out in the /submit page; cancel goes back to the map. */
export function SubmitPageForm({ locale, defaultCity }: { locale: Locale; defaultCity: string }) {
  const router = useRouter();
  return (
    <SubmitEventModal
      open
      variant="page"
      onClose={() => router.push(withLang('/', locale))}
      defaultCity={defaultCity}
      locale={locale}
      t={getMessages(locale)}
    />
  );
}
