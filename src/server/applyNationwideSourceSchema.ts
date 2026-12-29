import { readFile } from 'node:fs/promises';
import { queryPg, isPostgresConfigured } from './postgresPool.ts';

export async function applyNationwideSourceSchema():Promise<void>{
  if(!isPostgresConfigured()) throw new Error('SUPABASE_DB_URL or DATABASE_URL is required.');
  for (const migration of [
    '../../supabase/migrations/006_nationwide_source_registry.sql',
    '../../supabase/migrations/007_fixed_court_source_registry.sql',
    '../../supabase/migrations/008_verified_state_access_sources.sql',
    '../../supabase/migrations/009_probate_bulk_access_programs.sql',
    '../../supabase/migrations/010_lock_down_source_registry.sql',
    '../../supabase/migrations/011_authorized_florida_probate_sources.sql',
    '../../supabase/migrations/012_us_county_directory.sql',
    '../../supabase/migrations/013_source_targeted_assessor_lookups.sql',
    '../../supabase/migrations/014_county_data_coverage.sql',
    '../../supabase/migrations/016_source_freshness_lineage.sql',
    '../../supabase/migrations/017_remove_unapproved_commercial_parcel_source.sql',
  ]) {
    const sql=await readFile(new URL(migration,import.meta.url),'utf8');
    const result=await queryPg(sql);
    if(!result) throw new Error(`Could not apply ${migration}.`);
  }
}
