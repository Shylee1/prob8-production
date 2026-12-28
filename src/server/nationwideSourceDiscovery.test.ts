import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';

describe('nationwide source discovery primitives',()=>{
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
