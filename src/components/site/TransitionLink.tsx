'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type { ComponentProps } from 'react';
import { startPosterTransition } from '@/lib/client/view-transition';

/**
 * Link whose poster (the element marked data-vt-poster inside it) grows
 * into the next page's poster.
 */
export function TransitionLink({ href, onClick, ...rest }: ComponentProps<typeof Link> & { href: string }) {
  const router = useRouter();
  return (
    <Link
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
