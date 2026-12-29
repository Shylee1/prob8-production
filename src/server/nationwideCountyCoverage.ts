import { isPostgresConfigured, queryPg } from './postgresPool.ts';

export interface CountyCoverageRow {
  geoid: string;
  state_code: string;
  state_name: string;
  county_fips: string;
  county_name: string;
  enabled_probate_sources: number;
  enabled_assessor_sources: number;
  enabled_relevant_sources: number;
  enabled_sources: Array<{ id: string; kind: string; title: string; adapter: string; authorization: string; last_success_at: string | null }>;
}
export interface CountyCoverageSummary {
  counties: number;
  probateCovered: number;
  assessorCovered: number;
  bothCovered: number;
  neitherCovered: number;
  probateCoveragePct: number;
  assessorCoveragePct: number;
  bothCoveragePct: number;
  enabledProbateSources: number;
  enabledAssessorSources: number;
  byState: Array<{ stateCode: string; stateName: string; counties: number; probateCovered: number; assessorCovered: number; bothCovered: number }>;
}

export function summarizeCountyCoverage(rows: CountyCoverageRow[]): CountyCoverageSummary {
  const states = new Map<string, { stateCode: string; stateName: string; counties: number; probateCovered: number; assessorCovered: number; bothCovered: number }>();
  let probateCovered = 0, assessorCovered = 0, bothCovered = 0, enabledProbateSources = 0, enabledAssessorSources = 0;
  for (const row of rows) {
    const probate = Number(row.enabled_probate_sources) > 0;
    const assessor = Number(row.enabled_assessor_sources) > 0;
    if (probate) probateCovered++;
    if (assessor) assessorCovered++;
    if (probate && assessor) bothCovered++;
    enabledProbateSources += Number(row.enabled_probate_sources) || 0;
    enabledAssessorSources += Number(row.enabled_assessor_sources) || 0;
    const current = states.get(row.state_code) ?? {
      stateCode: row.state_code, stateName: row.state_name, counties: 0,
      probateCovered: 0, assessorCovered: 0, bothCovered: 0,
    };
    current.counties++;
    if (probate) current.probateCovered++;
    if (assessor) current.assessorCovered++;
    if (probate && assessor) current.bothCovered++;
    states.set(row.state_code, current);
  }
  return {
    counties: rows.length, probateCovered, assessorCovered, bothCovered,
    neitherCovered: rows.length - new Set(rows.filter(r => Number(r.enabled_probate_sources) > 0 || Number(r.enabled_assessor_sources) > 0).map(r => r.geoid)).size,
    probateCoveragePct: rows.length ? Number((probateCovered / rows.length * 100).toFixed(2)) : 0,
    assessorCoveragePct: rows.length ? Number((assessorCovered / rows.length * 100).toFixed(2)) : 0,
    bothCoveragePct: rows.length ? Number((bothCovered / rows.length * 100).toFixed(2)) : 0,
    enabledProbateSources, enabledAssessorSources,
    byState: [...states.values()].sort((a,b) => a.stateCode.localeCompare(b.stateCode)),
  };
}

export async function loadNationwideCountyCoverage(): Promise<{ summary: CountyCoverageSummary; counties: CountyCoverageRow[] }> {
  if (!isPostgresConfigured()) throw new Error('DATABASE_URL is required to read nationwide county coverage.');
  const result = await queryPg<CountyCoverageRow>(
    `SELECT geoid,state_code,state_name,county_fips,county_name,
      enabled_probate_sources,enabled_assessor_sources,enabled_relevant_sources,enabled_sources
     FROM public.county_data_coverage ORDER BY state_code,county_name`
  );
  if (!result) throw new Error('County coverage query returned no database result.');
  const counties = result.rows.map(row => ({
    ...row,
    enabled_probate_sources: Number(row.enabled_probate_sources) || 0,
    enabled_assessor_sources: Number(row.enabled_assessor_sources) || 0,
    enabled_relevant_sources: Number(row.enabled_relevant_sources) || 0,
    enabled_sources: Array.isArray(row.enabled_sources) ? row.enabled_sources : [],
  }));
  return { summary: summarizeCountyCoverage(counties), counties };
}
