import { Flame } from 'lucide-react';

/**
 * The HOT stamp for shows with a top or featured artist: a red block in the
 * corner of the poster, like a sticker slapped on a flyer. `label` is read by
 * screen readers ("热门艺人：GAI周延").
 */
export function HotTag({ label, size = 'sm', className = '' }: { label: string; size?: 'xs' | 'sm' | 'md'; className?: string }) {
  const sizes = {
    xs: 'h-4 gap-0.5 px-1 text-[9px]',
    sm: 'h-5 gap-0.5 px-1.5 text-[10px]',
    md: 'h-7 gap-1 px-2 text-[13px]',
  } as const;
  const icon = size === 'md' ? 'h-3.5 w-3.5' : 'h-2.5 w-2.5';
  return (
    <span
      role="img"
      aria-label={label}
      title={label}
      className={`inline-flex items-center bg-[#E51919] font-semibold tracking-[0.08em] text-[#EFEFEF] ${sizes[size]} ${className}`}
    >
      <Flame className={`${icon} fill-current`} aria-hidden="true" strokeWidth={2.5} />
      <span aria-hidden="true">HOT</span>
    </span>
  );
}

/** Screen-reader text for a show's HOT stamp, or null when it has none. */
export function hotLabelFor(hotArtist: string | null | undefined, template: string): string | null {
  return hotArtist ? template.replace('{artist}', hotArtist) : null;
}
