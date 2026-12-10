import { runAutomatedDuplicateCheck } from '@/lib/ingestion/duplicate-check';

async function main() {
  const dryRun = process.argv.includes('--dry-run');
  console.log(`Starting automated duplicate check (dryRun=${dryRun})...`);
  const summary = await runAutomatedDuplicateCheck({ dryRun });
  console.log(JSON.stringify(summary, null, 2));
}

main().catch((error) => {
  console.error('Duplicate check runner failed:', error);
  process.exit(1);
});
