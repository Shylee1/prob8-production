import 'dotenv/config';
import { importLicensedProbateFile } from './licensedProbateFeedImport.ts';

async function main() {
  const args = process.argv.slice(2);
  const sourceId = args.find(value => value.startsWith('--source='))?.slice('--source='.length) || '';
  const filePath = args.find(value => value.startsWith('--file='))?.slice('--file='.length) || '';
  const formatArg = args.find(value => value.startsWith('--format='))?.slice('--format='.length);
  if (!sourceId || !filePath) {
    throw new Error('Usage: npm run ingest:licensed-probate -- --source=<source-id> --file=<csv-or-jsonl> [--format=csv|jsonl]');
  }
  if (formatArg && formatArg !== 'csv' && formatArg !== 'jsonl') {
    throw new Error('--format must be csv or jsonl.');
  }
  const result = await importLicensedProbateFile(sourceId, filePath, formatArg as 'csv' | 'jsonl' | undefined);
  console.log(JSON.stringify({ event: 'licensed_probate_feed_import_complete', sourceId, filePath, ...result }));
}

main().catch(error => {
  console.error('[ingest:licensed-probate]', error instanceof Error ? error.message : String(error));
  process.exit(1);
});
