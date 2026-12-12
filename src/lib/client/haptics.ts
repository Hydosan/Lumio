'use client';

/** A short tick on phones that support it (Android); silent elsewhere. */
export function haptic(ms = 8): void {
  try {
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) navigator.vibrate(ms);
  } catch {
    // Not allowed before a user gesture, or unsupported
  }
}
