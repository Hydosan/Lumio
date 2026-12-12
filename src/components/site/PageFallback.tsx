/** Paper placeholder while a page's data streams in. */
export function PageFallback() {
  return (
    <div className="flex min-h-[100dvh] items-end bg-[var(--rr-paper)] p-5">
      <span className="font-mono text-[11px] tracking-[0.08em] text-[#161616]/60">LUMIO · LOADING...</span>
    </div>
  );
}
