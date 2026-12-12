'use client';

import { useCallback, useSyncExternalStore } from 'react';

/** "Want to go" shows, kept on this device only (localStorage). */
const KEY = 'lumio:saved';
const EVENT = 'lumio:saved-change';
const EMPTY: readonly string[] = [];

let cacheRaw: string | null = null;
let cacheList: readonly string[] = EMPTY;

function read(): readonly string[] {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(KEY);
  } catch {
    return EMPTY;
  }
  if (raw === cacheRaw) return cacheList;
  cacheRaw = raw;
  try {
    const parsed = raw ? (JSON.parse(raw) as unknown) : [];
    cacheList = Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : EMPTY;
  } catch {
    cacheList = EMPTY;
  }
  return cacheList;
}

function subscribe(onChange: () => void): () => void {
  window.addEventListener('storage', onChange);
  window.addEventListener(EVENT, onChange);
  return () => {
    window.removeEventListener('storage', onChange);
    window.removeEventListener(EVENT, onChange);
  };
}

export function toggleSavedShow(slug: string): boolean {
  const current = read();
  const next = current.includes(slug) ? current.filter((s) => s !== slug) : [slug, ...current].slice(0, 200);
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // Private mode: nothing is kept
  }
  window.dispatchEvent(new Event(EVENT));
  return next.includes(slug);
}

export function useSavedShows(): { saved: readonly string[]; isSaved: (slug: string) => boolean; toggle: (slug: string) => boolean } {
  const saved = useSyncExternalStore(subscribe, read, () => EMPTY);
  const isSaved = useCallback((slug: string) => saved.includes(slug), [saved]);
  return { saved, isSaved, toggle: toggleSavedShow };
}
