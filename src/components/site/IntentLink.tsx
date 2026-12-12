'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { forwardRef, type ComponentProps } from 'react';

/**
 * Link that prefetches when the visitor shows intent (hover, keyboard focus
 * or touch) instead of whenever it scrolls into view. Show pages and the map
 * are server-rendered per request, so viewport prefetching a list of cards
 * cost one Worker request and database query per card.
 */
export const IntentLink = forwardRef<HTMLAnchorElement, ComponentProps<typeof Link> & { href: string }>(
  function IntentLink({ href, onMouseEnter, onTouchStart, onFocus, ...rest }, ref) {
    const router = useRouter();
    const warm = () => {
      try {
        router.prefetch(href);
      } catch {
        // Prefetch is a hint; navigation still works without it
      }
    };
    return (
      <Link
        ref={ref}
        href={href}
        prefetch={false}
        {...rest}
        onMouseEnter={(e) => {
          onMouseEnter?.(e);
          warm();
        }}
        onTouchStart={(e) => {
          onTouchStart?.(e);
          warm();
        }}
        onFocus={(e) => {
          onFocus?.(e);
          warm();
        }}
      />
    );
  },
);
