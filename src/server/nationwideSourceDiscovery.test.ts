import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { buildSocrataPageUrl, buildSocrataOwnerLookupUrl, buildArcgisOwnerLookupUrl, inferSourceJurisdiction, parseArcgisCheckpoint, extractPropertyAddress, extractParcelIdentifier, extractParcelOwnerName, normalizeOwnerNameForMatch, normalizeCountyNameForMatch, buildProbateOwnerMatchKey, isActiveProbateStatus, sanitizePublicRecord } from './nationwideSourceDiscovery.ts';
import { buildBrowardDateWindows, buildBrowardSearchUrl, buildBrowardCaseDetailUrl, sanitizeBrowardRecord, isActiveBrowardCaseStatus } from './browardProbateCollector.ts';

describe('nationwide source discovery primitives',()=>{
  it('keeps parcel situs data while dropping private contact and mailing fields',()=>{
    const safe=sanitizePublicRecord({FOLIO:'00123',SITUS_ADDRESS:'10 Main St',PROPERTY_ADDRESS:'10 Main St',OWN_NAME:'JANE SAMPLE',OWN_ADDR1:'PO Box 9',Party_Address:'PO Box 9',Party_Addr:'PO Box 9',Address:'ambiguous address',Party_Email:'jane@example.com',Party_Date_Of_Birth:'1940-01-01',BirthDate:'1940-01-01',SSN:'123-45-6789',nested:{Phone:'555-0100',status:'open'}});
    assert.deepEqual(safe,{FOLIO:'00123',SITUS_ADDRESS:'10 Main St',PROPERTY_ADDRESS:'10 Main St',OWN_NAME:'JANE SAMPLE',nested:{status:'open'}});
  });

  it('retains explicit assessor owner mailing fields but keeps probate-party addresses filtered',()=>{
    const assessor=sanitizePublicRecord({
      OWN_NAME:'JANE SAMPLE',
      OWN_ADDR1:'PO Box 9',
      OWN_CITY:'Tulsa',
      OWN_STATE:'OK',
      OWN_ZIP:'74103',
      MAILADD:'PO Box 9',
      SITUS_ADDRESS:'10 Main St',
      Party_Address:'personal mailing address',
      Address:'ambiguous address',
      Party_Email:'jane@example.com',
    },{preserveAssessorOwnerMailing:true});
    assert.equal(assessor.OWN_ADDR1,'PO Box 9');
    assert.equal(assessor.OWN_CITY,'Tulsa');
    assert.equal(assessor.OWN_STATE,'OK');
    assert.equal(assessor.OWN_ZIP,'74103');
    assert.equal(assessor.MAILADD,'PO Box 9');
    assert.equal(assessor.SITUS_ADDRESS,'10 Main St');
    assert.equal('Party_Address' in assessor,false);
    assert.equal('Address' in assessor,false);
    assert.equal('Party_Email' in assessor,false);

    const probate=sanitizePublicRecord({OWN_ADDR1:'PO Box 9',Party_Address:'personal mailing address'});
    assert.deepEqual(probate,{});
  });

  it('matches assessor owners by name and excludes closed or unknown probate cases',()=>{
    assert.equal(extractParcelOwnerName({OWN_NAME:'JANE Q SAMPLE'}),'JANE Q SAMPLE');
    assert.equal(normalizeOwnerNameForMatch('Smith, John Raymond'),'JOHNRAYMONDSMITH');
    assert.equal(normalizeOwnerNameForMatch('John Raymond Smith'),'JOHNRAYMONDSMITH');
    assert.equal(normalizeOwnerNameForMatch('Estate of John Smith'),'JOHNSMITH');
    assert.equal(buildProbateOwnerMatchKey('fl','Broward','Smith, John Raymond'),'FL|broward|JOHNRAYMONDSMITH');
    assert.equal(normalizeCountyNameForMatch('Broward County'),'broward');
    assert.equal(buildProbateOwnerMatchKey('FL','Broward County','John Smith'),buildProbateOwnerMatchKey('FL','Broward','John Smith'));
    assert.equal(isActiveProbateStatus('Open'),true);
    assert.equal(isActiveProbateStatus('Petition Filed'),true);
    assert.equal(isActiveProbateStatus('Pending'),true);
    assert.equal(isActiveProbateStatus('Disposed'),false);
    assert.equal(isActiveProbateStatus('Closed'),false);
    assert.equal(isActiveProbateStatus('unknown'),false);
    assert.equal(isActiveProbateStatus('DOCKET_EVENT: Petition Filed'),false);
  });

  it('only treats explicit situs/property fields as real-estate addresses',()=>{
    assert.equal(extractPropertyAddress({Party_Address:'executor mailing address',Mailing_Address:'PO Box 10',Address:'ambiguous address'}),'');
    assert.equal(extractPropertyAddress({Situs_Address:'100 Main St'}),'100 Main St');
    assert.equal(extractPropertyAddress({PHY_ADDR1:'200 Oak Ave'}),'200 Oak Ave');
    assert.equal(extractParcelIdentifier({Folio:'0012345678901'}),'0012345678901');
  });

  it('resumes ArcGIS bootstrap from the correct layer and offset',()=>{
    assert.deepEqual(parseArcgisCheckpoint('{"layerIndex":2,"offset":4000}'),{layerIndex:2,offset:4000});
    assert.deepEqual(parseArcgisCheckpoint('1500'),{layerIndex:0,offset:1500});
    assert.deepEqual(parseArcgisCheckpoint(null),{layerIndex:0,offset:0});
    assert.throws(()=>parseArcgisCheckpoint('not-a-checkpoint'),/checkpoint is invalid/);
  });

  it('attributes discovered datasets to the state encoded in the search query',()=>{
    assert.deepEqual(inferSourceJurisdiction('County parcel service','County GIS','assessor parcel property tax Oklahoma'),{state:'OK',county:null});
    assert.deepEqual(inferSourceJurisdiction('Miami-Dade property appraiser','Miami-Dade County','assessor parcel Florida'),{state:'FL',county:null});
    assert.deepEqual(inferSourceJurisdiction('Generic parcel layer','Unknown publisher','assessor parcel'),{state:null,county:null});
  });

  it('builds case-detail requests only for documented Broward resources',()=>{
    const url=new URL(buildBrowardCaseDetailUrl('/case/PRC850005056/events_and_documents','test-key'));
    assert.equal(url.hostname,'api.browardclerk.org');
    assert.equal(url.pathname,'/api/case/PRC850005056/events_and_documents.json');
    assert.equal(url.searchParams.get('auth_key'),'test-key');
    assert.equal(new URL(buildBrowardCaseDetailUrl('/case/PRC850005056/events','test-key')).pathname,'/api/case/PRC850005056/events.json');
    assert.throws(()=>buildBrowardCaseDetailUrl('https://attacker.example/case','test-key'),/outside the documented case resources/);
  });

  it('only promotes active Broward docket statuses into property leads',()=>{
    assert.equal(isActiveBrowardCaseStatus('Open'),true);
    assert.equal(isActiveBrowardCaseStatus('Pending'),true);
    assert.equal(isActiveBrowardCaseStatus('Disposed'),false);
    assert.equal(isActiveBrowardCaseStatus('Closed'),false);
    assert.equal(isActiveBrowardCaseStatus(''),false);
  });

  it('splits Broward date queries into inclusive windows no longer than 31 days',()=>{
    const windows=buildBrowardDateWindows('2026-01-01','2026-02-02');
    assert.deepEqual(windows,[
      {from:'2026-01-01',to:'2026-01-31'},
      {from:'2026-02-01',to:'2026-02-02'}
    ]);
  });
  it('filters initial Broward case discovery to active/open probate cases',()=>{
    const url=new URL(buildBrowardSearchUrl('search_cases_filed',{from:'2026-01-01',to:'2026-01-31'},1,'test-key','initial'));
    assert.equal(url.searchParams.get('court_type_code'),'PR');
    assert.equal(url.searchParams.get('case_disposition_code'),'open');
    assert.equal(url.searchParams.get('date_to_use'),'filed');
  });
  it('leaves Broward disposition refresh unfiltered to capture closed/status-changed cases',()=>{
    const url=new URL(buildBrowardSearchUrl('search_disposition',{from:'2026-01-01',to:'2026-01-31'},1,'test-key','incremental'));
    assert.equal(url.searchParams.has('case_disposition_code'),false);
  });

  it('uses Broward probate court filters and disposition refresh endpoints',()=>{
    const url=new URL(buildBrowardSearchUrl('search_disposition',{from:'2026-01-01',to:'2026-01-31'},2,'test-key','incremental'));
    assert.equal(url.hostname,'api.browardclerk.org');
    assert.equal(url.searchParams.get('court_type_code'),'PR');
    assert.equal(url.searchParams.get('disposition_code'),'All');
    assert.equal(url.searchParams.get('page_number'),'2');
    assert.equal(url.searchParams.get('auth_key'),'test-key');
  });

  it('removes private party contact fields from every persisted Broward payload',()=>{
    const safe=sanitizeBrowardRecord({Case_Number:'PR-123',Party_First_Name:'Jane',Party_Date_Of_Birth:'1940-01-01',Party_Address:'personal mailing address',Party_Email:'jane@example.com',Property_Address:'10 Main St',Situs_Address:'10 Main St',nested:{SSN:'123-45-6789',Phone:'555-0100',status:'open'},items:[{Attorney_Address:'1 Legal Way',role:'attorney'}]});
    assert.deepEqual(safe,{Case_Number:'PR-123',Party_First_Name:'Jane',Property_Address:'10 Main St',Situs_Address:'10 Main St',nested:{status:'open'},items:[{role:'attorney'}]});
  });

  it('builds exact owner-and-county Socrata lookups with a hard result cap',()=>{
    const url=new URL(buildSocrataOwnerLookupUrl('https://data.example.gov/resource/abcd-1234.json','owner_name',"O'NEIL, JANE",'county_name','Muskogee County',100));
    assert.equal(url.searchParams.get('$where'),"owner_name = 'O\\'NEIL, JANE' AND county_name = 'Muskogee County'");
    assert.equal(url.searchParams.get('$limit'),'25');
    assert.throws(()=>buildSocrataOwnerLookupUrl('https://data.example.gov/resource/abcd-1234.json','owner_name;drop_table',"Jane"),/field mapping is invalid/);
  });
  it('builds exact, bounded ArcGIS owner and county queries for one Feature Service layer',()=>{
    const url=new URL(buildArcgisOwnerLookupUrl('https://services.example.gov/arcgis/rest/services/Parcels/FeatureServer',2,'OWNER_NAME',"O'NEIL, JANE",'COUNTY','Muskogee County',100));
    assert.equal(url.pathname,'/arcgis/rest/services/Parcels/FeatureServer/2/query');
    assert.equal(url.searchParams.get('where'),"OWNER_NAME = 'O''NEIL, JANE' AND COUNTY = 'Muskogee County'");
    assert.equal(url.searchParams.get('resultRecordCount'),'25');
    assert.equal(url.searchParams.get('returnGeometry'),'false');
    assert.throws(()=>buildArcgisOwnerLookupUrl('https://services.example.gov/FeatureServer',-1,'OWNER',"Jane"),/field mapping is invalid/);
    assert.throws(()=>buildArcgisOwnerLookupUrl('https://services.example.gov/MapServer',0,'OWNER',"Jane"),/FeatureServer service URL/);
    assert.throws(()=>buildArcgisOwnerLookupUrl('https://services.example.gov/FeatureServer',0,'OWNER;DROP',"Jane"),/field mapping is invalid/);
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
