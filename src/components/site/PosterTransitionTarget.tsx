'use client';

import { useLayoutEffect } from 'react';
import { settlePosterTransition } from '@/lib/client/view-transition';

/** Rendered by a view whose poster a tapped card grows into. */
export function PosterTransitionTarget({ id }: { id: string }) {
  useLayoutEffect(() => {
    settlePosterTransition();
  }, [id]);
  return null;
}
