import { readFile } from 'node:fs/promises';
import { queryPg, isPostgresConfigured } from './postgresPool.ts';

export async function applyNationwideSourceSchema():Promise<void>{
  if(!isPostgresConfigured()) throw new Error('DATABASE_URL is required.');
  const sql=await readFile(new URL('../../supabase/migrations/006_nationwide_source_registry.sql',import.meta.url),'utf8');
  await queryPg(sql);
}
