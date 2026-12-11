'use client';

import { ChevronDown, Search } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { createPortal } from 'react-dom';
import type { Locale } from '@/lib/i18n';

export interface RebellionSelectOption<T extends string = string> {
  value: T;
  label: string;
  searchText?: string;
}

interface RebellionSelectProps<T extends string = string> {
  value: T;
  onChange: (next: T) => void;
  options: readonly RebellionSelectOption<T>[];
  locale: Locale;
  ariaLabel: string;
  placeholder?: string;
  searchable?: boolean;
  searchPlaceholder?: string;
  surfaceOverride?: 'paper' | 'ink';
}

const MAX_LIST_HEIGHT = 240;

/**
 * Custom Rebellion 0px-radius select dropdown rendered in a portal so no OS-native
 * `<select>` chrome clashes with the poster / ink aesthetic.
 */
export function RebellionSelect<T extends string = string>({
  value,
  onChange,
  options,
  locale,
  ariaLabel,
  placeholder,
  searchable = false,
  searchPlaceholder,
  surfaceOverride,
}: RebellionSelectProps<T>) {
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [highlightIndex, setHighlightIndex] = useState(0);
  const [position, setPosition] = useState({ top: 0, left: 0, width: 220 });
  const [surface, setSurface] = useState('paper');

  const selectedOption = options.find((opt) => opt.value === value);

  const filteredOptions = useMemo(() => {
    const trimmed = query.trim().toLowerCase();
    if (!trimmed) return options;
    return options.filter((opt) => {
      const hay = `${opt.label} ${opt.value} ${opt.searchText ?? ''}`.toLowerCase();
      return hay.includes(trimmed);
    });
  }, [options, query]);

  useEffect(() => {
    if (!open) return;

    function onPointerDown(e: MouseEvent) {
      const target = e.target as Node;
      if (popoverRef.current?.contains(target) || triggerRef.current?.contains(target)) return;
      setOpen(false);
    }
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setOpen(false);
        triggerRef.current?.focus();
      }
    }
    function onScroll(e: Event) {
      if (e.target instanceof Node && popoverRef.current?.contains(e.target)) return;
      setOpen(false);
    }
    function onResize() {
      setOpen(false);
    }

    document.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('scroll', onScroll, true);
    window.addEventListener('resize', onResize);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('resize', onResize);
    };
  }, [open]);

  function openDropdown() {
    const trigger = triggerRef.current;
    if (!trigger) return;

    const rect = trigger.getBoundingClientRect();
    const width = Math.max(rect.width, 180);
    const estHeight = Math.min(MAX_LIST_HEIGHT + (searchable ? 42 : 8), window.innerHeight - 16);
    const below = rect.bottom + 4;
    const top =
      below + estHeight <= window.innerHeight - 8
        ? below
        : Math.max(8, Math.min(rect.top - estHeight - 4, window.innerHeight - estHeight - 8));
    const left = Math.min(Math.max(8, rect.left), window.innerWidth - width - 8);

    const currentIdx = Math.max(
      0,
      options.findIndex((o) => o.value === value),
    );
    setSurface(trigger.closest('[data-surface]')?.getAttribute('data-surface') ?? 'paper');
    setPosition({ top, left, width });
    setQuery('');
    setHighlightIndex(currentIdx);
    setOpen(true);

    if (searchable) {
      requestAnimationFrame(() => searchInputRef.current?.focus());
    }
  }

  function commitSelection(next: T) {
    onChange(next);
    setOpen(false);
    triggerRef.current?.focus();
  }

  function handleListKeyDown(e: ReactKeyboardEvent) {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHighlightIndex((prev) =>
        filteredOptions.length === 0 ? 0 : (prev + 1) % filteredOptions.length,
      );
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlightIndex((prev) =>
        filteredOptions.length === 0
          ? 0
          : (prev - 1 + filteredOptions.length) % filteredOptions.length,
      );
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const target = filteredOptions[highlightIndex];
      if (target) commitSelection(target.value);
    }
  }

  const activeSurface = surfaceOverride ?? surface;

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => (open ? setOpen(false) : openDropdown())}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={ariaLabel}
        className="flex h-9 w-full cursor-pointer items-center justify-between gap-2 rounded-none border-b border-[var(--surface-border-subtle)] bg-transparent text-left font-mono text-xs text-[var(--surface-ink)] hover:border-[var(--surface-border)] focus-visible:outline-2 focus-visible:outline-[#E51919]"
      >
        <span className={`min-w-0 truncate ${selectedOption ? '' : 'opacity-45'}`}>
          {selectedOption?.label ?? placeholder ?? (locale === 'zh' ? '请选择' : 'SELECT')}
        </span>
        <ChevronDown
          className={`h-3.5 w-3.5 shrink-0 transition-transform ${open ? 'rotate-180' : ''}`}
          aria-hidden="true"
        />
      </button>

      {open &&
        createPortal(
          <div
            ref={popoverRef}
            data-rebellion-select
            data-surface={activeSurface}
            onKeyDown={handleListKeyDown}
            style={{ top: position.top, left: position.left, width: position.width }}
            className="panel-enter fixed z-[72] rounded-none border border-[var(--surface-border)] bg-[var(--surface-bg)] text-[var(--surface-ink)] shadow-[0_18px_44px_rgba(0,0,0,0.45)]"
          >
            {searchable && (
              <div className="flex items-center gap-1.5 border-b border-[var(--surface-border-subtle)] px-2.5 py-2">
                <Search className="h-3 w-3 shrink-0 opacity-60" aria-hidden="true" />
                <input
                  ref={searchInputRef}
                  type="text"
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setHighlightIndex(0);
                  }}
                  placeholder={searchPlaceholder ?? (locale === 'zh' ? '搜索...' : 'Filter...')}
                  className="w-full bg-transparent font-mono text-xs text-[var(--surface-ink)] placeholder:text-[var(--surface-muted)] focus:outline-none"
                />
              </div>
            )}

            <div
              role="listbox"
              aria-label={ariaLabel}
              style={{ maxHeight: MAX_LIST_HEIGHT }}
              className="overflow-y-auto py-1"
            >
              {filteredOptions.length === 0 ? (
                <div className="px-3 py-2 font-mono text-[11px] text-[var(--surface-muted)]">
                  {locale === 'zh' ? '无匹配项' : 'NO MATCHES'}
                </div>
              ) : (
                filteredOptions.map((opt, idx) => {
                  const selected = opt.value === value;
                  const highlighted = idx === highlightIndex;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      role="option"
                      aria-selected={selected}
                      onMouseEnter={() => setHighlightIndex(idx)}
                      onClick={() => commitSelection(opt.value)}
                      className={`flex w-full cursor-pointer items-center justify-between gap-2 px-3 py-1.5 text-left font-mono text-xs ${
                        selected
                          ? 'bg-[var(--surface-invert-bg)] font-bold text-[var(--surface-invert-ink)]'
                          : highlighted
                            ? 'bg-[var(--surface-muted-fill)] text-[var(--surface-ink)]'
                            : 'text-[var(--surface-ink)] hover:bg-[var(--surface-muted-fill)]'
                      }`}
                    >
                      <span className="min-w-0 truncate">{opt.label}</span>
                      {selected && (
                        <span className="h-1.5 w-1.5 shrink-0 bg-[#E51919]" aria-hidden="true" />
                      )}
                    </button>
                  );
                })
              )}
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
