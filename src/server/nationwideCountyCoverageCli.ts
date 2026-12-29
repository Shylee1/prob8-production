import 'dotenv/config';
import { loadNationwideCountyCoverage } from './nationwideCountyCoverage.ts';

async function main() {
  const { summary, counties } = await loadNationwideCountyCoverage();
  console.log(JSON.stringify({
    event: 'nationwide_county_coverage_report',
    ...summary,
    countiesWithoutProbateOrAssessorSources: counties
      .filter(row => row.enabled_probate_sources === 0 && row.enabled_assessor_sources === 0)
      .map(row => ({ state: row.state_code, county: row.county_name, geoid: row.geoid })),
  }, null, 2));
}
main().catch(error => {
  console.error('[coverage:us]', error instanceof Error ? error.message : String(error));
  process.exit(1);
});
