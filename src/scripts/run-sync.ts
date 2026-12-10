import { runShowstartSync } from '@/lib/ingestion/sync-orchestrator';

async function main() {
  console.log('Starting live ShowStart RSSHub sync...');
  const summary = await runShowstartSync({ triggerType: 'manual' });
  console.log(JSON.stringify(summary, null, 2));
  if (summary.status === 'failed') {
    process.exit(1);
  }
}

main().catch((error) => {
  console.error('Sync runner failed:', error);
  process.exit(1);
});
