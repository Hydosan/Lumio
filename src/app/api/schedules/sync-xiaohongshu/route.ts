import { handleSchedule } from '@/lib/schedules/handler';
import { runXiaohongshuSync } from '@/lib/ingestion/sync-xiaohongshu';

export const POST = handleSchedule(async (metadata) => {
  const summary = await runXiaohongshuSync({
    executionId: metadata.executionId,
    triggerType: 'schedule',
  });
  if (summary.skipped) {
    console.log(
      `[Schedule:sync-xiaohongshu] execution=${metadata.executionId} skipped=${summary.skipReason}`,
    );
    return;
  }
  console.log(
    `[Schedule:sync-xiaohongshu] execution=${metadata.executionId} status=${summary.status} inserted=${summary.eventsInserted} updated=${summary.eventsUpdated} deduped=${summary.duplicatesRemoved}`,
  );
  if (summary.status === 'failed') {
    throw new Error(`Xiaohongshu sync failed: ${summary.errors.join('; ')}`);
  }
});
