import type { EventType, SourcePlatform } from '@/db/schema';
import type { EventListItem } from '@/lib/events/types';
import type { Locale, Messages } from '@/lib/i18n';

export const EVENT_TYPE_TOKENS: Record<
  EventType,
  { hex: string; pillClass: string }
> = {
  livehouse: {
    hex: '#161616',
    pillClass: 'border-[#EFEFEF]/40 text-[#EFEFEF] bg-white/5',
  },
  concert: {
    hex: '#E51919',
    pillClass: 'border-[#E51919]/75 text-[#FF6B6B] bg-[#E51919]/15',
  },
  festival: {
    hex: '#38BDF8',
    pillClass: 'border-[#38BDF8]/55 text-[#7DD3FC] bg-[#38BDF8]/12',
  },
};

export function formatEditorialDate(iso: string, locale: Locale): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  if (locale === 'zh') {
    return new Intl.DateTimeFormat('zh-CN', {
      timeZone: 'Asia/Shanghai',
      month: 'numeric',
      day: 'numeric',
    }).format(d);
  }
  return new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Shanghai',
    month: 'short',
    day: 'numeric',
  })
    .format(d)
    .toUpperCase();
}

export function formatCstDateTime(iso: string, locale: Locale): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat(locale === 'zh' ? 'zh-CN' : 'en-US', {
    timeZone: 'Asia/Shanghai',
    month: locale === 'zh' ? 'numeric' : 'short',
    day: 'numeric',
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(d);
}

export function formatCstShortDate(iso: string, locale: Locale): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return new Intl.DateTimeFormat(locale === 'zh' ? 'zh-CN' : 'en-US', {
    timeZone: 'Asia/Shanghai',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(d);
}

export function formatPriceRange(
  priceMin: number | null,
  priceMax: number | null,
  t: Messages,
  locale: Locale,
): string {
  if (priceMin === null && priceMax === null) return t.list.priceTbd;
  if (priceMin === 0 && (priceMax === 0 || priceMax === null)) {
    return locale === 'zh' ? '免费' : 'FREE';
  }
  if (priceMin !== null && priceMax !== null && priceMax > priceMin) {
    return `¥${priceMin}–${priceMax}`;
  }
  if (priceMin !== null) {
    return locale === 'zh' ? `¥${priceMin}起` : `¥${priceMin}+`;
  }
  return `¥${priceMax}`;
}

export function formatRelativeSync(iso: string | null, locale: Locale): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  const diffMin = Math.max(0, Math.round((Date.now() - d.getTime()) / 60_000));
  if (diffMin < 1) return locale === 'zh' ? '刚刚' : 'JUST NOW';
  if (diffMin < 60) return locale === 'zh' ? `${diffMin}分钟前` : `${diffMin}M AGO`;
  const diffHours = Math.round(diffMin / 60);
  if (diffHours < 24) return locale === 'zh' ? `${diffHours}小时前` : `${diffHours}H AGO`;
  const diffDays = Math.round(diffHours / 24);
  return locale === 'zh' ? `${diffDays}天前` : `${diffDays}D AGO`;
}

export function formatPlatformLabel(platform: SourcePlatform, locale: Locale): string {
  const labels: Record<SourcePlatform, { zh: string; en: string }> = {
    showstart: { zh: '秀动 SHOWSTART', en: 'SHOWSTART' },
    xiaohongshu: { zh: '小红书 REDNOTE', en: 'XIAOHONGSHU' },
    damai: { zh: '大麦 DAMAI', en: 'DAMAI' },
    maoyan: { zh: '猫眼 MAOYAN', en: 'MAOYAN' },
    wechat: { zh: '公众号 WECHAT', en: 'WECHAT' },
    other: { zh: '地下 / 社区', en: 'UNDERGROUND' },
  };
  return labels[platform]?.[locale] ?? platform;
}

export function buildTicketSerial(event: EventListItem): string {
  const ssMatch = event.slug.match(/ss-(\d+)$/);
  if (ssMatch) {
    return `SS-${ssMatch[1]}`;
  }
  const xhsMatch = event.slug.match(/xhs-([a-zA-Z0-9]+)$/);
  if (xhsMatch) {
    return `XHS-${xhsMatch[1].slice(0, 6).toUpperCase()}`;
  }
  const suffix = event.id.replace(/-/g, '').slice(0, 6).toUpperCase();
  return `LM-${suffix}`;
}
