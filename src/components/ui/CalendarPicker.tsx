'use client';

import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { Locale } from '@/lib/i18n';
import {
  MONTHS_EN,
  buildCalendarCells,
  formatCalendarDisplay,
  isDateInRange,
  pad,
  parseDateKey,
  parseTimeParts,
  todayKeyCst,
} from './calendar-utils';

interface CalendarPickerProps {
  /** `YYYY-MM-DD`, or `YYYY-MM-DDTHH:mm` when `withTime` is enabled. */
  value: string;
  onChange: (next: string) => void;
  locale: Locale;
  ariaLabel: string;
  /** Inclusive lower bound as `YYYY-MM-DD`. */
  min?: string;
  /** Inclusive upper bound as `YYYY-MM-DD`. */
  max?: string;
  /** Optional range highlight endpoints (`YYYY-MM-DD`). */
  rangeStart?: string;
  rangeEnd?: string;
  /** Counts keyed by `YYYY-MM-DD` (CST) to render crimson show-indicator dots. */
  eventCountsByDate?: Record<string, number>;
  /** Reactive surface override so theme toggles apply immediately while open. */
  surfaceOverride?: 'paper' | 'ink';
  withTime?: boolean;
  placeholder?: string;
  variant?: 'strong' | 'subtle';
}

const POPOVER_WIDTH = 288;
const MINUTE_STEPS = [0, 15, 30, 45];
const WEEKDAYS: Record<Locale, string[]> = {
  zh: ['一', '二', '三', '四', '五', '六', '日'],
  en: ['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU'],
};

/**
 * Razor-sharp Rebellion-styled calendar (and optional time) picker that replaces
 * the browser-native date inputs so the popup matches the paper / ink surfaces.
 */
