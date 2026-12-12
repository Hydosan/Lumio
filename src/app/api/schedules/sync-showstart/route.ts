import { handleSchedule } from '@/lib/schedules/handler';
import { runShowstartSync } from '@/lib/ingestion/sync-orchestrator';

export const POST = handleSchedule(async (metadata) => {
  const summary = await runShowstartSync({
    executionId: metadata.executionId,
    triggerType: 'schedule',
  });
  console.log(
    `[Schedule:sync-showstart] execution=${metadata.executionId} status=${summary.status} inserted=${summary.eventsInserted} updated=${summary.eventsUpdated}`,
  );
  if (summary.status === 'failed') {
    throw new Error(`ShowStart sync failed: ${summary.errors.join('; ')}`);
  }
});
