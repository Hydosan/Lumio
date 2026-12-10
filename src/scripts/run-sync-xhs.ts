import { runXiaohongshuSync } from '@/lib/ingestion/sync-xiaohongshu';

async function main() {
  console.log('Starting live EveryInfra Xiaohongshu sync...');
  const summary = await runXiaohongshuSync({ triggerType: 'manual' });
  console.log(JSON.stringify(summary, null, 2));
  if (summary.status === 'failed') {
    process.exit(1);
  }
}

main().catch((error) => {
  console.error('Xiaohongshu sync runner failed:', error);
  process.exit(1);
});
