import { useId } from 'react';
import { BURST, BURST_CENTER, LETTERS, O_COUNTER } from './logoPaths';

interface LumioLogoProps {
  className?: string;
  /** Accessible name; pass an empty string when the logo sits inside a labelled link. */
  title?: string;
}

export function LumioLogo({ className, title = 'LUMIO' }: LumioLogoProps) {
  const maskId = `lumio-o-${useId().replace(/:/g, '')}`;
  return (
    <svg
      viewBox="-6 -15 124 54"
      className={className}
      fill="currentColor"
      role={title ? 'img' : undefined}
      aria-label={title || undefined}
      aria-hidden={title ? undefined : true}
    >
      <defs>
        <mask id={maskId} maskUnits="userSpaceOnUse" x="-20" y="-20" width="160" height="80">
          <rect x="-20" y="-20" width="160" height="80" fill="#fff" />
          <path d={O_COUNTER} fill="#000" />
        </mask>
      </defs>
      <g transform="translate(5 0) skewX(-13)" mask={`url(#${maskId})`}>
        <path d={BURST} />
        {LETTERS.map((d) => (
          <path key={d} d={d} />
        ))}
      </g>
    </svg>
  );
}

/** The burst-and-O on its own, for icons and other square spaces. */
export function LumioMark({ className, counterColor }: { className?: string; counterColor?: string }) {
  const maskId = `lumio-mark-${useId().replace(/:/g, '')}`;
  const { x, y } = BURST_CENTER;
  return (
    <svg viewBox={`${x - 25} ${y - 31.5} 58 58`} className={className} fill="currentColor" aria-hidden="true">
      <defs>
        <mask id={maskId} maskUnits="userSpaceOnUse" x={x - 40} y={y - 40} width="80" height="80">
          <rect x={x - 40} y={y - 40} width="80" height="80" fill="#fff" />
          <path d={O_COUNTER} fill="#000" />
        </mask>
      </defs>
      <g transform={`translate(${x} ${y}) skewX(-13) translate(${-x} ${-y})`}>
        <g mask={counterColor ? undefined : `url(#${maskId})`}>
          <path d={BURST} />
          <path d={LETTERS[4]} />
        </g>
        {counterColor && <path d={O_COUNTER} fill={counterColor} />}
      </g>
    </svg>
  );
}
