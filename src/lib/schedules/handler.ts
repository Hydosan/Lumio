import { NextResponse, type NextRequest } from 'next/server';

export interface ScheduleMetadata {
  executionId: string;
}

export const CRON_SECRET_HEADER = 'x-lumio-cron-secret';

function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/** True when the request carries the shared cron secret (and one is configured). */
export function isAuthorizedScheduleRequest(req: Request, secret = process.env.CRON_SECRET): boolean {
  const provided = req.headers.get(CRON_SECRET_HEADER) ?? '';
  return Boolean(secret) && timingSafeEqual(provided, secret ?? '');
}

/**
 * Platform-neutral scheduled-job route. The `lumio-cron` Worker calls these
 * routes on Cloudflare Cron Triggers with the shared `CRON_SECRET` header;
 * anything without it gets a 401.
 */
export function handleSchedule(job: (metadata: ScheduleMetadata) => Promise<void>) {
  return async function POST(req: NextRequest) {
    if (!isAuthorizedScheduleRequest(req)) {
      return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
    }
    const executionId = req.headers.get('x-lumio-execution-id') || crypto.randomUUID();
    try {
      await job({ executionId });
      return NextResponse.json({ ok: true, executionId });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      console.error(`[schedule] execution=${executionId} failed: ${message}`);
      return NextResponse.json({ ok: false, executionId, error: message }, { status: 500 });
    }
  };
}
