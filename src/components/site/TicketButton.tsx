'use client';

import { ExternalLink, Ticket } from 'lucide-react';
import { useEffect, useState } from 'react';
import { haptic } from '@/lib/client/haptics';
import { RollText } from '../ui/RollText';

/**
 * Buy button printed like a ticket: a perforated stub on the right that
 * tears off when tapped. The link still opens straight away (new tab).
 */
export function TicketButton({
  href,
  label,
  size = 'md',
  className = '',
}: {
  href: string;
  label: string;
  size?: 'md' | 'lg';
  className?: string;
}) {
  const [torn, setTorn] = useState(false);
  useEffect(() => {
    if (!torn) return;
    const timer = setTimeout(() => setTorn(false), 1500);
    return () => clearTimeout(timer);
  }, [torn]);

  const h = size === 'lg' ? 'h-12 text-[16px]' : 'h-11 text-[15px]';
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      data-torn={torn ? 'true' : 'false'}
      onClick={() => {
        setTorn(true);
        haptic(12);
      }}
      className={`rr-ticket rr-press group relative inline-flex ${h} items-stretch font-medium text-[#efefef] ${className}`}
    >
      <span className="flex min-w-0 flex-1 items-center justify-center gap-2 border border-r-0 border-[#161616] bg-[#161616] px-4 transition-colors group-hover:border-[#E51919] group-hover:bg-[#E51919]">
        <RollText>{label}</RollText>
        <ExternalLink className="h-3.5 w-3.5 shrink-0 opacity-70" aria-hidden="true" />
      </span>
      <span
        aria-hidden="true"
        className="rr-ticket-stub relative flex w-11 shrink-0 items-center justify-center border border-l-0 border-[#161616] bg-[#161616] transition-colors group-hover:border-[#E51919] group-hover:bg-[#E51919]"
      >
        {/* perforation */}
        <span className="absolute inset-y-1 left-0 border-l border-dashed border-[#efefef]/45" />
        <Ticket className="h-4 w-4" />
      </span>
    </a>
  );
}
