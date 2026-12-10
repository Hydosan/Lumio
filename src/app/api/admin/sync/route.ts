import { desc } from 'drizzle-orm';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getDb, isDatabaseConfigured } from '@/db';
import { syncRuns } from '@/db/schema';
import { requireAdmin } from '@/lib/admin/auth';
import { runAutomatedDuplicateCheck } from '@/lib/ingestion/duplicate-check';
import { runShowstartSync } from '@/lib/ingestion/sync-orchestrator';
import { runXiaohongshuSync } from '@/lib/ingestion/sync-xiaohongshu';

const postSyncSchema = z.object({
  target: z.enum(['showstart', 'xiaohongshu', 'dedupe', 'all']).default('showstart'),
});

export async function GET(): Promise<NextResponse> {
  const unauth = await requireAdmin();
  if (unauth) return unauth;

  const xiaohongshuConfigured = Boolean(process.env.EVERYINFRA_API_KEY?.trim());
  if (!isDatabaseConfigured()) {
    return NextResponse.json({ runs: [], xiaohongshuConfigured });
  }

  const db = getDb();
  const runs = await db
    .select()
    .from(syncRuns)
    .orderBy(desc(syncRuns.startedAt))
    .limit(20);

  return NextResponse.json({ runs, xiaohongshuConfigured });
}

export async function POST(request: NextRequest): Promise<NextResponse> {
  const unauth = await requireAdmin();
  if (unauth) return unauth;

  if (!isDatabaseConfigured()) {
    return NextResponse.json({ error: 'DATABASE_NOT_CONFIGURED' }, { status: 503 });
  }

  let target: 'showstart' | 'xiaohongshu' | 'dedupe' | 'all' = 'showstart';
  try {
    const text = await request.text();
    if (text.trim()) {
      const parsed = postSyncSchema.safeParse(JSON.parse(text));
      if (parsed.success) {
        target = parsed.data.target;
      }
    }
  } catch {
    // Default to showstart when body omitted/invalid
  }

  if (target === 'dedupe') {
    const dedupeSummary = await runAutomatedDuplicateCheck();
    return NextResponse.json({ target, dedupeSummary });
  }

  if (target === 'xiaohongshu') {
    const summary = await runXiaohongshuSync({ triggerType: 'manual' });
    return NextResponse.json({ target, summary });
  }

  if (target === 'all') {
    const showstartSummary = await runShowstartSync({ triggerType: 'manual' });
    const xiaohongshuSummary = await runXiaohongshuSync({ triggerType: 'manual' });
    const dedupeSummary = await runAutomatedDuplicateCheck();
    return NextResponse.json({
      target,
      summary: showstartSummary,
      xiaohongshuSummary,
      dedupeSummary,
    });
  }

  const summary = await runShowstartSync({ triggerType: 'manual' });
  return NextResponse.json({ target, summary });
}
