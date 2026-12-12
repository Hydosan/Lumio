'use client';

import { useRouter } from 'next/navigation';
import type { ComponentProps } from 'react';
import { startPosterTransition } from '@/lib/client/view-transition';
import { IntentLink } from './IntentLink';

/**
 * Link whose poster (the element marked data-vt-poster inside it) grows
 * into the next page's poster. Prefetches on intent, like IntentLink.
 */
export function TransitionLink({ href, onClick, ...rest }: ComponentProps<typeof IntentLink>) {
  const router = useRouter();
  return (
    <IntentLink
      href={href}
      {...rest}
      onClick={(e) => {
        onClick?.(e);
        if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        const poster = e.currentTarget.querySelector<HTMLElement>('[data-vt-poster]');
        if (!poster || !('startViewTransition' in document)) return;
        e.preventDefault();
        startPosterTransition(poster, () => router.push(href), 700);
      }}
    />
  );
}
