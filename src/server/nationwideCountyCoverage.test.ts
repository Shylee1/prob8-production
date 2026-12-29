import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { summarizeCountyCoverage, type CountyCoverageRow } from './nationwideCountyCoverage.ts';

const row = (geoid:string,state_code:string,probate:number,assessor:number):CountyCoverageRow => ({
  geoid,state_code,state_name:state_code,county_fips:geoid.slice(2),county_name:geoid,
  enabled_probate_sources:probate,enabled_assessor_sources:assessor,
  enabled_relevant_sources:probate+assessor,enabled_sources:[],
});

describe('nationwide county coverage',()=>{
  it('counts only counties with enabled source coverage and groups by state',()=>{
    const result=summarizeCountyCoverage([
      row('40001','OK',1,1),row('40003','OK',1,0),row('06001','CA',0,1),row('06003','CA',0,0),
    ]);
    assert.equal(result.counties,4);
    assert.equal(result.probateCovered,2);
    assert.equal(result.assessorCovered,2);
    assert.equal(result.bothCovered,1);
    assert.equal(result.neitherCovered,1);
    assert.equal(result.probateCoveragePct,50);
    assert.equal(result.assessorCoveragePct,50);
    assert.equal(result.bothCoveragePct,25);
    assert.equal(result.enabledProbateSources,2);
    assert.equal(result.enabledAssessorSources,2);
    assert.deepEqual(result.byState.map(s=>[s.stateCode,s.counties,s.probateCovered,s.assessorCovered,s.bothCovered]),[
      ['CA',2,0,1,0],['OK',2,2,1,1],
    ]);
  });
  it('does not treat a county with no enabled sources as covered',()=>{
    const result=summarizeCountyCoverage([row('40001','OK',0,0)]);
    assert.equal(result.neitherCovered,1);
    assert.equal(result.bothCovered,0);
  });
});
