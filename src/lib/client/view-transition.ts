'use client';

/**
 * Poster "morph": the tapped poster grows into the poster of the view it
 * opens, using the View Transitions API where the browser has it. The new
 * view calls settlePosterTransition() once its poster is in the DOM.
 */
export const POSTER_TRANSITION_NAME = 'lumio-poster';

type DocWithVT = Document & {
  startViewTransition?: (update: () => Promise<void>) => { finished: Promise<void> };
};

let pending: (() => void) | null = null;

function reducedMotion(): boolean {
  return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
}

export function startPosterTransition(source: HTMLElement | null, update: () => void, maxWaitMs = 650): void {
  const doc = document as DocWithVT;
  if (!doc.startViewTransition || !source || reducedMotion()) {
    update();
    return;
  }
  pending?.();
  source.style.viewTransitionName = POSTER_TRANSITION_NAME;
  const transition = doc.startViewTransition(
    () =>
      new Promise<void>((resolve) => {
        const finish = () => {
          clearTimeout(timer);
          if (pending === finish) pending = null;
          resolve();
        };
        const timer = setTimeout(finish, maxWaitMs);
        pending = finish;
        update();
      }),
  );
  transition.finished.finally(() => {
    source.style.viewTransitionName = '';
  });
}

/** Called by the destination view after its poster has rendered. */
export function settlePosterTransition(): void {
  pending?.();
}

export function hasPendingPosterTransition(): boolean {
  return pending !== null;
}
