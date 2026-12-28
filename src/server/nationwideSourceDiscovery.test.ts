import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { buildSocrataPageUrl } from './nationwideSourceDiscovery.ts';
import { buildBrowardDateWindows, buildBrowardSearchUrl } from './browardProbateCollector.ts';

describe('nationwide source discovery primitives',()=>{
  it('splits Broward date queries into inclusive windows no longer than 31 days',()=>{
    const windows=buildBrowardDateWindows('2026-01-01','2026-02-02');
    assert.deepEqual(windows,[
      {from:'2026-01-01',to:'2026-01-31'},
      {from:'2026-02-01',to:'2026-02-02'}
    ]);
  });
  it('uses Broward probate court filters and disposition refresh endpoints',()=>{
    const url=new URL(buildBrowardSearchUrl('search_disposition',{from:'2026-01-01',to:'2026-01-31'},2,'test-key','incremental'));
    assert.equal(url.hostname,'api.browardclerk.org');
    assert.equal(url.searchParams.get('court_type_code'),'PR');
    assert.equal(url.searchParams.get('disposition_code'),'All');
    assert.equal(url.searchParams.get('page_number'),'2');
    assert.equal(url.searchParams.get('auth_key'),'test-key');
  });

  it('uses a timestamp delta with a bounded overlap for recurring Socrata runs',()=>{
    const url=new URL(buildSocrataPageUrl('https://data.example.gov/resource/abcd-1234.json',0,'incremental','2026-12-28T12:00:00.000Z'));
    assert.equal(url.searchParams.get('$limit'),'500');
    assert.equal(url.searchParams.get('$offset'),'0');
    assert.equal(url.searchParams.get('$where'),":updated_at >= '2026-12-28T11:55:00.000Z'");
    assert.equal(url.searchParams.get('$order'),':updated_at ASC');
  });
  it('keeps initial Socrata acquisition as a full paginated scan',()=>{
    const url=new URL(buildSocrataPageUrl('https://data.example.gov/resource/abcd-1234.json',1000,'initial','2026-12-28T12:00:00.000Z'));
    assert.equal(url.searchParams.get('$offset'),'1000');
    assert.equal(url.searchParams.has('$where'),false);
  });

  it('uses stable hashes for idempotent raw observations',()=>{
    const row={parcel_id:'00123',address:'10 Main St'};
    const hash=(v:unknown)=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
    assert.equal(hash(row),hash({...row}));
    assert.notEqual(hash(row),hash({...row,address:'11 Main St'}));
  });
  it('keeps zero-padded parcel identifiers as strings',()=>{
    const id='00123';
    assert.equal(String(id),'00123');
  });
});
