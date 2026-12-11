import type { ReactNode } from 'react';

interface RollTextProps {
  children: ReactNode;
  className?: string;
}

/**
 * Hover "roll": the label slides up and an identical copy rolls in from
 * below. The parent needs the `group` class; the copy is hidden from
 * assistive tech so the label is only read once.
 */
export function RollText({ children, className }: RollTextProps) {
  return (
    <span className={`rr-roll relative inline-flex overflow-hidden ${className ?? ''}`}>
      <span className="rr-roll-a block">{children}</span>
      <span className="rr-roll-b absolute inset-x-0 top-full block" aria-hidden="true">
        {children}
      </span>
    </span>
  );
}