export function CalendarPicker({
  value,
  onChange,
  locale,
  ariaLabel,
  min,
  max,
  rangeStart,
  rangeEnd,
  eventCountsByDate,
  surfaceOverride,
  withTime = false,
  placeholder,
  variant = 'strong',
}: CalendarPickerProps) {
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);

  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState({ top: 0, left: 0 });
  const [surface, setSurface] = useState('paper');
  const [view, setView] = useState(() => {
    const today = parseDateKey(todayKeyCst());
    return { y: today?.y ?? 2026, m: today?.m ?? 0 };
  });

  const [datePart = '', timePart = ''] = value.split('T');
  const selectedKey = parseDateKey(datePart) ? datePart.slice(0, 10) : '';
  const { hour: selectedHour, minute: selectedMinute } = parseTimeParts(timePart);
  const todayKey = todayKeyCst();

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

  function openPicker() {
    const trigger = triggerRef.current;
    if (!trigger) return;

    const rect = trigger.getBoundingClientRect();
    const estimatedHeight = withTime ? 520 : 352;
    const height = Math.min(estimatedHeight, window.innerHeight - 16);
    const left = Math.min(Math.max(8, rect.left), window.innerWidth - POPOVER_WIDTH - 8);
    const below = rect.bottom + 4;
    const top =
      below + height <= window.innerHeight - 8
        ? below
        : Math.max(8, Math.min(rect.top - height - 4, window.innerHeight - height - 8));

    const anchor = parseDateKey(selectedKey || min || todayKey);
    if (anchor) setView({ y: anchor.y, m: anchor.m });

    setSurface(trigger.closest('[data-surface]')?.getAttribute('data-surface') ?? 'paper');
    setPosition({ top, left });
    setOpen(true);
  }

  function isDisabled(key: string): boolean {
    return Boolean((min && key < min) || (max && key > max));
  }

  function selectDay(key: string) {
    if (isDisabled(key)) return;
    if (withTime) {
      onChange(`${key}T${pad(selectedHour)}:${pad(selectedMinute)}`);
    } else {
      onChange(key);
      setOpen(false);
    }
  }

  function selectTime(hour: number, minute: number) {
    const day = selectedKey || todayKey;
    onChange(`${day}T${pad(hour)}:${pad(minute)}`);
  }

  function shiftMonth(delta: number) {
    setView((prev) => {
      const next = new Date(Date.UTC(prev.y, prev.m + delta, 1));
      return { y: next.getUTCFullYear(), m: next.getUTCMonth() };
    });
  }

  const cells = buildCalendarCells(view.y, view.m);
  const display = formatCalendarDisplay(value, locale, withTime);
  const fallbackPlaceholder =
    placeholder ??
    (withTime
      ? locale === 'zh'
        ? '选择日期与时间'
        : 'SELECT DATE & TIME'
      : locale === 'zh'
        ? '选择日期'
        : 'SELECT DATE');

  const monthLabel =
    locale === 'zh' ? `${view.y}年${view.m + 1}月` : `${MONTHS_EN[view.m]} ${view.y}`;
  const activeSurface = surfaceOverride ?? surface;

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => (open ? setOpen(false) : openPicker())}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={ariaLabel}
        className={`flex h-9 w-full cursor-pointer items-center justify-between gap-2 rounded-none border-b bg-transparent text-left font-mono text-xs text-[var(--surface-ink)] focus-visible:outline-2 focus-visible:outline-[#E51919] ${
          variant === 'strong'
            ? 'border-[var(--surface-border)]'
            : 'border-[var(--surface-border-subtle)] hover:border-[var(--surface-border)]'
        }`}
      >
        <span className={`min-w-0 truncate tabular-nums ${display ? '' : 'opacity-45'}`}>
          {display || fallbackPlaceholder}
        </span>
        <CalendarDays className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      </button>

      {open &&
        createPortal(
          <div
            ref={popoverRef}
            data-calendar-popover
            data-surface={activeSurface}
            role="dialog"
            aria-label={ariaLabel}
            style={{ top: position.top, left: position.left, width: POPOVER_WIDTH }}
            className="panel-enter fixed z-[70] max-h-[calc(100dvh-16px)] overflow-y-auto rounded-none border border-[var(--surface-border)] bg-[var(--surface-bg)] p-3 text-[var(--surface-ink)] shadow-[0_18px_44px_rgba(0,0,0,0.45)]"
          >
            {/* Month header */}
            <div className="mb-2 flex items-center justify-between">
              <button
                type="button"
                onClick={() => shiftMonth(-1)}
                aria-label={locale === 'zh' ? '上个月' : 'Previous month'}
                className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-none border border-[var(--surface-border-subtle)] hover:border-[var(--surface-border)] hover:bg-[var(--surface-invert-bg)] hover:text-[var(--surface-invert-ink)]"
              >
                <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
              <span className="font-mono text-xs font-bold tracking-[0.08em] uppercase tabular-nums">
                {monthLabel}
              </span>
              <button
                type="button"
                onClick={() => shiftMonth(1)}
                aria-label={locale === 'zh' ? '下个月' : 'Next month'}
                className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-none border border-[var(--surface-border-subtle)] hover:border-[var(--surface-border)] hover:bg-[var(--surface-invert-bg)] hover:text-[var(--surface-invert-ink)]"
              >
                <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>

            {/* Weekday header */}
            <div className="grid grid-cols-7 border-b border-[var(--surface-border-subtle)] pb-1">
              {WEEKDAYS[locale].map((label) => (
                <span
                  key={label}
                  className="text-center font-mono text-[10px] font-semibold text-[var(--surface-muted)]"
                >
                  {label}
                </span>
              ))}
            </div>

            {/* Day grid */}
            <div className="mt-1 grid grid-cols-7 gap-px">
              {cells.map((cell, idx) => {
                if (!cell) {
                  return <div key={`empty-${idx}`} className="h-8 w-full" aria-hidden="true" />;
                }
                const selected = cell.key === selectedKey;
                const isToday = cell.key === todayKey;
                const disabled = isDisabled(cell.key);
                const inRange = !selected && isDateInRange(cell.key, rangeStart, rangeEnd);
                const showCount = eventCountsByDate?.[cell.key] ?? 0;
                return (
                  <button
                    key={cell.key}
                    type="button"
                    disabled={disabled}
                    aria-pressed={selected}
                    aria-label={showCount > 0 ? `${cell.key} (${showCount})` : cell.key}
                    onClick={() => selectDay(cell.key)}
                    className={`relative flex h-8 w-full flex-col items-center justify-center rounded-none font-mono text-[11px] tabular-nums ${
                      selected
                        ? 'cursor-pointer bg-[var(--surface-invert-bg)] font-bold text-[var(--surface-invert-ink)]'
                        : disabled
                          ? 'cursor-not-allowed opacity-25'
                          : inRange
                            ? 'cursor-pointer bg-[var(--surface-muted-fill)] font-semibold hover:bg-[var(--surface-border-subtle)]'
                            : 'cursor-pointer hover:bg-[var(--surface-muted-fill)]'
                    } ${isToday && !selected ? 'ring-1 ring-[#E51919] ring-inset' : ''}`}
                  >
                    <span>{cell.day}</span>
                    {showCount > 0 && !disabled && (
                      <span
                        className="mt-0.5 h-[3px] w-[3px] bg-[#E51919]"
                        aria-hidden="true"
                      />
                    )}
                  </button>
                );
              })}
            </div>

            {/* Optional time-of-day selector */}
            {withTime && (
              <div className="mt-3 space-y-2 border-t border-[var(--surface-border-subtle)] pt-3">
                <div className="font-mono text-[10px] font-semibold tracking-[0.12em] text-[var(--surface-muted)] uppercase">
                  / {locale === 'zh' ? '时间' : 'TIME'} /
                </div>
                <div className="grid grid-cols-8 gap-1">
                  {Array.from({ length: 24 }, (_, hour) => (
                    <button
                      key={hour}
                      type="button"
                      onClick={() => selectTime(hour, selectedMinute)}
                      aria-pressed={selectedHour === hour}
                      className={`h-6 cursor-pointer rounded-none border font-mono text-[10px] tabular-nums ${
                        selectedHour === hour
                          ? 'border-[var(--surface-border)] bg-[var(--surface-invert-bg)] font-bold text-[var(--surface-invert-ink)]'
                          : 'border-[var(--surface-border-subtle)] hover:border-[var(--surface-border)]'
                      }`}
                    >
                      {pad(hour)}
                    </button>
                  ))}
                </div>
                <div className="grid grid-cols-4 gap-1">
                  {MINUTE_STEPS.map((minute) => (
                    <button
                      key={minute}
                      type="button"
                      onClick={() => selectTime(selectedHour, minute)}
                      aria-pressed={selectedMinute === minute}
                      className={`h-6 cursor-pointer rounded-none border font-mono text-[10px] tabular-nums ${
                        selectedMinute === minute
                          ? 'border-[var(--surface-border)] bg-[var(--surface-invert-bg)] font-bold text-[var(--surface-invert-ink)]'
                          : 'border-[var(--surface-border-subtle)] hover:border-[var(--surface-border)]'
                      }`}
                    >
                      :{pad(minute)}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Footer actions */}
            <div className="mt-3 flex items-center justify-between gap-2 border-t border-[var(--surface-border-subtle)] pt-2.5">
              <button
                type="button"
                onClick={() => {
                  onChange('');
                  setOpen(false);
                }}
                className="cursor-pointer rounded-none border border-[var(--surface-border-subtle)] px-2.5 py-1 font-mono text-[10px] font-semibold tracking-[0.08em] uppercase hover:border-[#E51919] hover:text-[#E51919]"
              >
                {locale === 'zh' ? '清除' : 'CLEAR'}
              </button>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={isDisabled(todayKey)}
                  onClick={() => {
                    const today = parseDateKey(todayKey);
                    if (today) setView({ y: today.y, m: today.m });
                    selectDay(todayKey);
                  }}
                  className="cursor-pointer rounded-none border border-[var(--surface-border)] px-2.5 py-1 font-mono text-[10px] font-semibold tracking-[0.08em] uppercase hover:bg-[var(--surface-invert-bg)] hover:text-[var(--surface-invert-ink)] disabled:cursor-not-allowed disabled:opacity-30"
                >
                  {locale === 'zh' ? '今天' : 'TODAY'}
                </button>
                {withTime && (
                  <button
                    type="button"
                    onClick={() => setOpen(false)}
                    className="cursor-pointer rounded-none border border-[var(--surface-border)] bg-[var(--surface-invert-bg)] px-3 py-1 font-mono text-[10px] font-bold tracking-[0.08em] text-[var(--surface-invert-ink)] uppercase hover:opacity-85"
                  >
                    {locale === 'zh' ? '确定' : 'OK'}
                  </button>
                )}
              </div>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
