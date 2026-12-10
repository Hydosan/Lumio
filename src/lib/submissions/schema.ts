import { z } from 'zod';
import { resolveChinaCity } from '@/lib/cities';

function isHttpUrl(val: string): boolean {
  try {
    const parsed = new URL(val);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export const submissionInputSchema = z.object({
  title: z.string().trim().min(2).max(140),
  artistsRaw: z.string().trim().max(240).optional().default(''),
  eventType: z.enum(['livehouse', 'concert', 'festival']).default('livehouse'),
  startTimeLocal: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2})?$/, 'INVALID_DATETIME'),
  cityZh: z.string().trim().min(1).max(40),
  venueName: z.string().trim().min(2).max(120),
  address: z.string().trim().max(200).optional().default(''),
  priceMin: z
    .union([z.number().int().min(0).max(50000), z.nan(), z.null(), z.undefined()])
    .transform((v) => (typeof v === 'number' && Number.isFinite(v) ? v : null)),
  priceMax: z
    .union([z.number().int().min(0).max(50000), z.nan(), z.null(), z.undefined()])
    .transform((v) => (typeof v === 'number' && Number.isFinite(v) ? v : null)),
  sourcePlatform: z
    .enum(['damai', 'maoyan', 'showstart', 'xiaohongshu', 'wechat', 'other'])
    .default('damai'),
  ticketUrl: z.string().trim().refine(isHttpUrl, 'INVALID_TICKET_URL'),
  posterUrl: z
    .string()
    .trim()
    .optional()
    .default('')
    .refine((v) => !v || isHttpUrl(v), 'INVALID_POSTER_URL'),
  notes: z.string().trim().max(500).optional().default(''),
  website: z.string().optional().default(''),
});

export type SubmissionInput = z.input<typeof submissionInputSchema>;

export function parseSubmissionPayload(raw: unknown) {
  const parsed = submissionInputSchema.safeParse(raw);
  if (!parsed.success) {
    return { ok: false as const, error: parsed.error.issues[0]?.message ?? 'INVALID_INPUT' };
  }

  const data = parsed.data;
  if (data.website && data.website.trim().length > 0) {
    return { ok: false as const, error: 'BOT_DETECTED' };
  }

  const cityMeta = resolveChinaCity(data.cityZh);
  if (!cityMeta) {
    return { ok: false as const, error: 'UNKNOWN_CITY' };
  }

  const normalizedDt =
    data.startTimeLocal.length === 16 ? `${data.startTimeLocal}:00` : data.startTimeLocal;
  const startTime = new Date(`${normalizedDt}+08:00`);
  if (Number.isNaN(startTime.getTime())) {
    return { ok: false as const, error: 'INVALID_DATETIME' };
  }

  const artists = data.artistsRaw
    .split(/[/、，,]/)
    .map((s) => s.trim())
    .filter(Boolean);

  return {
    ok: true as const,
    data: {
      title: data.title,
      artists,
      eventType: data.eventType,
      startTime,
      cityZh: cityMeta.cityZh,
      venueName: data.venueName,
      address: data.address || null,
      priceMin: data.priceMin,
      priceMax: data.priceMax,
      sourcePlatform: data.sourcePlatform,
      ticketUrl: data.ticketUrl,
      posterUrl: data.posterUrl || null,
      notes: data.notes || null,
    },
  };
}
