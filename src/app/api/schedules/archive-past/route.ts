import { handleSchedule } from '@/lib/schedules/handler';
import { runAutomatedDuplicateCheck } from '@/lib/ingestion/duplicate-check';
import { archivePastEvents } from '@/lib/ingestion/sync-orchestrator';

export const POST = handleSchedule(async (metadata) => {
  const result = await archivePastEvents({ executionId: metadata.executionId });
  let duplicatesRemoved = 0;
  if (!result.skipped) {
    const dedupe = await runAutomatedDuplicateCheck();
    duplicatesRemoved = dedupe.duplicatesRemoved;
  }
  console.log(
    `[Schedule:archive-past] execution=${metadata.executionId} archived=${result.archivedCount} deduped=${duplicatesRemoved} skipped=${result.skipped}`,
  );
});
