import { createHash } from 'node:crypto';
import { queryPg, isPostgresConfigured } from './postgresPool.ts';
import { US_STATES } from '../utils/usStates.ts';
import { isSafeExternalWebhookUrl } from '../utils/webhookSecurity.ts';

type Provider = 'arcgis_hub' | 'socrata';
type SourceKind = 'probate_docket' | 'estate_notice' | 'assessor_parcel' | 'recorder_deed' | 'tax_roll' | 'gis' | 'unknown';
type Authorization = 'approved_open_license' | 'agreement_required' | 'prohibited' | 'pending_review';
interface Candidate {
  jurisdictionState?: string | null; jurisdictionCounty?: string | null; jurisdictionTimezone?: string | null;
  provider: Provider; sourceKind: SourceKind; title: string; publisher: string;
  domain: string; datasetUrl: string; apiUrl: string; externalId: string;
  licenseName: string; licenseUrl: string; termsUrl: string; attribution: string;
  discoveryQuery: string; metadata: Record<string, unknown>;
}
export interface DiscoveryResult { queries: number; candidates: number; insertedOrUpdated: number; byKind: Record<string, number>; }
export interface CollectionResult { pages: number; received: number; inserted: number; updated: number; unchanged: number; rejected: number; }
const UA = 'Prob8 Public Records Research/1.0 (+https://prob8.app/data-methodology)';
const TIMEOUT = 25_000;
const PAGE_SIZE = 500;
const wait = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));
function retryAfterMs(value:string|null):number|null{
  if(!value)return null;
  const seconds=Number(value.trim());
  if(Number.isFinite(seconds)&&seconds>=0)return Math.ceil(seconds*1000);
  const date=Date.parse(value);
  return Number.isFinite(date)?Math.max(0,date-Date.now()):null;
}
const digest = (v: unknown) => createHash('sha256').update(JSON.stringify(v)).digest('hex');

function classify(text: string): SourceKind {
  const s = text.toLowerCase();
  if (/probate|surrogate|estate docket|orphan.?s court/.test(s)) return 'probate_docket';
  if (/notice to creditors|estate notice|decedent|personal representative/.test(s)) return 'estate_notice';
  if (/assessor|parcel|property appraisal|property assessment/.test(s)) return 'assessor_parcel';
  if (/recorder|register of deeds|deed index|land records/.test(s)) return 'recorder_deed';
  if (/tax roll|property tax/.test(s)) return 'tax_roll';
  if (/gis|geospatial|feature service/.test(s)) return 'gis';
  return 'unknown';
}
function openLicense(name: string, url: string): boolean {
  const value = `${name} ${url}`.toLowerCase();
  const restricted = /non.?commercial|no.?derivatives|\bcc.?by.?nc\b|\bcc.?by.?nd\b|by-nc|by-nd/.test(value);
  return !restricted && /creative commons.*attribution|\bcc0\b|\bcc by(?:-sa)?\b|creativecommons.org\/licenses\/(by|by-sa|zero)|public domain|open government licence|opendatacommons.org\/licenses\/(odbl|pddl)/.test(value);
}
function safeHttpUrl(value: unknown): string {
  if (typeof value !== 'string' || !/^https:\/\//i.test(value)) return '';
  try { const u = new URL(value); return u.protocol === 'https:' && isSafeExternalWebhookUrl(u.toString()).safe ? u.toString() : ''; } catch { return ''; }
}
function arcgisCandidate(item: any, query: string): Candidate | null {
  if (item.access !== 'public' || !/Feature Service/i.test(String(item.type || ''))) return null;
  const datasetUrl = safeHttpUrl(item.url);
  if (!datasetUrl) return null;
  const text = [item.title, item.description, item.tags?.join(' '), item.type].filter(Boolean).join(' ');
  const sourceKind = classify(text);
  if (sourceKind === 'unknown') return null;
  const licenseName = String(item.licenseInfo || '');
  const licenseUrl = safeHttpUrl(item.licenseUrl || '');
  const domain = new URL(datasetUrl).hostname.toLowerCase();
  return { provider:'arcgis_hub', sourceKind, title:String(item.title || 'Untitled dataset'),
    publisher:String(item.owner || item.accessInformation || 'Unknown publisher'), domain, datasetUrl,
    apiUrl:datasetUrl, externalId:String(item.id || datasetUrl), licenseName, licenseUrl,
    termsUrl:safeHttpUrl(item.termsOfUse || ''), attribution:String(item.accessInformation || ''),
    discoveryQuery:query, metadata:item };
}
function socrataCandidate(item: any, query: string): Candidate | null {
  const resource = item.resource || {};
  const domain = String(item.metadata?.domain || item.link?.split('/')[2] || '').toLowerCase();
  const id = String(resource.id || '');
  if (!domain || !/^[a-z0-9.-]+$/i.test(domain) || !/^[a-z0-9]{4}-[a-z0-9]{4}$/i.test(id)) return null;
  const sourceKind = classify([resource.name, resource.description, resource.type].filter(Boolean).join(' '));
  if (sourceKind === 'unknown') return null;
  const licenseName = String(item.metadata?.license?.name || resource.license || '');
  const licenseUrl = safeHttpUrl(item.metadata?.license?.termsLink || resource.license_url || '');
  const datasetUrl = `https://${domain}/d/${id}`;
  return { provider:'socrata', sourceKind, title:String(resource.name || 'Untitled dataset'),
    publisher:String(item.metadata?.owner?.display_name || item.metadata?.owner?.name || 'Unknown publisher'),
    domain, datasetUrl, apiUrl:`https://${domain}/resource/${id}.json`, externalId:id,
    licenseName, licenseUrl, termsUrl:safeHttpUrl(item.metadata?.termsOfService || ''),
    attribution:String(item.metadata?.attribution || ''), discoveryQuery:query, metadata:item };
}
async function getJson(url: string): Promise<any> {
  const safe = safeHttpUrl(url);
  if(!safe) throw new Error('Blocked unsafe or non-HTTPS source URL.');
  const response = await fetch(safe, { headers:{Accept:'application/json','User-Agent':UA}, signal:AbortSignal.timeout(TIMEOUT), redirect:'error' });
  if ([401,403,429,503].includes(response.status)) throw new Error(`SOURCE_PAUSE:${response.status}:${response.headers.get('retry-after')||''}:source ${new URL(url).hostname}`);
  if (!response.ok) throw new Error(`Source returned HTTP ${response.status}`);
  const contentType=response.headers.get('content-type')||'';
  if(!contentType.toLowerCase().includes('json')){
    const body=(await response.text()).slice(0,2000).toLowerCase();
    if(/captcha|cloudflare|verify you are human|access denied|unusual traffic/.test(body)) throw new Error('Access challenge detected; source paused without attempting a bypass.');
    throw new Error('Source returned a non-JSON response; collector stopped.');
  }
  const payload=await response.json();
  if(payload?.error) throw new Error(`Source API error: ${String(payload.error.message||payload.error.code||'unknown')}`);
  return payload;
}
async function discoverArcgis(query: string): Promise<Candidate[]> {
  const url = new URL('https://www.arcgis.com/sharing/rest/search');
  url.searchParams.set('q', `(${query}) AND type:"Feature Service"`); url.searchParams.set('f','json'); url.searchParams.set('num','100');
  const json = await getJson(url.toString());
  return (json.results || []).map((x:any)=>arcgisCandidate(x,query)).filter(Boolean) as Candidate[];
}
async function discoverSocrata(query: string): Promise<Candidate[]> {
  const url = new URL('https://api.us.socrata.com/api/catalog/v1');
  url.searchParams.set('q',query); url.searchParams.set('limit','100'); url.searchParams.set('only','dataset');
  const json = await getJson(url.toString());
  return (json.results || []).map((x:any)=>socrataCandidate(x,query)).filter(Boolean) as Candidate[];
}
export function inferSourceJurisdiction(title: string, publisher: string, query = ''): {state:string|null; county:string|null} {
  const text = `${title} ${publisher} ${query}`;
  const states: Record<string,string> = {Alabama:'AL',Alaska:'AK',Arizona:'AZ',Arkansas:'AR',California:'CA',Colorado:'CO',Connecticut:'CT',Delaware:'DE',Florida:'FL',Georgia:'GA',Hawaii:'HI',Idaho:'ID',Illinois:'IL',Indiana:'IN',Iowa:'IA',Kansas:'KS',Kentucky:'KY',Louisiana:'LA',Maine:'ME',Maryland:'MD',Massachusetts:'MA',Michigan:'MI',Minnesota:'MN',Mississippi:'MS',Missouri:'MO',Montana:'MT',Nebraska:'NE',Nevada:'NV', 'New Hampshire':'NH','New Jersey':'NJ','New Mexico':'NM','New York':'NY','North Carolina':'NC','North Dakota':'ND',Ohio:'OH',Oklahoma:'OK',Oregon:'OR',Pennsylvania:'PA','Rhode Island':'RI','South Carolina':'SC','South Dakota':'SD',Tennessee:'TN',Texas:'TX',Utah:'UT',Vermont:'VT',Virginia:'VA',Washington:'WA','West Virginia':'WV',Wisconsin:'WI',Wyoming:'WY'};
  for (const [name,code] of Object.entries(states)) if (new RegExp(`\\b${name}\\b`,'i').test(text)) return {state:code,county:null};
  return {state:null,county:null};
}
export async function discoverNationwideSources(): Promise<DiscoveryResult> {
  if (!isPostgresConfigured()) throw new Error('DATABASE_URL is required for durable nationwide source discovery.');
  const queryGroups = [
    'probate court estate docket',
    'notice to creditors estate probate',
    'county assessor parcel property tax',
    'county recorder deeds land records',
    'property parcel GIS tax roll',
  ];
  const found = new Map<string,Candidate>();
  let queryCount = 0;
  for (const state of US_STATES) {
    for (const group of queryGroups) {
      const q = `${group} ${state.name}`;
      for (const provider of ['arcgis_hub','socrata'] as const) {
        const items = provider === 'arcgis_hub' ? await discoverArcgis(q) : await discoverSocrata(q);
        for (const item of items) {
          const j = inferSourceJurisdiction(item.title,item.publisher,item.discoveryQuery);
          if (j.state && j.state !== state.code) continue;
          found.set(`${item.provider}:${item.domain}:${item.externalId}`,item);
        }
        queryCount++;
        await wait(1200);
      }
    }
  }
  const byKind: Record<string,number> = {};
  let insertedOrUpdated = 0;
  for (const item of found.values()) {
    const j = inferSourceJurisdiction(item.title,item.publisher,item.discoveryQuery);
    const stateMeta = US_STATES.find(st => st.code === j.state);
    const countyMatch = (String(item.title) + ' ' + String(item.publisher)).match(/\b([A-Z][a-z]+(?:\s+[A-Z][a-z]+)?)\s+County\b/i);

    const county = countyMatch?.[1] || null;
    const authorization: Authorization = openLicense(item.licenseName,item.licenseUrl) ? 'approved_open_license' : 'pending_review';
    const id = `${item.provider}:${item.domain}:${item.externalId}`;
    await queryPg(`INSERT INTO public.data_sources
      (id,provider,source_kind,title,publisher,jurisdiction_state,jurisdiction_county,jurisdiction_timezone,domain,dataset_url,api_url,external_id,license_name,license_url,terms_url,attribution,authorization_status,discovery_query,source_metadata,last_checked_at)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19::jsonb,now())
      ON CONFLICT (id) DO UPDATE SET title=EXCLUDED.title,publisher=EXCLUDED.publisher,
      jurisdiction_state=COALESCE(EXCLUDED.jurisdiction_state,public.data_sources.jurisdiction_state),
      jurisdiction_county=COALESCE(EXCLUDED.jurisdiction_county,public.data_sources.jurisdiction_county),
      jurisdiction_timezone=COALESCE(EXCLUDED.jurisdiction_timezone,public.data_sources.jurisdiction_timezone),
      license_name=EXCLUDED.license_name,license_url=EXCLUDED.license_url,terms_url=EXCLUDED.terms_url,
      attribution=EXCLUDED.attribution,
      authorization_status=CASE WHEN public.data_sources.paused_reason IS NOT NULL THEN public.data_sources.authorization_status ELSE EXCLUDED.authorization_status END,
      source_metadata=EXCLUDED.source_metadata,last_checked_at=now()`,
      [id,item.provider,item.sourceKind,item.title,item.publisher,j.state,county,stateMeta?.timezone || null,item.domain,item.datasetUrl,item.apiUrl,item.externalId,item.licenseName,item.licenseUrl,item.termsUrl,item.attribution,authorization,item.discoveryQuery,JSON.stringify(item.metadata)]);
    insertedOrUpdated++; byKind[item.sourceKind]=(byKind[item.sourceKind]||0)+1;
  }
  return {queries:queryCount,candidates:found.size,insertedOrUpdated,byKind};
}

const PRIVATE_CONTACT_FIELD = /(?:^|_)(?:date_of_birth|birth_date|birthdate|dateofbirth|dob|ssn|social_security_number|tax_id|taxpayer_id|itin|email|phone|telephone|mobile|fax)(?:$|_)/i;
// Only explicitly labeled situs/property fields survive. Generic and person/owner
// address fields are discarded because court and assessor feeds often mix mailing
// addresses into the same record as parcel attributes.
const PRIVATE_MAILING_FIELD = /^(?:address|addr|address[0-9]*|addr[0-9]*|mailing_address|mailing_addr[0-9]*|mail_address|mail_addr[0-9]*|owner_address|owner_addr[0-9]*|owner_mail(?:ing)?_(?:address|addr[0-9]*)|own_addr[0-9]*|own_address|party_?(?:address|addr[0-9]*)|decedent_?(?:address|addr[0-9]*)|heir_?(?:address|addr[0-9]*)|executor_?(?:address|addr[0-9]*)|administrator_?(?:address|addr[0-9]*)|attorney_?(?:address|addr[0-9]*)|personal_representative_?(?:address|addr[0-9]*))$/i;

export function sanitizePublicRecord(record: Record<string, unknown>): Record<string, unknown> {
  const safe: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(record)) {
    if (PRIVATE_CONTACT_FIELD.test(key) || PRIVATE_MAILING_FIELD.test(key)) continue;
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      safe[key] = sanitizePublicRecord(value as Record<string, unknown>);
    } else if (Array.isArray(value)) {
      safe[key] = value.map((item) => item && typeof item === 'object' && !Array.isArray(item)
        ? sanitizePublicRecord(item as Record<string, unknown>) : item);
    } else {
      safe[key] = value;
    }
  }
  return safe;
}

function fieldValue(row:any, pattern:RegExp): string {
  if(!row||typeof row!=='object') return '';
  const entry=Object.entries(row).find(([key,value])=>pattern.test(key.toLowerCase()) && value!==null && value!==undefined && String(value).trim()!=='');
  return entry ? String(entry[1]).trim() : '';
}
export function extractPropertyAddress(record: Record<string, unknown>): string {
  return fieldValue(record,/^(?:property_address|property_situs_address|situs_address|situsaddr|site_address|site_addr|real_property_address|subject_property_address|physical_address|phy_addr1)$/i);
}
export function extractParcelIdentifier(record: Record<string, unknown>): string {
  return fieldValue(record,/^(?:apn|parcel_id|parcel_number|parcel_no|parcel|folio|folio_number|parcelid)$/i);
}
export function extractParcelOwnerName(record: Record<string, unknown>): string {
  return fieldValue(record,/^(?:owner|owner_name|ownername|own_name|own_name1|own_name_1|ownr_name|taxpayer_name)$/i);
}
export function normalizeOwnerNameForMatch(value: string): string {
  let name=value.normalize('NFKD').replace(/[\u0300-\u036f]/g,'').trim();
  const parts=name.split(',').map(part=>part.trim()).filter(Boolean);
  if(parts.length>1) name=[...parts.slice(1),parts[0]].join(' ');
  name=name.replace(/^(?:IN RE\s+)?ESTATE OF[:\s]*/i,'').replace(/\b(?:ESTATE|DECEASED)\b/gi,' ');
  return name.toUpperCase().replace(/[^A-Z0-9]/g,'');
}

export function normalizeCountyNameForMatch(value: string): string {
  return value.trim().replace(/\s+county$/i,'').replace(/\s+/g,' ').toLowerCase();
}

type ActiveProbateOwner = { case_number: string; county_name: string; subject_name: string | null; event_type: string | null };
type ActiveProbateOwnerIndex = Map<string, ActiveProbateOwner[]>;

export function buildProbateOwnerMatchKey(state: string, county: string, ownerName: string): string {
  return `${state.toUpperCase()}|${normalizeCountyNameForMatch(county)}|${normalizeOwnerNameForMatch(ownerName)}`;
}

async function loadActiveProbateOwnerIndex(source: any): Promise<ActiveProbateOwnerIndex> {
  const state=String(source.jurisdiction_state||'').toUpperCase();
  if(!/^[A-Z]{2}$/.test(state)) return new Map();
  const county=normalizeCountyNameForMatch(String(source.jurisdiction_county||''));
  const result=await queryPg<ActiveProbateOwner>(
    `SELECT DISTINCT ON (case_number,county_name) case_number,county_name,subject_name,event_type
     FROM public.probate_case_events
     WHERE state_code=$1
       AND ($2='' OR lower(regexp_replace(county_name,'[[:space:]]+county$','','i'))=$2)
       AND event_type NOT LIKE 'DOCKET_EVENT:%'
     ORDER BY case_number,county_name,event_date DESC NULLS LAST`,
    [state,county]
  );
  const index:ActiveProbateOwnerIndex=new Map();
  for(const row of result?.rows??[]){
    if(!row.subject_name || !isActiveProbateStatus(row.event_type||'')) continue;
    const key=buildProbateOwnerMatchKey(state,row.county_name,row.subject_name);
    const existing=index.get(key)??[];
    existing.push(row);
    index.set(key,existing);
  }
  return index;
}

export function isActiveProbateStatus(status: string): boolean {
  const value=status.trim().toLowerCase();
  if(!value || value.startsWith('docket_event:') || /unknown|closed|disposed|dismissed|withdrawn|terminated|finalized|inactive|cancelled|canceled|denied|transferred/.test(value)) return false;
  return /open|active|pending|filed|undisposed|in progress|awaiting|probate/.test(value);
}

async function persistProbateEvent(source:any, record:any, externalId:string):Promise<void>{
  if(!['probate_docket','estate_notice'].includes(String(source.source_kind))) return;
  const state=String(fieldValue(record,/^(state|state_code|state_abbr)$/)||source.jurisdiction_state||'').toUpperCase();
  const county=fieldValue(record,/^(county|county_name|court_county|jurisdiction_county)$/)||String(source.jurisdiction_county||'');
  const caseNumber=fieldValue(record,/(case|docket|estate).*(number|no|id)|^(caseno|docketno)$/);
  if(!/^[A-Z]{2}$/.test(state)||!county||!caseNumber) return;
  const decedent=fieldValue(record,/(decedent.*name|estate.*name|subject.*name|party.*name)/);
  const address=extractPropertyAddress(record);
  const apn=extractParcelIdentifier(record);
  const rawEventDate=fieldValue(record,/(filing|filed|event|record).*(date|at)?/);
  const parsedEventDate=rawEventDate ? new Date(rawEventDate) : null;
  const eventDate=parsedEventDate && !Number.isNaN(parsedEventDate.getTime()) ? parsedEventDate.toISOString().slice(0,10) : '';
  const status=fieldValue(record,/(case|estate).*(status|disposition)/)||'unknown';
  const sourceUrl=fieldValue(record,/(source|docket|record).*(url|link)|^url$/);
  await queryPg(`INSERT INTO public.probate_case_events
    (source_id,external_case_id,state_code,county_name,case_number,event_type,event_date,subject_name,property_address,parcel_apn,source_url,raw_payload)
    VALUES($1,$2,$3,$4,$5,$6,NULLIF($7,'')::date,$8,$9,$10,$11,$12::jsonb)
    ON CONFLICT(source_id,external_case_id,event_type,event_date) DO UPDATE SET
      subject_name=COALESCE(NULLIF(EXCLUDED.subject_name,''),public.probate_case_events.subject_name),
      property_address=COALESCE(NULLIF(EXCLUDED.property_address,''),public.probate_case_events.property_address),
      parcel_apn=COALESCE(NULLIF(EXCLUDED.parcel_apn,''),public.probate_case_events.parcel_apn),
      raw_payload=EXCLUDED.raw_payload,observed_at=now()`,
    [source.id,externalId,state,county,caseNumber,status,eventDate,decedent,address,apn,sourceUrl,JSON.stringify(record)]);
  if((address||apn)&&isActiveProbateStatus(status)){
    const candidateId=digest({state,county:county.toLowerCase(),caseNumber:caseNumber.toLowerCase()});
    await queryPg(`INSERT INTO public.probate_property_candidates
      (candidate_id,state_code,county_name,case_number,decedent_name,filing_date,property_address,parcel_apn,case_status,court_evidence,last_case_check_at)
      VALUES($1,$2,$3,$4,NULLIF($5,''),NULLIF($6,'')::date,NULLIF($7,''),NULLIF($8,''),$9,$10::jsonb,now())
      ON CONFLICT(state_code,county_name,case_number) DO UPDATE SET
        decedent_name=COALESCE(NULLIF(EXCLUDED.decedent_name,''),public.probate_property_candidates.decedent_name),
        filing_date=COALESCE(EXCLUDED.filing_date,public.probate_property_candidates.filing_date),
        property_address=COALESCE(NULLIF(EXCLUDED.property_address,''),public.probate_property_candidates.property_address),
        parcel_apn=COALESCE(NULLIF(EXCLUDED.parcel_apn,''),public.probate_property_candidates.parcel_apn),
        case_status=EXCLUDED.case_status,court_evidence=EXCLUDED.court_evidence,last_seen_at=now(),last_case_check_at=now()`,
      [candidateId,state,county,caseNumber,decedent,eventDate,address,apn,status,JSON.stringify({sourceId:source.id,externalId,sourceUrl,record})]);
  }
}
async function persistAssessorMatch(source:any, record:any, externalId:string, ownerIndex:ActiveProbateOwnerIndex):Promise<void>{
  if(!['assessor_parcel','tax_roll','recorder_deed'].includes(String(source.source_kind))) return;
  const state=String(fieldValue(record,/^(state|state_code|state_abbr)$/)||source.jurisdiction_state||'').toUpperCase();
  const county=normalizeCountyNameForMatch(fieldValue(record,/^(county|county_name|court_county)$/)||String(source.jurisdiction_county||''));
  const apn=extractParcelIdentifier(record);
  const address=extractPropertyAddress(record);
  if(!/^[A-Z]{2}$/.test(state)||!county||(!apn&&!address)) return;
  const eventType=fieldValue(record,/(sale|deed|transfer|recording).*(status|type)|^(status|record_type|transaction_type)$/);
  const explicitTransfer=/sale|deed|transfer|conveyance|sold/i.test(eventType);
  const ownerName=normalizeOwnerNameForMatch(extractParcelOwnerName(record));
  const assessorEvidence={sourceId:source.id,externalId,matchMethod:'parcel_identifier_or_situs',record};
  await queryPg(`UPDATE public.probate_property_candidates SET
      assessor_source_id=$1,assessor_record_id=$2,assessor_evidence=$3::jsonb,
      property_availability=CASE WHEN $4 THEN 'unavailable' ELSE property_availability END,
      last_property_check_at=now()
    WHERE state_code=$5 AND (
      ($6<>'' AND regexp_replace(upper(COALESCE(parcel_apn,'')),'[^A-Z0-9]','','g')=regexp_replace(upper($6),'[^A-Z0-9]','','g'))
      OR ($7<>'' AND regexp_replace(upper(COALESCE(property_address,'')),'[^A-Z0-9]','','g')=regexp_replace(upper($7),'[^A-Z0-9]','','g'))
    ) AND ($8='' OR lower(county_name)=lower($8))`,
    [source.id,externalId,JSON.stringify(assessorEvidence),explicitTransfer,state,apn,address,county]);

  // Exact owner-name matches create reviewable property candidates when the
  // court feed did not expose a situs address. They are not title verification.
  if(ownerName && (apn || address)){
    const matches=ownerIndex.get(buildProbateOwnerMatchKey(state,county,ownerName))??[];
    for(const match of matches){
      const candidateId=digest({state,county:county.toLowerCase(),caseNumber:match.case_number.toLowerCase()});
      await queryPg(`INSERT INTO public.probate_property_candidates
        (candidate_id,state_code,county_name,case_number,decedent_name,property_address,parcel_apn,case_status,court_evidence,last_case_check_at,last_property_check_at,assessor_source_id,assessor_record_id,assessor_evidence)
       VALUES($1,$2,$3,$4,NULLIF($5,''),NULLIF($6,''),NULLIF($7,''),$8,$9::jsonb,now(),now(),$10,$11,$12::jsonb)
       ON CONFLICT(state_code,county_name,case_number) DO UPDATE SET
         property_address=COALESCE(NULLIF(EXCLUDED.property_address,''),public.probate_property_candidates.property_address),
         parcel_apn=COALESCE(NULLIF(EXCLUDED.parcel_apn,''),public.probate_property_candidates.parcel_apn),
         assessor_source_id=EXCLUDED.assessor_source_id,assessor_record_id=EXCLUDED.assessor_record_id,
         assessor_evidence=EXCLUDED.assessor_evidence,last_seen_at=now(),last_property_check_at=now()`,
        [candidateId,state,county,match.case_number,match.subject_name||ownerName,address,apn,match.event_type||'unknown',
         JSON.stringify({matchMethod:'exact_normalized_owner_name',confidence:'review_required',warning:'Owner-name match is a candidate only; verify ownership and estate interest against official deed and probate documents.',probateSourceEvent:match}),
         source.id,externalId,JSON.stringify(assessorEvidence)]);
    }
  }
}
export function buildSocrataOwnerLookupUrl(apiUrl:string, ownerField:string, ownerName:string, countyField?:string, countyName?:string, limit=25):string {
  const validField=(value:string)=>/^[A-Za-z_][A-Za-z0-9_]*$/.test(value);
  if(!validField(ownerField) || (countyField && !validField(countyField))) throw new Error('Targeted lookup field mapping is invalid.');
  const escape=(value:string)=>value.replace(/\\/g,'\\\\').replace(/'/g,"\\'");
  const clauses=[`${ownerField} = '${escape(ownerName)}'`];
  if(countyField && countyName) clauses.push(`${countyField} = '${escape(countyName)}'`);
  const url=new URL(apiUrl);
  url.searchParams.set('$where',clauses.join(' AND '));
  url.searchParams.set('$limit',String(Math.min(25,Math.max(1,Math.trunc(limit)))));
  url.searchParams.set('$order',':updated_at DESC');
  return url.toString();
}

export function buildArcgisOwnerLookupUrl(apiUrl:string, layerId:number, ownerField:string, ownerName:string, countyField?:string, countyName?:string, limit=25):string {
  const validField=(value:string)=>/^[A-Za-z_][A-Za-z0-9_]*$/.test(value);
  if(!Number.isInteger(layerId) || layerId<0 || !validField(ownerField) || (countyField && !validField(countyField))) throw new Error('Targeted lookup field mapping is invalid.');
  const base=new URL(apiUrl);
  if(base.protocol!=='https:' || !/FeatureServer\/?$/i.test(base.pathname)) throw new Error('ArcGIS targeted lookup requires a FeatureServer service URL.');
  const escape=(value:string)=>value.replace(/'/g,"''");
  const clauses=[`${ownerField} = '${escape(ownerName)}'`];
  if(countyField && countyName) clauses.push(`${countyField} = '${escape(countyName)}'`);
  const url=new URL(`${base.toString().replace(/\/+$/, '')}/${layerId}/query`);
  url.searchParams.set('where',clauses.join(' AND '));
  url.searchParams.set('outFields','*');
  url.searchParams.set('returnGeometry','false');
  url.searchParams.set('f','json');
  url.searchParams.set('resultRecordCount',String(Math.min(25,Math.max(1,Math.trunc(limit)))));
  url.searchParams.set('orderByFields','OBJECTID DESC');
  return url.toString();
}


/** Regrid's owner endpoint expects "Last, First" and prefix-matches; results are exact-validated before persistence. */
export function formatRegridOwnerQuery(value:string):string {
  const clean=value.trim().replace(/^(?:IN RE\\s+)?ESTATE OF[:\\s]*/i,'').replace(/\\b(?:ESTATE|DECEASED)\\b/gi,' ').replace(/\\s+/g,' ').trim();
  if(clean.includes(',')) return clean;
  const parts=clean.split(' ').filter(Boolean);
  if(parts.length<2) throw new Error('Regrid owner lookup requires a first and last name.');
  return parts.length===2 ? `${parts[1]}, ${parts[0]}` : `${parts[parts.length-1]}, ${parts.slice(0,-1).join(' ')}`;
}
export function buildRegridOwnerLookupUrl(apiUrl:string,ownerName:string,countyPath:string,limit=25):string {
  if(!/^\\/us\\/[a-z]{2}\\/[a-z0-9-]+$/i.test(countyPath)) throw new Error('Regrid county path must identify one US state and county.');
  const url=new URL(apiUrl);
  if(url.protocol!=='https:' || url.hostname!=='app.regrid.com' || !url.pathname.endsWith('/parcels/owner')) throw new Error('Regrid lookup requires the documented parcel owner endpoint.');
  if(ownerName.trim().length<4) throw new Error('Regrid owner lookup requires at least four characters.');
  url.searchParams.set('owner',ownerName);
  url.searchParams.set('path',countyPath);
  url.searchParams.set('limit',String(Math.min(25,Math.max(1,Math.trunc(limit)))));
  url.searchParams.set('return_geometry','false');
  return url.toString();
}
async function getRegridJson(url:string,token:string):Promise<any>{
  const safe=safeHttpUrl(url);
  if(!safe || new URL(safe).hostname!=='app.regrid.com') throw new Error('Blocked invalid Regrid API URL.');
  const response=await fetch(safe,{headers:{Accept:'application/geo+json, application/json','User-Agent':UA,'x-regrid-token':token},signal:AbortSignal.timeout(TIMEOUT),redirect:'error'});
  if([401,403,429,503].includes(response.status)) throw new Error(`SOURCE_PAUSE:${response.status}:${response.headers.get('retry-after')||''}:Regrid API`);
  if(!response.ok) throw new Error(`Regrid API returned HTTP ${response.status}`);
  const payload=await response.json();
  if(payload?.error) throw new Error(`Regrid API error: ${String(payload.error.message||payload.error)}`);
  return payload;
}

/** One candidate -> one licensed Regrid owner search; never a county-wide owner enumeration. */
export async function lookupProbateCandidateOnRegridAssessor(sourceId:string,candidateId:string):Promise<CollectionResult>{
  if(!isPostgresConfigured()) throw new Error('DATABASE_URL is required.');
  const token=process.env.REGRID_API_TOKEN?.trim();
  if(!token) throw new Error('REGRID_API_TOKEN is required for the Regrid parcel API.');
  const sourceResult=await queryPg('SELECT * FROM public.data_sources WHERE id=$1',[sourceId]);
  if(!sourceResult) throw new Error('Database query did not return a source row.');
  const source=sourceResult.rows[0];
  if(!source || source.provider!=='other' || source.adapter_key!=='regrid_api' || source.source_kind!=='assessor_parcel') throw new Error('Targeted lookup requires a registered Regrid assessor source.');
  if(source.authorization_status!=='approved_contract') throw new Error('Regrid API access requires an approved commercial agreement.');
  const metadata=source.source_metadata?.targeted_lookup;
  if(!metadata || metadata.enabled!==true || metadata.reviewed!==true || metadata.automation_permitted!==true || !String(metadata.permission_evidence||'').startsWith('https://')) throw new Error('Regrid lookup requires reviewed API permission evidence and an enabled county mapping.');
  const countyPath=String(metadata.county_path||'');
  if(!/^\\/us\\/[a-z]{2}\\/[a-z0-9-]+$/i.test(countyPath)) throw new Error('Regrid source is missing its reviewed state/county path.');
  const candidateResult=await queryPg(`SELECT * FROM public.probate_property_candidates WHERE candidate_id=$1 AND state_code=$2
    AND lower(regexp_replace(county_name,'[[:space:]]+county
export async function lookupProbateCandidateOnArcgisAssessor(sourceId:string,candidateId:string):Promise<CollectionResult>{
  if(!isPostgresConfigured()) throw new Error('DATABASE_URL is required.');
  const sourceResult=await queryPg('SELECT * FROM public.data_sources WHERE id=$1',[sourceId]);
  if(!sourceResult) throw new Error('Database query did not return a source row.');
  const source=sourceResult.rows[0];
  if(!source || source.provider!=='arcgis_hub' || source.source_kind!=='assessor_parcel') throw new Error('Targeted lookup requires a registered ArcGIS assessor source.');
  if(!['approved_open_license','approved_contract'].includes(String(source.authorization_status))) throw new Error('Targeted lookup source is not approved for automated access.');
  const metadata=source.source_metadata?.targeted_lookup;
  if(!metadata || metadata.enabled!==true || metadata.reviewed!==true || metadata.automation_permitted!==true || !String(metadata.permission_evidence||'').startsWith('https://')) throw new Error('Targeted lookup requires a reviewed field mapping, explicit automation permission, and official permission evidence.');
  const ownerField=String(metadata.owner_field||'');
  const countyField=metadata.county_field ? String(metadata.county_field) : '';
  const layerId=Number(metadata.layer_id);
  if(!Number.isInteger(layerId) || layerId<0 || !/^[A-Za-z_][A-Za-z0-9_]*$/.test(ownerField) || (countyField && !/^[A-Za-z_][A-Za-z0-9_]*$/.test(countyField))) throw new Error('Targeted lookup field mapping is invalid.');
  const candidateResult=await queryPg('SELECT * FROM public.probate_property_candidates WHERE candidate_id=$1 AND state_code=$2 AND lower(county_name)=lower($3)',[candidateId,source.jurisdiction_state,source.jurisdiction_county]);
  if(!candidateResult) throw new Error('Database query did not return candidate state.');
  const candidate=candidateResult.rows[0];
  if(!candidate || !candidate.decedent_name || !isActiveProbateStatus(String(candidate.case_status||''))) throw new Error('Targeted lookup requires an active probate candidate with a decedent name in the same county.');
  const queryHash=digest({sourceId,candidateId,ownerName:normalizeOwnerNameForMatch(String(candidate.decedent_name)),layerId});
  const audit=await queryPg(`INSERT INTO public.source_targeted_lookup_runs(source_id,candidate_id,query_sha256,status)
    VALUES($1,$2,$3,'running') RETURNING id`,[sourceId,candidateId,queryHash]);
  if(!audit) throw new Error('Could not create targeted lookup audit record.');
  const runId=audit.rows[0].id;
  let received=0,inserted=0,updated=0,unchanged=0,rejected=0;
  try{
    const interval=Math.min(60000,Math.max(5000,Number(metadata.internal_min_interval_ms)||10000));
    await wait(interval);
    const url=buildArcgisOwnerLookupUrl(String(source.api_url),layerId,ownerField,String(candidate.decedent_name),countyField,String(source.jurisdiction_county||''),Number(metadata.max_results)||25);
    const payload=await getJson(url);
    if(!Array.isArray(payload.features)) throw new Error('ArcGIS targeted lookup returned a response without a feature array.');
    const rows=payload.features.map((feature:any)=>feature?.attributes).filter((row:any)=>row && typeof row==='object');
    received=payload.features.length;
    const ownerIndex=await loadActiveProbateOwnerIndex(source);
    for(let i=0;i<rows.length;i++){
      const safeRow=sanitizePublicRecord(rows[i] as Record<string,unknown>);
      if(normalizeOwnerNameForMatch(extractParcelOwnerName(safeRow))!==normalizeOwnerNameForMatch(String(candidate.decedent_name))){rejected++;continue;}
      const objectId=fieldValue(safeRow,/^(?:objectid|fid|parcel_id|apn|folio)$/i);
      if(!objectId){rejected++;continue;}
      const externalId=`layer-${layerId}:${objectId}`;
      const hash=digest(safeRow);
      const prior=await queryPg('SELECT payload_sha256 FROM public.source_observations WHERE source_id=$1 AND external_record_id=$2',[sourceId,externalId]);
      if(!prior) throw new Error('Database query did not return observation state.');
      await queryPg(`INSERT INTO public.source_observations(source_id,external_record_id,record_kind,jurisdiction_state,jurisdiction_county,payload,payload_sha256)
        VALUES($1,$2,$3,$4,$5,$6::jsonb,$7)
        ON CONFLICT(source_id,external_record_id) DO UPDATE SET payload=EXCLUDED.payload,payload_sha256=EXCLUDED.payload_sha256,last_seen_at=now(),is_current=true`,
        [sourceId,externalId,source.source_kind,source.jurisdiction_state,source.jurisdiction_county,JSON.stringify(safeRow),hash]);
      if(prior.rowCount===0)inserted++;else if(prior.rows[0].payload_sha256===hash)unchanged++;else updated++;
      await persistAssessorMatch(source,safeRow,externalId,ownerIndex);
    }
    await queryPg(`UPDATE public.source_targeted_lookup_runs SET completed_at=now(),status='completed',records_received=$2,records_inserted=$3,records_updated=$4,records_unchanged=$5,records_rejected=$6 WHERE id=$1`,[runId,received,inserted,updated,unchanged,rejected]);
    return {pages:1,received,inserted,updated,unchanged,rejected};
  }catch(error){
    const message=error instanceof Error?error.message:String(error);
    await queryPg(`UPDATE public.source_targeted_lookup_runs SET completed_at=now(),status='failed',records_received=$2,records_inserted=$3,records_updated=$4,records_unchanged=$5,records_rejected=$6,error_message=$7 WHERE id=$1`,[runId,received,inserted,updated,unchanged,rejected,message]);
    throw error;
  }
}

export async function lookupProbateCandidateOnAssessor(sourceId:string,candidateId:string):Promise<CollectionResult>{
  const result=await queryPg('SELECT provider FROM public.data_sources WHERE id=$1',[sourceId]);
  const provider=result?.rows[0]?.provider;
  if(provider==='socrata') return lookupProbateCandidateOnSocrataAssessor(sourceId,candidateId);
  if(provider==='arcgis_hub') return lookupProbateCandidateOnArcgisAssessor(sourceId,candidateId);
  const source=await queryPg('SELECT adapter_key FROM public.data_sources WHERE id=$1',[sourceId]);
  if(provider==='other' && source?.rows[0]?.adapter_key==='regrid_api') return lookupProbateCandidateOnRegridAssessor(sourceId,candidateId);
  throw new Error('Targeted assessor lookup supports only reviewed Socrata, ArcGIS Feature Service, and licensed Regrid sources.');
}

/**
 * Searches an assessor dataset for one active probate candidate at a time.
 * It deliberately does not enumerate the assessor dataset or infer access rights:
 * source authorization and a reviewed exact-field mapping are prerequisites.
 */
export async function lookupProbateCandidateOnSocrataAssessor(sourceId:string,candidateId:string):Promise<CollectionResult>{
  if(!isPostgresConfigured()) throw new Error('DATABASE_URL is required.');
  const sourceResult=await queryPg('SELECT * FROM public.data_sources WHERE id=$1',[sourceId]);
  if(!sourceResult) throw new Error('Database query did not return a source row.');
  const source=sourceResult.rows[0];
  if(!source || source.provider!=='socrata' || source.source_kind!=='assessor_parcel') throw new Error('Targeted lookup requires a registered Socrata assessor source.');
  if(!['approved_open_license','approved_contract'].includes(String(source.authorization_status))) throw new Error('Targeted lookup source is not approved for automated access.');
  const metadata=source.source_metadata?.targeted_lookup;
  if(!metadata || metadata.enabled!==true || metadata.reviewed!==true || metadata.automation_permitted!==true || !String(metadata.permission_evidence||'').startsWith('https://')) throw new Error('Targeted lookup requires a reviewed field mapping, explicit automation permission, and official permission evidence.');
  const ownerField=String(metadata.owner_field||'');
  const countyField=metadata.county_field ? String(metadata.county_field) : '';
  if(!/^[A-Za-z_][A-Za-z0-9_]*$/.test(ownerField) || (countyField && !/^[A-Za-z_][A-Za-z0-9_]*$/.test(countyField))) throw new Error('Targeted lookup field mapping is invalid.');
  const candidateResult=await queryPg('SELECT * FROM public.probate_property_candidates WHERE candidate_id=$1 AND state_code=$2 AND lower(county_name)=lower($3)',[candidateId,source.jurisdiction_state,source.jurisdiction_county]);
  if(!candidateResult) throw new Error('Database query did not return candidate state.');
  const candidate=candidateResult.rows[0];
  if(!candidate || !candidate.decedent_name || !isActiveProbateStatus(String(candidate.case_status||''))) throw new Error('Targeted lookup requires an active probate candidate with a decedent name in the same county.');
  const queryHash=digest({sourceId,candidateId,ownerName:normalizeOwnerNameForMatch(String(candidate.decedent_name))});
  const audit=await queryPg(`INSERT INTO public.source_targeted_lookup_runs(source_id,candidate_id,query_sha256,status)
    VALUES($1,$2,$3,'running') RETURNING id`,[sourceId,candidateId,queryHash]);
  if(!audit) throw new Error('Could not create targeted lookup audit record.');
  const runId=audit.rows[0].id;
  let received=0,inserted=0,updated=0,unchanged=0,rejected=0;
  try{
    const interval=Math.min(60000,Math.max(5000,Number(metadata.internal_min_interval_ms)||10000));
    await wait(interval);
    const url=buildSocrataOwnerLookupUrl(String(source.api_url),ownerField,String(candidate.decedent_name),countyField,String(source.jurisdiction_county||''),Number(metadata.max_results)||25);
    const rows=await getJson(url);
    if(!Array.isArray(rows)) throw new Error('Socrata targeted lookup returned a non-array response.');
    received=rows.length;
    const ownerIndex=await loadActiveProbateOwnerIndex(source);
    for(let i=0;i<rows.length;i++){
      const row=rows[i];
      if(!row || typeof row!=='object'){rejected++;continue;}
      const safeRow=sanitizePublicRecord(row as Record<string,unknown>);
      const returnedOwner=normalizeOwnerNameForMatch(extractParcelOwnerName(safeRow));
      if(returnedOwner!==normalizeOwnerNameForMatch(String(candidate.decedent_name))){rejected++;continue;}
      const externalId=socrataRecordId(safeRow,i);
      const hash=digest(safeRow);
      const prior=await queryPg('SELECT payload_sha256 FROM public.source_observations WHERE source_id=$1 AND external_record_id=$2',[sourceId,externalId]);
      if(!prior) throw new Error('Database query did not return observation state.');
      await queryPg(`INSERT INTO public.source_observations(source_id,external_record_id,record_kind,jurisdiction_state,jurisdiction_county,payload,payload_sha256)
        VALUES($1,$2,$3,$4,$5,$6::jsonb,$7)
        ON CONFLICT(source_id,external_record_id) DO UPDATE SET payload=EXCLUDED.payload,payload_sha256=EXCLUDED.payload_sha256,last_seen_at=now(),is_current=true`,
        [sourceId,externalId,source.source_kind,source.jurisdiction_state,source.jurisdiction_county,JSON.stringify(safeRow),hash]);
      if(prior.rowCount===0)inserted++;else if(prior.rows[0].payload_sha256===hash)unchanged++;else updated++;
      await persistAssessorMatch(source,safeRow,externalId,ownerIndex);
    }
    await queryPg(`UPDATE public.source_targeted_lookup_runs SET completed_at=now(),status='completed',records_received=$2,records_inserted=$3,records_updated=$4,records_unchanged=$5,records_rejected=$6 WHERE id=$1`,[runId,received,inserted,updated,unchanged,rejected]);
    return {pages:1,received,inserted,updated,unchanged,rejected};
  }catch(error){
    const message=error instanceof Error?error.message:String(error);
    await queryPg(`UPDATE public.source_targeted_lookup_runs SET completed_at=now(),status='failed',records_received=$2,records_inserted=$3,records_updated=$4,records_unchanged=$5,records_rejected=$6,error_message=$7 WHERE id=$1`,[runId,received,inserted,updated,unchanged,rejected,message]);
    throw error;
  }
}

export function buildSocrataPageUrl(apiUrl:string,offset:number,mode:'initial'|'incremental',lastSuccessAt?:string|null):string {
  const url=new URL(apiUrl);
  url.searchParams.set('$limit',String(PAGE_SIZE));
  url.searchParams.set('$offset',String(offset));
  // Socrata exposes :updated_at on datasets. A five-minute overlap protects
  // against timestamp precision and delayed indexing; writes are idempotent.
  if(mode==='incremental' && lastSuccessAt){
    const watermark=Date.parse(lastSuccessAt);
    if(Number.isFinite(watermark)){
      const since=new Date(Math.max(0,watermark-5*60_000)).toISOString();
      url.searchParams.set('$where',`:updated_at >= '${since}'`);
      url.searchParams.set('$order',':updated_at ASC');
    }
  }
  return url.toString();
}
function socrataRecordId(row:any,index:number): string {
  const id = row?.id ?? row?.sid ?? row?.parcel_id ?? row?.apn ?? row?.parcel_number ?? row?.case_number;
  return id == null ? `row-${index}-${digest(row).slice(0,16)}` : String(id);
}
export async function collectApprovedSocrataSource(sourceId:string, mode:'initial'|'incremental'='incremental'):Promise<CollectionResult>{
  if(!isPostgresConfigured()) throw new Error('DATABASE_URL is required.');
  const src = await queryPg('SELECT * FROM public.data_sources WHERE id=$1',[sourceId]);
  if(!src) throw new Error('Database query did not return a result.');
  const source = src.rows[0];
  if(!source) throw new Error(`Unknown source ${sourceId}`);
  if(source.provider!=='socrata') throw new Error('This collector only accepts Socrata sources.');
  if(mode==='incremental' && !source.last_success_at) throw new Error('Socrata incremental sync requires a completed initial ingestion first.');
  if(source.authorization_status!=='approved_open_license') throw new Error('Source is not approved by its explicit open-license evidence.');
  const ownerIndex=['assessor_parcel','tax_roll','recorder_deed'].includes(String(source.source_kind)) ? await loadActiveProbateOwnerIndex(source) : new Map<string,ActiveProbateOwner[]>();
  const run = await queryPg(`INSERT INTO public.source_ingestion_runs(source_id,run_mode) VALUES($1,$2) RETURNING id`,[sourceId,mode]);
  if(!run) throw new Error('Could not create source ingestion run.');
  const runId=run.rows[0].id;
  let offset=mode==='initial'?Math.max(0,Number(source.last_cursor||0)):0,pages=0,received=0,inserted=0,updated=0,unchanged=0,rejected=0;
  try {
    while(pages<2000){
      const pageUrl=buildSocrataPageUrl(String(source.api_url),offset,mode,source.last_success_at ? String(source.last_success_at) : null);
      const rows=await getJson(pageUrl);
      if(!Array.isArray(rows)) throw new Error('Socrata returned a non-array page.');
      pages++;received+=rows.length;
      for(let i=0;i<rows.length;i++){
        const row=rows[i];if(!row||typeof row!=='object'){rejected++;continue;}
        const safeRow=sanitizePublicRecord(row as Record<string,unknown>);
        const externalId=socrataRecordId(safeRow,offset+i);const hash=digest(safeRow);
        const prior=await queryPg('SELECT payload_sha256 FROM public.source_observations WHERE source_id=$1 AND external_record_id=$2',[sourceId,externalId]);
        if(!prior) throw new Error('Database query did not return observation state.');
        await queryPg(`INSERT INTO public.source_observations(source_id,external_record_id,record_kind,jurisdiction_state,jurisdiction_county,payload,payload_sha256)
          VALUES($1,$2,$3,$4,$5,$6::jsonb,$7)
          ON CONFLICT(source_id,external_record_id) DO UPDATE SET payload=EXCLUDED.payload,payload_sha256=EXCLUDED.payload_sha256,last_seen_at=now(),is_current=true`,
          [sourceId,externalId,source.source_kind,source.jurisdiction_state,source.jurisdiction_county,JSON.stringify(safeRow),hash]);
        if(prior.rowCount===0) inserted++; else if(prior.rows[0].payload_sha256===hash) unchanged++; else updated++;
        await persistProbateEvent(source,safeRow,externalId);
        await persistAssessorMatch(source,safeRow,externalId,ownerIndex);
      }
      if(rows.length<PAGE_SIZE) break;
      offset+=rows.length;
      await queryPg('UPDATE public.data_sources SET last_cursor=$2,last_checked_at=now() WHERE id=$1',[sourceId,String(offset)]);
      await wait(2000);
      if(pages>=2000) throw new Error("Socrata source exceeded the 1,000,000-row safety ceiling; checkpointed continuation is required.");
    }
    await queryPg(`UPDATE public.source_ingestion_runs SET completed_at=now(),status='completed',pages_fetched=$2,records_received=$3,records_inserted=$4,records_updated=$5,records_unchanged=$6,records_rejected=$7 WHERE id=$1`,[runId,pages,received,inserted,updated,unchanged,rejected]);
    // Incremental mode is a :updated_at delta, not a full snapshot. Never mark
    // untouched observations stale from a delta window; deletions require a
    // separately authorized full-snapshot reconciliation.
    await queryPg('UPDATE public.data_sources SET last_cursor=NULL,last_success_at=now(),last_modified_at=now(),consecutive_failures=0,paused_reason=NULL,next_eligible_at=NULL WHERE id=$1',[sourceId]);
    return {pages,received,inserted,updated,unchanged,rejected};
  } catch(error) {
    const message=error instanceof Error?error.message:String(error);
    const pause=message.match(/SOURCE_PAUSE:(401|403|429|503):([^:]*):/);
    const challenge=/access challenge|non-json response/i.test(message);
    const blocked=Boolean(pause&&(pause[1]==='401'||pause[1]==='403'))||challenge;
    const retryMs=pause?retryAfterMs(pause[2]||null):null;
    const nextEligible=blocked?'':new Date(Date.now()+Math.max(retryMs??(pause?60*60_000:15*60_000),15*60_000)).toISOString();
    await queryPg(`UPDATE public.source_ingestion_runs SET completed_at=now(),status='partial',pages_fetched=$2,records_received=$3,records_inserted=$4,records_updated=$5,records_unchanged=$6,records_rejected=$7,error_message=$8 WHERE id=$1`,[runId,pages,received,inserted,updated,unchanged,rejected,message]);
    await queryPg(`UPDATE public.data_sources SET consecutive_failures=consecutive_failures+1,paused_reason=$2,next_eligible_at=NULLIF($3,'')::timestamptz,authorization_status=CASE WHEN $4 THEN 'pending_review' ELSE authorization_status END WHERE id=$1`,[sourceId,message,nextEligible,blocked]);
    throw error;
  }
}

export function parseArcgisCheckpoint(value: unknown): { layerIndex: number; offset: number } {
  if (value == null || value === '') return { layerIndex: 0, offset: 0 };
  const raw = String(value);
  if (/^[0-9]+$/.test(raw)) return { layerIndex: 0, offset: Number(raw) };
  try {
    const parsed = JSON.parse(raw);
    if (Number.isInteger(parsed.layerIndex) && parsed.layerIndex >= 0 &&
        Number.isInteger(parsed.offset) && parsed.offset >= 0) {
      return { layerIndex: parsed.layerIndex, offset: parsed.offset };
    }
  } catch {
    // Report a single deterministic error below; never silently restart an unknown cursor.
  }
  throw new Error('ArcGIS initial-ingestion checkpoint is invalid; refusing to restart at an unknown position.');
}

/** Collects only publicly shared ArcGIS Feature Services carrying explicit open-license metadata. */
export async function collectApprovedArcgisSource(sourceId:string, mode:'initial'|'incremental'='incremental'):Promise<CollectionResult>{
  if(!isPostgresConfigured()) throw new Error('DATABASE_URL is required.');
  const src=await queryPg('SELECT * FROM public.data_sources WHERE id=$1',[sourceId]);
  if(!src) throw new Error('Database query did not return a source row.');
  const source=src.rows[0];
  if(!source) throw new Error(`Unknown source ${sourceId}`);
  if(source.provider!=='arcgis_hub') throw new Error('This collector only accepts ArcGIS sources.');
  if(source.authorization_status!=='approved_open_license') throw new Error('Source is not approved by explicit open-license evidence.');
  const ownerIndex=['assessor_parcel','tax_roll','recorder_deed'].includes(String(source.source_kind)) ? await loadActiveProbateOwnerIndex(source) : new Map<string,ActiveProbateOwner[]>();
  const serviceUrl=new URL(String(source.api_url));serviceUrl.searchParams.set('f','json');
  const service=await getJson(serviceUrl.toString());
  const layers=[...(Array.isArray(service.layers)?service.layers:[]),...(Array.isArray(service.tables)?service.tables:[])];
  if(layers.length===0) throw new Error('ArcGIS item is not a queryable Feature Service.');
  const checkpoint=mode==='initial' ? parseArcgisCheckpoint(source.last_cursor) : {layerIndex:0,offset:0};
  const resumeLayerIndex=checkpoint.layerIndex;
  const resumeOffset=checkpoint.offset;
  if(resumeLayerIndex>layers.length) throw new Error('ArcGIS checkpoint references a layer outside the current service schema.');
  const run=await queryPg('INSERT INTO public.source_ingestion_runs(source_id,run_mode) VALUES($1,$2) RETURNING id',[sourceId,mode]);
  if(!run) throw new Error('Could not create source ingestion run.');
  const runId=run.rows[0].id;
  let pages=0,received=0,inserted=0,updated=0,unchanged=0,rejected=0;
  try{
    for(let layerIndex=resumeLayerIndex;layerIndex<layers.length;layerIndex++){
      const layer=layers[layerIndex];
      const layerBase=String(source.api_url).replace(/\/$/,'')+'/'+Number(layer.id);
      const idsUrl=new URL(`${layerBase}/query`);
      idsUrl.searchParams.set('where','1=1');idsUrl.searchParams.set('returnIdsOnly','true');idsUrl.searchParams.set('f','json');
      const idResult=await getJson(idsUrl.toString());
      const objectIds=Array.isArray(idResult.objectIds)?idResult.objectIds:[];
      const firstOffset=mode==='initial' && layerIndex===resumeLayerIndex ? resumeOffset : 0;
      for(let offset=firstOffset;offset<objectIds.length;offset+=PAGE_SIZE){
        const batch=objectIds.slice(offset,offset+PAGE_SIZE);
        const pageUrl=new URL(`${layerBase}/query`);
        pageUrl.searchParams.set('objectIds',batch.join(','));pageUrl.searchParams.set('outFields','*');
        pageUrl.searchParams.set('returnGeometry','true');pageUrl.searchParams.set('f','json');
        const page=await getJson(pageUrl.toString());
        const features=Array.isArray(page.features)?page.features:[];
        pages++;received+=features.length;
        for(let i=0;i<features.length;i++){
          const feature=features[i];const attrs=feature?.attributes;
          if(!attrs||typeof attrs!=='object'){rejected++;continue;}
          const safeAttrs=sanitizePublicRecord(attrs as Record<string,unknown>);
          const externalId=String(safeAttrs.OBJECTID??safeAttrs.objectid??safeAttrs.FID??batch[i]??'');
          if(!externalId){rejected++;continue;}
          const payload={attributes:safeAttrs,geometry:feature.geometry??null,layerId:layer.id,layerName:layer.name??''};
          const hash=digest(payload);
          const prior=await queryPg('SELECT payload_sha256 FROM public.source_observations WHERE source_id=$1 AND external_record_id=$2',[sourceId,`${layer.id}:${externalId}`]);
          if(!prior) throw new Error('Database query did not return observation state.');
          await queryPg(`INSERT INTO public.source_observations(source_id,external_record_id,record_kind,jurisdiction_state,jurisdiction_county,payload,payload_sha256)
            VALUES($1,$2,$3,$4,$5,$6::jsonb,$7)
            ON CONFLICT(source_id,external_record_id) DO UPDATE SET payload=EXCLUDED.payload,payload_sha256=EXCLUDED.payload_sha256,last_seen_at=now(),is_current=true`,
            [sourceId,`${layer.id}:${externalId}`,source.source_kind,source.jurisdiction_state,source.jurisdiction_county,JSON.stringify(payload),hash]);
          if(prior.rowCount===0)inserted++;else if(prior.rows[0].payload_sha256===hash)unchanged++;else updated++;
          await persistProbateEvent(source,payload.attributes,`${layer.id}:${externalId}`);
          await persistAssessorMatch(source,payload.attributes,`${layer.id}:${externalId}`,ownerIndex);
        }
        await queryPg('UPDATE public.data_sources SET last_cursor=$2,last_checked_at=now() WHERE id=$1',[sourceId,JSON.stringify({layerIndex,offset:offset+batch.length})]);
        await wait(2000);
      }
      if(mode==='initial') await queryPg('UPDATE public.data_sources SET last_cursor=$2,last_checked_at=now() WHERE id=$1',[sourceId,JSON.stringify({layerIndex:layerIndex+1,offset:0})]);
    }
    await queryPg(`UPDATE public.source_ingestion_runs SET completed_at=now(),status='completed',pages_fetched=$2,records_received=$3,records_inserted=$4,records_updated=$5,records_unchanged=$6,records_rejected=$7 WHERE id=$1`,[runId,pages,received,inserted,updated,unchanged,rejected]);
    await queryPg('UPDATE public.source_observations SET is_current=false WHERE source_id=$1 AND last_seen_at < (SELECT started_at FROM public.source_ingestion_runs WHERE id=$2)',[sourceId,runId]);
    await queryPg('UPDATE public.data_sources SET last_cursor=NULL,last_success_at=now(),consecutive_failures=0,paused_reason=NULL,next_eligible_at=NULL WHERE id=$1',[sourceId]);
    return {pages,received,inserted,updated,unchanged,rejected};
  }catch(error){
    const message=error instanceof Error?error.message:String(error);
    await queryPg(`UPDATE public.source_ingestion_runs SET completed_at=now(),status='partial',pages_fetched=$2,records_received=$3,records_inserted=$4,records_updated=$5,records_unchanged=$6,records_rejected=$7,error_message=$8 WHERE id=$1`,[runId,pages,received,inserted,updated,unchanged,rejected,message]);
    await queryPg('UPDATE public.data_sources SET consecutive_failures=consecutive_failures+1,paused_reason=$2 WHERE id=$1',[sourceId,message]);
    throw error;
  }
}
,'','i'))=lower(regexp_replace($3,'[[:space:]]+county
export async function lookupProbateCandidateOnArcgisAssessor(sourceId:string,candidateId:string):Promise<CollectionResult>{
  if(!isPostgresConfigured()) throw new Error('DATABASE_URL is required.');
  const sourceResult=await queryPg('SELECT * FROM public.data_sources WHERE id=$1',[sourceId]);
  if(!sourceResult) throw new Error('Database query did not return a source row.');
  const source=sourceResult.rows[0];
  if(!source || source.provider!=='arcgis_hub' || source.source_kind!=='assessor_parcel') throw new Error('Targeted lookup requires a registered ArcGIS assessor source.');
  if(!['approved_open_license','approved_contract'].includes(String(source.authorization_status))) throw new Error('Targeted lookup source is not approved for automated access.');
  const metadata=source.source_metadata?.targeted_lookup;
  if(!metadata || metadata.enabled!==true || metadata.reviewed!==true || metadata.automation_permitted!==true || !String(metadata.permission_evidence||'').startsWith('https://')) throw new Error('Targeted lookup requires a reviewed field mapping, explicit automation permission, and official permission evidence.');
  const ownerField=String(metadata.owner_field||'');
  const countyField=metadata.county_field ? String(metadata.county_field) : '';
  const layerId=Number(metadata.layer_id);
  if(!Number.isInteger(layerId) || layerId<0 || !/^[A-Za-z_][A-Za-z0-9_]*$/.test(ownerField) || (countyField && !/^[A-Za-z_][A-Za-z0-9_]*$/.test(countyField))) throw new Error('Targeted lookup field mapping is invalid.');
  const candidateResult=await queryPg('SELECT * FROM public.probate_property_candidates WHERE candidate_id=$1 AND state_code=$2 AND lower(county_name)=lower($3)',[candidateId,source.jurisdiction_state,source.jurisdiction_county]);
  if(!candidateResult) throw new Error('Database query did not return candidate state.');
  const candidate=candidateResult.rows[0];
  if(!candidate || !candidate.decedent_name || !isActiveProbateStatus(String(candidate.case_status||''))) throw new Error('Targeted lookup requires an active probate candidate with a decedent name in the same county.');
  const queryHash=digest({sourceId,candidateId,ownerName:normalizeOwnerNameForMatch(String(candidate.decedent_name)),layerId});
  const audit=await queryPg(`INSERT INTO public.source_targeted_lookup_runs(source_id,candidate_id,query_sha256,status)
    VALUES($1,$2,$3,'running') RETURNING id`,[sourceId,candidateId,queryHash]);
  if(!audit) throw new Error('Could not create targeted lookup audit record.');
  const runId=audit.rows[0].id;
  let received=0,inserted=0,updated=0,unchanged=0,rejected=0;
  try{
    const interval=Math.min(60000,Math.max(5000,Number(metadata.internal_min_interval_ms)||10000));
    await wait(interval);
    const url=buildArcgisOwnerLookupUrl(String(source.api_url),layerId,ownerField,String(candidate.decedent_name),countyField,String(source.jurisdiction_county||''),Number(metadata.max_results)||25);
    const payload=await getJson(url);
    if(!Array.isArray(payload.features)) throw new Error('ArcGIS targeted lookup returned a response without a feature array.');
    const rows=payload.features.map((feature:any)=>feature?.attributes).filter((row:any)=>row && typeof row==='object');
    received=payload.features.length;
    const ownerIndex=await loadActiveProbateOwnerIndex(source);
    for(let i=0;i<rows.length;i++){
      const safeRow=sanitizePublicRecord(rows[i] as Record<string,unknown>);
      if(normalizeOwnerNameForMatch(extractParcelOwnerName(safeRow))!==normalizeOwnerNameForMatch(String(candidate.decedent_name))){rejected++;continue;}
      const objectId=fieldValue(safeRow,/^(?:objectid|fid|parcel_id|apn|folio)$/i);
      if(!objectId){rejected++;continue;}
      const externalId=`layer-${layerId}:${objectId}`;
      const hash=digest(safeRow);
      const prior=await queryPg('SELECT payload_sha256 FROM public.source_observations WHERE source_id=$1 AND external_record_id=$2',[sourceId,externalId]);
      if(!prior) throw new Error('Database query did not return observation state.');
      await queryPg(`INSERT INTO public.source_observations(source_id,external_record_id,record_kind,jurisdiction_state,jurisdiction_county,payload,payload_sha256)
        VALUES($1,$2,$3,$4,$5,$6::jsonb,$7)
        ON CONFLICT(source_id,external_record_id) DO UPDATE SET payload=EXCLUDED.payload,payload_sha256=EXCLUDED.payload_sha256,last_seen_at=now(),is_current=true`,
        [sourceId,externalId,source.source_kind,source.jurisdiction_state,source.jurisdiction_county,JSON.stringify(safeRow),hash]);
      if(prior.rowCount===0)inserted++;else if(prior.rows[0].payload_sha256===hash)unchanged++;else updated++;
      await persistAssessorMatch(source,safeRow,externalId,ownerIndex);
    }
    await queryPg(`UPDATE public.source_targeted_lookup_runs SET completed_at=now(),status='completed',records_received=$2,records_inserted=$3,records_updated=$4,records_unchanged=$5,records_rejected=$6 WHERE id=$1`,[runId,received,inserted,updated,unchanged,rejected]);
    return {pages:1,received,inserted,updated,unchanged,rejected};
  }catch(error){
    const message=error instanceof Error?error.message:String(error);
    await queryPg(`UPDATE public.source_targeted_lookup_runs SET completed_at=now(),status='failed',records_received=$2,records_inserted=$3,records_updated=$4,records_unchanged=$5,records_rejected=$6,error_message=$7 WHERE id=$1`,[runId,received,inserted,updated,unchanged,rejected,message]);
    throw error;
  }
}

export async function lookupProbateCandidateOnAssessor(sourceId:string,candidateId:string):Promise<CollectionResult>{
  const result=await queryPg('SELECT provider FROM public.data_sources WHERE id=$1',[sourceId]);
  const provider=result?.rows[0]?.provider;
  if(provider==='socrata') return lookupProbateCandidateOnSocrataAssessor(sourceId,candidateId);
  if(provider==='arcgis_hub') return lookupProbateCandidateOnArcgisAssessor(sourceId,candidateId);
  throw new Error('Targeted assessor lookup supports only reviewed Socrata and ArcGIS Feature Service sources.');
}

/**
 * Searches an assessor dataset for one active probate candidate at a time.
 * It deliberately does not enumerate the assessor dataset or infer access rights:
 * source authorization and a reviewed exact-field mapping are prerequisites.
 */
export async function lookupProbateCandidateOnSocrataAssessor(sourceId:string,candidateId:string):Promise<CollectionResult>{
  if(!isPostgresConfigured()) throw new Error('DATABASE_URL is required.');
  const sourceResult=await queryPg('SELECT * FROM public.data_sources WHERE id=$1',[sourceId]);
  if(!sourceResult) throw new Error('Database query did not return a source row.');
  const source=sourceResult.rows[0];
  if(!source || source.provider!=='socrata' || source.source_kind!=='assessor_parcel') throw new Error('Targeted lookup requires a registered Socrata assessor source.');
  if(!['approved_open_license','approved_contract'].includes(String(source.authorization_status))) throw new Error('Targeted lookup source is not approved for automated access.');
  const metadata=source.source_metadata?.targeted_lookup;
  if(!metadata || metadata.enabled!==true || metadata.reviewed!==true || metadata.automation_permitted!==true || !String(metadata.permission_evidence||'').startsWith('https://')) throw new Error('Targeted lookup requires a reviewed field mapping, explicit automation permission, and official permission evidence.');
  const ownerField=String(metadata.owner_field||'');
  const countyField=metadata.county_field ? String(metadata.county_field) : '';
  if(!/^[A-Za-z_][A-Za-z0-9_]*$/.test(ownerField) || (countyField && !/^[A-Za-z_][A-Za-z0-9_]*$/.test(countyField))) throw new Error('Targeted lookup field mapping is invalid.');
  const candidateResult=await queryPg('SELECT * FROM public.probate_property_candidates WHERE candidate_id=$1 AND state_code=$2 AND lower(county_name)=lower($3)',[candidateId,source.jurisdiction_state,source.jurisdiction_county]);
  if(!candidateResult) throw new Error('Database query did not return candidate state.');
  const candidate=candidateResult.rows[0];
  if(!candidate || !candidate.decedent_name || !isActiveProbateStatus(String(candidate.case_status||''))) throw new Error('Targeted lookup requires an active probate candidate with a decedent name in the same county.');
  const queryHash=digest({sourceId,candidateId,ownerName:normalizeOwnerNameForMatch(String(candidate.decedent_name))});
  const audit=await queryPg(`INSERT INTO public.source_targeted_lookup_runs(source_id,candidate_id,query_sha256,status)
    VALUES($1,$2,$3,'running') RETURNING id`,[sourceId,candidateId,queryHash]);
  if(!audit) throw new Error('Could not create targeted lookup audit record.');
  const runId=audit.rows[0].id;
  let received=0,inserted=0,updated=0,unchanged=0,rejected=0;
  try{
    const interval=Math.min(60000,Math.max(5000,Number(metadata.internal_min_interval_ms)||10000));
    await wait(interval);
    const url=buildSocrataOwnerLookupUrl(String(source.api_url),ownerField,String(candidate.decedent_name),countyField,String(source.jurisdiction_county||''),Number(metadata.max_results)||25);
    const rows=await getJson(url);
    if(!Array.isArray(rows)) throw new Error('Socrata targeted lookup returned a non-array response.');
    received=rows.length;
    const ownerIndex=await loadActiveProbateOwnerIndex(source);
    for(let i=0;i<rows.length;i++){
      const row=rows[i];
      if(!row || typeof row!=='object'){rejected++;continue;}
      const safeRow=sanitizePublicRecord(row as Record<string,unknown>);
      const returnedOwner=normalizeOwnerNameForMatch(extractParcelOwnerName(safeRow));
      if(returnedOwner!==normalizeOwnerNameForMatch(String(candidate.decedent_name))){rejected++;continue;}
      const externalId=socrataRecordId(safeRow,i);
      const hash=digest(safeRow);
      const prior=await queryPg('SELECT payload_sha256 FROM public.source_observations WHERE source_id=$1 AND external_record_id=$2',[sourceId,externalId]);
      if(!prior) throw new Error('Database query did not return observation state.');
      await queryPg(`INSERT INTO public.source_observations(source_id,external_record_id,record_kind,jurisdiction_state,jurisdiction_county,payload,payload_sha256)
        VALUES($1,$2,$3,$4,$5,$6::jsonb,$7)
        ON CONFLICT(source_id,external_record_id) DO UPDATE SET payload=EXCLUDED.payload,payload_sha256=EXCLUDED.payload_sha256,last_seen_at=now(),is_current=true`,
        [sourceId,externalId,source.source_kind,source.jurisdiction_state,source.jurisdiction_county,JSON.stringify(safeRow),hash]);
      if(prior.rowCount===0)inserted++;else if(prior.rows[0].payload_sha256===hash)unchanged++;else updated++;
      await persistAssessorMatch(source,safeRow,externalId,ownerIndex);
    }
    await queryPg(`UPDATE public.source_targeted_lookup_runs SET completed_at=now(),status='completed',records_received=$2,records_inserted=$3,records_updated=$4,records_unchanged=$5,records_rejected=$6 WHERE id=$1`,[runId,received,inserted,updated,unchanged,rejected]);
    return {pages:1,received,inserted,updated,unchanged,rejected};
  }catch(error){
    const message=error instanceof Error?error.message:String(error);
    await queryPg(`UPDATE public.source_targeted_lookup_runs SET completed_at=now(),status='failed',records_received=$2,records_inserted=$3,records_updated=$4,records_unchanged=$5,records_rejected=$6,error_message=$7 WHERE id=$1`,[runId,received,inserted,updated,unchanged,rejected,message]);
    throw error;
  }
}

export function buildSocrataPageUrl(apiUrl:string,offset:number,mode:'initial'|'incremental',lastSuccessAt?:string|null):string {
  const url=new URL(apiUrl);
  url.searchParams.set('$limit',String(PAGE_SIZE));
  url.searchParams.set('$offset',String(offset));
  // Socrata exposes :updated_at on datasets. A five-minute overlap protects
  // against timestamp precision and delayed indexing; writes are idempotent.
  if(mode==='incremental' && lastSuccessAt){
    const watermark=Date.parse(lastSuccessAt);
    if(Number.isFinite(watermark)){
      const since=new Date(Math.max(0,watermark-5*60_000)).toISOString();
      url.searchParams.set('$where',`:updated_at >= '${since}'`);
      url.searchParams.set('$order',':updated_at ASC');
    }
  }
  return url.toString();
}
function socrataRecordId(row:any,index:number): string {
  const id = row?.id ?? row?.sid ?? row?.parcel_id ?? row?.apn ?? row?.parcel_number ?? row?.case_number;
  return id == null ? `row-${index}-${digest(row).slice(0,16)}` : String(id);
}
export async function collectApprovedSocrataSource(sourceId:string, mode:'initial'|'incremental'='incremental'):Promise<CollectionResult>{
  if(!isPostgresConfigured()) throw new Error('DATABASE_URL is required.');
  const src = await queryPg('SELECT * FROM public.data_sources WHERE id=$1',[sourceId]);
  if(!src) throw new Error('Database query did not return a result.');
  const source = src.rows[0];
  if(!source) throw new Error(`Unknown source ${sourceId}`);
  if(source.provider!=='socrata') throw new Error('This collector only accepts Socrata sources.');
  if(mode==='incremental' && !source.last_success_at) throw new Error('Socrata incremental sync requires a completed initial ingestion first.');
  if(source.authorization_status!=='approved_open_license') throw new Error('Source is not approved by its explicit open-license evidence.');
  const ownerIndex=['assessor_parcel','tax_roll','recorder_deed'].includes(String(source.source_kind)) ? await loadActiveProbateOwnerIndex(source) : new Map<string,ActiveProbateOwner[]>();
  const run = await queryPg(`INSERT INTO public.source_ingestion_runs(source_id,run_mode) VALUES($1,$2) RETURNING id`,[sourceId,mode]);
  if(!run) throw new Error('Could not create source ingestion run.');
  const runId=run.rows[0].id;
  let offset=mode==='initial'?Math.max(0,Number(source.last_cursor||0)):0,pages=0,received=0,inserted=0,updated=0,unchanged=0,rejected=0;
  try {
    while(pages<2000){
      const pageUrl=buildSocrataPageUrl(String(source.api_url),offset,mode,source.last_success_at ? String(source.last_success_at) : null);
      const rows=await getJson(pageUrl);
      if(!Array.isArray(rows)) throw new Error('Socrata returned a non-array page.');
      pages++;received+=rows.length;
      for(let i=0;i<rows.length;i++){
        const row=rows[i];if(!row||typeof row!=='object'){rejected++;continue;}
        const safeRow=sanitizePublicRecord(row as Record<string,unknown>);
        const externalId=socrataRecordId(safeRow,offset+i);const hash=digest(safeRow);
        const prior=await queryPg('SELECT payload_sha256 FROM public.source_observations WHERE source_id=$1 AND external_record_id=$2',[sourceId,externalId]);
        if(!prior) throw new Error('Database query did not return observation state.');
        await queryPg(`INSERT INTO public.source_observations(source_id,external_record_id,record_kind,jurisdiction_state,jurisdiction_county,payload,payload_sha256)
          VALUES($1,$2,$3,$4,$5,$6::jsonb,$7)
          ON CONFLICT(source_id,external_record_id) DO UPDATE SET payload=EXCLUDED.payload,payload_sha256=EXCLUDED.payload_sha256,last_seen_at=now(),is_current=true`,
          [sourceId,externalId,source.source_kind,source.jurisdiction_state,source.jurisdiction_county,JSON.stringify(safeRow),hash]);
        if(prior.rowCount===0) inserted++; else if(prior.rows[0].payload_sha256===hash) unchanged++; else updated++;
        await persistProbateEvent(source,safeRow,externalId);
        await persistAssessorMatch(source,safeRow,externalId,ownerIndex);
      }
      if(rows.length<PAGE_SIZE) break;
      offset+=rows.length;
      await queryPg('UPDATE public.data_sources SET last_cursor=$2,last_checked_at=now() WHERE id=$1',[sourceId,String(offset)]);
      await wait(2000);
      if(pages>=2000) throw new Error("Socrata source exceeded the 1,000,000-row safety ceiling; checkpointed continuation is required.");
    }
    await queryPg(`UPDATE public.source_ingestion_runs SET completed_at=now(),status='completed',pages_fetched=$2,records_received=$3,records_inserted=$4,records_updated=$5,records_unchanged=$6,records_rejected=$7 WHERE id=$1`,[runId,pages,received,inserted,updated,unchanged,rejected]);
    // Incremental mode is a :updated_at delta, not a full snapshot. Never mark
    // untouched observations stale from a delta window; deletions require a
    // separately authorized full-snapshot reconciliation.
    await queryPg('UPDATE public.data_sources SET last_cursor=NULL,last_success_at=now(),last_modified_at=now(),consecutive_failures=0,paused_reason=NULL,next_eligible_at=NULL WHERE id=$1',[sourceId]);
    return {pages,received,inserted,updated,unchanged,rejected};
  } catch(error) {
    const message=error instanceof Error?error.message:String(error);
    const pause=message.match(/SOURCE_PAUSE:(401|403|429|503):([^:]*):/);
    const challenge=/access challenge|non-json response/i.test(message);
    const blocked=Boolean(pause&&(pause[1]==='401'||pause[1]==='403'))||challenge;
    const retryMs=pause?retryAfterMs(pause[2]||null):null;
    const nextEligible=blocked?'':new Date(Date.now()+Math.max(retryMs??(pause?60*60_000:15*60_000),15*60_000)).toISOString();
    await queryPg(`UPDATE public.source_ingestion_runs SET completed_at=now(),status='partial',pages_fetched=$2,records_received=$3,records_inserted=$4,records_updated=$5,records_unchanged=$6,records_rejected=$7,error_message=$8 WHERE id=$1`,[runId,pages,received,inserted,updated,unchanged,rejected,message]);
    await queryPg(`UPDATE public.data_sources SET consecutive_failures=consecutive_failures+1,paused_reason=$2,next_eligible_at=NULLIF($3,'')::timestamptz,authorization_status=CASE WHEN $4 THEN 'pending_review' ELSE authorization_status END WHERE id=$1`,[sourceId,message,nextEligible,blocked]);
    throw error;
  }
}

export function parseArcgisCheckpoint(value: unknown): { layerIndex: number; offset: number } {
  if (value == null || value === '') return { layerIndex: 0, offset: 0 };
  const raw = String(value);
  if (/^[0-9]+$/.test(raw)) return { layerIndex: 0, offset: Number(raw) };
  try {
    const parsed = JSON.parse(raw);
    if (Number.isInteger(parsed.layerIndex) && parsed.layerIndex >= 0 &&
        Number.isInteger(parsed.offset) && parsed.offset >= 0) {
      return { layerIndex: parsed.layerIndex, offset: parsed.offset };
    }
  } catch {
    // Report a single deterministic error below; never silently restart an unknown cursor.
  }
  throw new Error('ArcGIS initial-ingestion checkpoint is invalid; refusing to restart at an unknown position.');
}

/** Collects only publicly shared ArcGIS Feature Services carrying explicit open-license metadata. */
export async function collectApprovedArcgisSource(sourceId:string, mode:'initial'|'incremental'='incremental'):Promise<CollectionResult>{
  if(!isPostgresConfigured()) throw new Error('DATABASE_URL is required.');
  const src=await queryPg('SELECT * FROM public.data_sources WHERE id=$1',[sourceId]);
  if(!src) throw new Error('Database query did not return a source row.');
  const source=src.rows[0];
  if(!source) throw new Error(`Unknown source ${sourceId}`);
  if(source.provider!=='arcgis_hub') throw new Error('This collector only accepts ArcGIS sources.');
  if(source.authorization_status!=='approved_open_license') throw new Error('Source is not approved by explicit open-license evidence.');
  const ownerIndex=['assessor_parcel','tax_roll','recorder_deed'].includes(String(source.source_kind)) ? await loadActiveProbateOwnerIndex(source) : new Map<string,ActiveProbateOwner[]>();
  const serviceUrl=new URL(String(source.api_url));serviceUrl.searchParams.set('f','json');
  const service=await getJson(serviceUrl.toString());
  const layers=[...(Array.isArray(service.layers)?service.layers:[]),...(Array.isArray(service.tables)?service.tables:[])];
  if(layers.length===0) throw new Error('ArcGIS item is not a queryable Feature Service.');
  const checkpoint=mode==='initial' ? parseArcgisCheckpoint(source.last_cursor) : {layerIndex:0,offset:0};
  const resumeLayerIndex=checkpoint.layerIndex;
  const resumeOffset=checkpoint.offset;
  if(resumeLayerIndex>layers.length) throw new Error('ArcGIS checkpoint references a layer outside the current service schema.');
  const run=await queryPg('INSERT INTO public.source_ingestion_runs(source_id,run_mode) VALUES($1,$2) RETURNING id',[sourceId,mode]);
  if(!run) throw new Error('Could not create source ingestion run.');
  const runId=run.rows[0].id;
  let pages=0,received=0,inserted=0,updated=0,unchanged=0,rejected=0;
  try{
    for(let layerIndex=resumeLayerIndex;layerIndex<layers.length;layerIndex++){
      const layer=layers[layerIndex];
      const layerBase=String(source.api_url).replace(/\/$/,'')+'/'+Number(layer.id);
      const idsUrl=new URL(`${layerBase}/query`);
      idsUrl.searchParams.set('where','1=1');idsUrl.searchParams.set('returnIdsOnly','true');idsUrl.searchParams.set('f','json');
      const idResult=await getJson(idsUrl.toString());
      const objectIds=Array.isArray(idResult.objectIds)?idResult.objectIds:[];
      const firstOffset=mode==='initial' && layerIndex===resumeLayerIndex ? resumeOffset : 0;
      for(let offset=firstOffset;offset<objectIds.length;offset+=PAGE_SIZE){
        const batch=objectIds.slice(offset,offset+PAGE_SIZE);
        const pageUrl=new URL(`${layerBase}/query`);
        pageUrl.searchParams.set('objectIds',batch.join(','));pageUrl.searchParams.set('outFields','*');
        pageUrl.searchParams.set('returnGeometry','true');pageUrl.searchParams.set('f','json');
        const page=await getJson(pageUrl.toString());
        const features=Array.isArray(page.features)?page.features:[];
        pages++;received+=features.length;
        for(let i=0;i<features.length;i++){
          const feature=features[i];const attrs=feature?.attributes;
          if(!attrs||typeof attrs!=='object'){rejected++;continue;}
          const safeAttrs=sanitizePublicRecord(attrs as Record<string,unknown>);
          const externalId=String(safeAttrs.OBJECTID??safeAttrs.objectid??safeAttrs.FID??batch[i]??'');
          if(!externalId){rejected++;continue;}
          const payload={attributes:safeAttrs,geometry:feature.geometry??null,layerId:layer.id,layerName:layer.name??''};
          const hash=digest(payload);
          const prior=await queryPg('SELECT payload_sha256 FROM public.source_observations WHERE source_id=$1 AND external_record_id=$2',[sourceId,`${layer.id}:${externalId}`]);
          if(!prior) throw new Error('Database query did not return observation state.');
          await queryPg(`INSERT INTO public.source_observations(source_id,external_record_id,record_kind,jurisdiction_state,jurisdiction_county,payload,payload_sha256)
            VALUES($1,$2,$3,$4,$5,$6::jsonb,$7)
            ON CONFLICT(source_id,external_record_id) DO UPDATE SET payload=EXCLUDED.payload,payload_sha256=EXCLUDED.payload_sha256,last_seen_at=now(),is_current=true`,
            [sourceId,`${layer.id}:${externalId}`,source.source_kind,source.jurisdiction_state,source.jurisdiction_county,JSON.stringify(payload),hash]);
          if(prior.rowCount===0)inserted++;else if(prior.rows[0].payload_sha256===hash)unchanged++;else updated++;
          await persistProbateEvent(source,payload.attributes,`${layer.id}:${externalId}`);
          await persistAssessorMatch(source,payload.attributes,`${layer.id}:${externalId}`,ownerIndex);
        }
        await queryPg('UPDATE public.data_sources SET last_cursor=$2,last_checked_at=now() WHERE id=$1',[sourceId,JSON.stringify({layerIndex,offset:offset+batch.length})]);
        await wait(2000);
      }
      if(mode==='initial') await queryPg('UPDATE public.data_sources SET last_cursor=$2,last_checked_at=now() WHERE id=$1',[sourceId,JSON.stringify({layerIndex:layerIndex+1,offset:0})]);
    }
    await queryPg(`UPDATE public.source_ingestion_runs SET completed_at=now(),status='completed',pages_fetched=$2,records_received=$3,records_inserted=$4,records_updated=$5,records_unchanged=$6,records_rejected=$7 WHERE id=$1`,[runId,pages,received,inserted,updated,unchanged,rejected]);
    await queryPg('UPDATE public.source_observations SET is_current=false WHERE source_id=$1 AND last_seen_at < (SELECT started_at FROM public.source_ingestion_runs WHERE id=$2)',[sourceId,runId]);
    await queryPg('UPDATE public.data_sources SET last_cursor=NULL,last_success_at=now(),consecutive_failures=0,paused_reason=NULL,next_eligible_at=NULL WHERE id=$1',[sourceId]);
    return {pages,received,inserted,updated,unchanged,rejected};
  }catch(error){
    const message=error instanceof Error?error.message:String(error);
    await queryPg(`UPDATE public.source_ingestion_runs SET completed_at=now(),status='partial',pages_fetched=$2,records_received=$3,records_inserted=$4,records_updated=$5,records_unchanged=$6,records_rejected=$7,error_message=$8 WHERE id=$1`,[runId,pages,received,inserted,updated,unchanged,rejected,message]);
    await queryPg('UPDATE public.data_sources SET consecutive_failures=consecutive_failures+1,paused_reason=$2 WHERE id=$1',[sourceId,message]);
    throw error;
  }
}
,'','i'))`,
    [candidateId,source.jurisdiction_state,source.jurisdiction_county]);
  if(!candidateResult) throw new Error('Database query did not return candidate state.');
  const candidate=candidateResult.rows[0];
  if(!candidate || !candidate.decedent_name || !isActiveProbateStatus(String(candidate.case_status||''))) throw new Error('Regrid lookup requires an active probate candidate with a decedent name in the same county.');
  const ownerQuery=formatRegridOwnerQuery(String(candidate.decedent_name));
  const queryHash=digest({sourceId,candidateId,ownerName:normalizeOwnerNameForMatch(String(candidate.decedent_name)),countyPath});
  const audit=await queryPg(`INSERT INTO public.source_targeted_lookup_runs(source_id,candidate_id,query_sha256,status)
    VALUES($1,$2,$3,'running') RETURNING id`,[sourceId,candidateId,queryHash]);
  if(!audit) throw new Error('Could not create targeted lookup audit record.');
  const runId=audit.rows[0].id;
  let received=0,inserted=0,updated=0,unchanged=0,rejected=0;
  try{
    const interval=Math.min(60000,Math.max(5000,Number(metadata.internal_min_interval_ms)||10000));
    await wait(interval);
    const url=buildRegridOwnerLookupUrl(String(source.api_url||'https://app.regrid.com/api/v2/parcels/owner'),ownerQuery,countyPath,Number(metadata.max_results)||25);
    const payload=await getRegridJson(url,token);
    if(!Array.isArray(payload.features)) throw new Error('Regrid owner lookup returned a response without a feature array.');
    received=payload.features.length;
    const ownerIndex=await loadActiveProbateOwnerIndex(source);
    for(let i=0;i<payload.features.length;i++){
      const feature=payload.features[i];
      const properties=feature?.properties;
      if(!properties || typeof properties!=='object'){rejected++;continue;}
      const safeRow=sanitizePublicRecord(properties as Record<string,unknown>);
      const returnedOwner=normalizeOwnerNameForMatch(extractParcelOwnerName(safeRow));
      if(returnedOwner!==normalizeOwnerNameForMatch(String(candidate.decedent_name))){rejected++;continue;}
      const externalId=String(fieldValue(safeRow,/^(?:ll_uuid|regrid_id|parcel_id|apn|parcelnumb|parcel_number)$/i)||feature.id||'');
      if(!externalId){rejected++;continue;}
      const hash=digest(safeRow);
      const prior=await queryPg('SELECT payload_sha256 FROM public.source_observations WHERE source_id=$1 AND external_record_id=$2',[sourceId,externalId]);
      if(!prior) throw new Error('Database query did not return observation state.');
      await queryPg(`INSERT INTO public.source_observations(source_id,external_record_id,record_kind,jurisdiction_state,jurisdiction_county,payload,payload_sha256)
        VALUES($1,$2,$3,$4,$5,$6::jsonb,$7)
        ON CONFLICT(source_id,external_record_id) DO UPDATE SET payload=EXCLUDED.payload,payload_sha256=EXCLUDED.payload_sha256,last_seen_at=now(),is_current=true`,
        [sourceId,externalId,source.source_kind,source.jurisdiction_state,source.jurisdiction_county,JSON.stringify(safeRow),hash]);
      if(prior.rowCount===0)inserted++;else if(prior.rows[0].payload_sha256===hash)unchanged++;else updated++;
      await persistAssessorMatch(source,safeRow,externalId,ownerIndex);
    }
    await queryPg(`UPDATE public.source_targeted_lookup_runs SET completed_at=now(),status='completed',records_received=$2,records_inserted=$3,records_updated=$4,records_unchanged=$5,records_rejected=$6 WHERE id=$1`,[runId,received,inserted,updated,unchanged,rejected]);
    return {pages:1,received,inserted,updated,unchanged,rejected};
  }catch(error){
    const message=error instanceof Error?error.message:String(error);
    await queryPg(`UPDATE public.source_targeted_lookup_runs SET completed_at=now(),status='failed',records_received=$2,records_inserted=$3,records_updated=$4,records_unchanged=$5,records_rejected=$6,error_message=$7 WHERE id=$1`,[runId,received,inserted,updated,unchanged,rejected,message]);
    throw error;
  }
}

/** Exact, audited one-candidate ArcGIS Feature Service lookup. */
export async function lookupProbateCandidateOnArcgisAssessor(sourceId:string,candidateId:string):Promise<CollectionResult>{
  if(!isPostgresConfigured()) throw new Error('DATABASE_URL is required.');
  const sourceResult=await queryPg('SELECT * FROM public.data_sources WHERE id=$1',[sourceId]);
  if(!sourceResult) throw new Error('Database query did not return a source row.');
  const source=sourceResult.rows[0];
  if(!source || source.provider!=='arcgis_hub' || source.source_kind!=='assessor_parcel') throw new Error('Targeted lookup requires a registered ArcGIS assessor source.');
  if(!['approved_open_license','approved_contract'].includes(String(source.authorization_status))) throw new Error('Targeted lookup source is not approved for automated access.');
  const metadata=source.source_metadata?.targeted_lookup;
  if(!metadata || metadata.enabled!==true || metadata.reviewed!==true || metadata.automation_permitted!==true || !String(metadata.permission_evidence||'').startsWith('https://')) throw new Error('Targeted lookup requires a reviewed field mapping, explicit automation permission, and official permission evidence.');
  const ownerField=String(metadata.owner_field||'');
  const countyField=metadata.county_field ? String(metadata.county_field) : '';
  const layerId=Number(metadata.layer_id);
  if(!Number.isInteger(layerId) || layerId<0 || !/^[A-Za-z_][A-Za-z0-9_]*$/.test(ownerField) || (countyField && !/^[A-Za-z_][A-Za-z0-9_]*$/.test(countyField))) throw new Error('Targeted lookup field mapping is invalid.');
  const candidateResult=await queryPg('SELECT * FROM public.probate_property_candidates WHERE candidate_id=$1 AND state_code=$2 AND lower(county_name)=lower($3)',[candidateId,source.jurisdiction_state,source.jurisdiction_county]);
  if(!candidateResult) throw new Error('Database query did not return candidate state.');
  const candidate=candidateResult.rows[0];
  if(!candidate || !candidate.decedent_name || !isActiveProbateStatus(String(candidate.case_status||''))) throw new Error('Targeted lookup requires an active probate candidate with a decedent name in the same county.');
  const queryHash=digest({sourceId,candidateId,ownerName:normalizeOwnerNameForMatch(String(candidate.decedent_name)),layerId});
  const audit=await queryPg(`INSERT INTO public.source_targeted_lookup_runs(source_id,candidate_id,query_sha256,status)
    VALUES($1,$2,$3,'running') RETURNING id`,[sourceId,candidateId,queryHash]);
  if(!audit) throw new Error('Could not create targeted lookup audit record.');
  const runId=audit.rows[0].id;
  let received=0,inserted=0,updated=0,unchanged=0,rejected=0;
  try{
    const interval=Math.min(60000,Math.max(5000,Number(metadata.internal_min_interval_ms)||10000));
    await wait(interval);
    const url=buildArcgisOwnerLookupUrl(String(source.api_url),layerId,ownerField,String(candidate.decedent_name),countyField,String(source.jurisdiction_county||''),Number(metadata.max_results)||25);
    const payload=await getJson(url);
    if(!Array.isArray(payload.features)) throw new Error('ArcGIS targeted lookup returned a response without a feature array.');
    const rows=payload.features.map((feature:any)=>feature?.attributes).filter((row:any)=>row && typeof row==='object');
    received=payload.features.length;
    const ownerIndex=await loadActiveProbateOwnerIndex(source);
    for(let i=0;i<rows.length;i++){
      const safeRow=sanitizePublicRecord(rows[i] as Record<string,unknown>);
      if(normalizeOwnerNameForMatch(extractParcelOwnerName(safeRow))!==normalizeOwnerNameForMatch(String(candidate.decedent_name))){rejected++;continue;}
      const objectId=fieldValue(safeRow,/^(?:objectid|fid|parcel_id|apn|folio)$/i);
      if(!objectId){rejected++;continue;}
      const externalId=`layer-${layerId}:${objectId}`;
      const hash=digest(safeRow);
      const prior=await queryPg('SELECT payload_sha256 FROM public.source_observations WHERE source_id=$1 AND external_record_id=$2',[sourceId,externalId]);
      if(!prior) throw new Error('Database query did not return observation state.');
      await queryPg(`INSERT INTO public.source_observations(source_id,external_record_id,record_kind,jurisdiction_state,jurisdiction_county,payload,payload_sha256)
        VALUES($1,$2,$3,$4,$5,$6::jsonb,$7)
        ON CONFLICT(source_id,external_record_id) DO UPDATE SET payload=EXCLUDED.payload,payload_sha256=EXCLUDED.payload_sha256,last_seen_at=now(),is_current=true`,
        [sourceId,externalId,source.source_kind,source.jurisdiction_state,source.jurisdiction_county,JSON.stringify(safeRow),hash]);
      if(prior.rowCount===0)inserted++;else if(prior.rows[0].payload_sha256===hash)unchanged++;else updated++;
      await persistAssessorMatch(source,safeRow,externalId,ownerIndex);
    }
    await queryPg(`UPDATE public.source_targeted_lookup_runs SET completed_at=now(),status='completed',records_received=$2,records_inserted=$3,records_updated=$4,records_unchanged=$5,records_rejected=$6 WHERE id=$1`,[runId,received,inserted,updated,unchanged,rejected]);
    return {pages:1,received,inserted,updated,unchanged,rejected};
  }catch(error){
    const message=error instanceof Error?error.message:String(error);
    await queryPg(`UPDATE public.source_targeted_lookup_runs SET completed_at=now(),status='failed',records_received=$2,records_inserted=$3,records_updated=$4,records_unchanged=$5,records_rejected=$6,error_message=$7 WHERE id=$1`,[runId,received,inserted,updated,unchanged,rejected,message]);
    throw error;
  }
}

export async function lookupProbateCandidateOnAssessor(sourceId:string,candidateId:string):Promise<CollectionResult>{
  const result=await queryPg('SELECT provider FROM public.data_sources WHERE id=$1',[sourceId]);
  const provider=result?.rows[0]?.provider;
  if(provider==='socrata') return lookupProbateCandidateOnSocrataAssessor(sourceId,candidateId);
  if(provider==='arcgis_hub') return lookupProbateCandidateOnArcgisAssessor(sourceId,candidateId);
  throw new Error('Targeted assessor lookup supports only reviewed Socrata and ArcGIS Feature Service sources.');
}

/**
 * Searches an assessor dataset for one active probate candidate at a time.
 * It deliberately does not enumerate the assessor dataset or infer access rights:
 * source authorization and a reviewed exact-field mapping are prerequisites.
 */
export async function lookupProbateCandidateOnSocrataAssessor(sourceId:string,candidateId:string):Promise<CollectionResult>{
  if(!isPostgresConfigured()) throw new Error('DATABASE_URL is required.');
  const sourceResult=await queryPg('SELECT * FROM public.data_sources WHERE id=$1',[sourceId]);
  if(!sourceResult) throw new Error('Database query did not return a source row.');
  const source=sourceResult.rows[0];
  if(!source || source.provider!=='socrata' || source.source_kind!=='assessor_parcel') throw new Error('Targeted lookup requires a registered Socrata assessor source.');
  if(!['approved_open_license','approved_contract'].includes(String(source.authorization_status))) throw new Error('Targeted lookup source is not approved for automated access.');
  const metadata=source.source_metadata?.targeted_lookup;
  if(!metadata || metadata.enabled!==true || metadata.reviewed!==true || metadata.automation_permitted!==true || !String(metadata.permission_evidence||'').startsWith('https://')) throw new Error('Targeted lookup requires a reviewed field mapping, explicit automation permission, and official permission evidence.');
  const ownerField=String(metadata.owner_field||'');
  const countyField=metadata.county_field ? String(metadata.county_field) : '';
  if(!/^[A-Za-z_][A-Za-z0-9_]*$/.test(ownerField) || (countyField && !/^[A-Za-z_][A-Za-z0-9_]*$/.test(countyField))) throw new Error('Targeted lookup field mapping is invalid.');
  const candidateResult=await queryPg('SELECT * FROM public.probate_property_candidates WHERE candidate_id=$1 AND state_code=$2 AND lower(county_name)=lower($3)',[candidateId,source.jurisdiction_state,source.jurisdiction_county]);
  if(!candidateResult) throw new Error('Database query did not return candidate state.');
  const candidate=candidateResult.rows[0];
  if(!candidate || !candidate.decedent_name || !isActiveProbateStatus(String(candidate.case_status||''))) throw new Error('Targeted lookup requires an active probate candidate with a decedent name in the same county.');
  const queryHash=digest({sourceId,candidateId,ownerName:normalizeOwnerNameForMatch(String(candidate.decedent_name))});
  const audit=await queryPg(`INSERT INTO public.source_targeted_lookup_runs(source_id,candidate_id,query_sha256,status)
    VALUES($1,$2,$3,'running') RETURNING id`,[sourceId,candidateId,queryHash]);
  if(!audit) throw new Error('Could not create targeted lookup audit record.');
  const runId=audit.rows[0].id;
  let received=0,inserted=0,updated=0,unchanged=0,rejected=0;
  try{
    const interval=Math.min(60000,Math.max(5000,Number(metadata.internal_min_interval_ms)||10000));
    await wait(interval);
    const url=buildSocrataOwnerLookupUrl(String(source.api_url),ownerField,String(candidate.decedent_name),countyField,String(source.jurisdiction_county||''),Number(metadata.max_results)||25);
    const rows=await getJson(url);
    if(!Array.isArray(rows)) throw new Error('Socrata targeted lookup returned a non-array response.');
    received=rows.length;
    const ownerIndex=await loadActiveProbateOwnerIndex(source);
    for(let i=0;i<rows.length;i++){
      const row=rows[i];
      if(!row || typeof row!=='object'){rejected++;continue;}
      const safeRow=sanitizePublicRecord(row as Record<string,unknown>);
      const returnedOwner=normalizeOwnerNameForMatch(extractParcelOwnerName(safeRow));
      if(returnedOwner!==normalizeOwnerNameForMatch(String(candidate.decedent_name))){rejected++;continue;}
      const externalId=socrataRecordId(safeRow,i);
      const hash=digest(safeRow);
      const prior=await queryPg('SELECT payload_sha256 FROM public.source_observations WHERE source_id=$1 AND external_record_id=$2',[sourceId,externalId]);
      if(!prior) throw new Error('Database query did not return observation state.');
      await queryPg(`INSERT INTO public.source_observations(source_id,external_record_id,record_kind,jurisdiction_state,jurisdiction_county,payload,payload_sha256)
        VALUES($1,$2,$3,$4,$5,$6::jsonb,$7)
        ON CONFLICT(source_id,external_record_id) DO UPDATE SET payload=EXCLUDED.payload,payload_sha256=EXCLUDED.payload_sha256,last_seen_at=now(),is_current=true`,
        [sourceId,externalId,source.source_kind,source.jurisdiction_state,source.jurisdiction_county,JSON.stringify(safeRow),hash]);
      if(prior.rowCount===0)inserted++;else if(prior.rows[0].payload_sha256===hash)unchanged++;else updated++;
      await persistAssessorMatch(source,safeRow,externalId,ownerIndex);
    }
    await queryPg(`UPDATE public.source_targeted_lookup_runs SET completed_at=now(),status='completed',records_received=$2,records_inserted=$3,records_updated=$4,records_unchanged=$5,records_rejected=$6 WHERE id=$1`,[runId,received,inserted,updated,unchanged,rejected]);
    return {pages:1,received,inserted,updated,unchanged,rejected};
  }catch(error){
    const message=error instanceof Error?error.message:String(error);
    await queryPg(`UPDATE public.source_targeted_lookup_runs SET completed_at=now(),status='failed',records_received=$2,records_inserted=$3,records_updated=$4,records_unchanged=$5,records_rejected=$6,error_message=$7 WHERE id=$1`,[runId,received,inserted,updated,unchanged,rejected,message]);
    throw error;
  }
}

export function buildSocrataPageUrl(apiUrl:string,offset:number,mode:'initial'|'incremental',lastSuccessAt?:string|null):string {
  const url=new URL(apiUrl);
  url.searchParams.set('$limit',String(PAGE_SIZE));
  url.searchParams.set('$offset',String(offset));
  // Socrata exposes :updated_at on datasets. A five-minute overlap protects
  // against timestamp precision and delayed indexing; writes are idempotent.
  if(mode==='incremental' && lastSuccessAt){
    const watermark=Date.parse(lastSuccessAt);
    if(Number.isFinite(watermark)){
      const since=new Date(Math.max(0,watermark-5*60_000)).toISOString();
      url.searchParams.set('$where',`:updated_at >= '${since}'`);
      url.searchParams.set('$order',':updated_at ASC');
    }
  }
  return url.toString();
}
function socrataRecordId(row:any,index:number): string {
  const id = row?.id ?? row?.sid ?? row?.parcel_id ?? row?.apn ?? row?.parcel_number ?? row?.case_number;
  return id == null ? `row-${index}-${digest(row).slice(0,16)}` : String(id);
}
export async function collectApprovedSocrataSource(sourceId:string, mode:'initial'|'incremental'='incremental'):Promise<CollectionResult>{
  if(!isPostgresConfigured()) throw new Error('DATABASE_URL is required.');
  const src = await queryPg('SELECT * FROM public.data_sources WHERE id=$1',[sourceId]);
  if(!src) throw new Error('Database query did not return a result.');
  const source = src.rows[0];
  if(!source) throw new Error(`Unknown source ${sourceId}`);
  if(source.provider!=='socrata') throw new Error('This collector only accepts Socrata sources.');
  if(mode==='incremental' && !source.last_success_at) throw new Error('Socrata incremental sync requires a completed initial ingestion first.');
  if(source.authorization_status!=='approved_open_license') throw new Error('Source is not approved by its explicit open-license evidence.');
  const ownerIndex=['assessor_parcel','tax_roll','recorder_deed'].includes(String(source.source_kind)) ? await loadActiveProbateOwnerIndex(source) : new Map<string,ActiveProbateOwner[]>();
  const run = await queryPg(`INSERT INTO public.source_ingestion_runs(source_id,run_mode) VALUES($1,$2) RETURNING id`,[sourceId,mode]);
  if(!run) throw new Error('Could not create source ingestion run.');
  const runId=run.rows[0].id;
  let offset=mode==='initial'?Math.max(0,Number(source.last_cursor||0)):0,pages=0,received=0,inserted=0,updated=0,unchanged=0,rejected=0;
  try {
    while(pages<2000){
      const pageUrl=buildSocrataPageUrl(String(source.api_url),offset,mode,source.last_success_at ? String(source.last_success_at) : null);
      const rows=await getJson(pageUrl);
      if(!Array.isArray(rows)) throw new Error('Socrata returned a non-array page.');
      pages++;received+=rows.length;
      for(let i=0;i<rows.length;i++){
        const row=rows[i];if(!row||typeof row!=='object'){rejected++;continue;}
        const safeRow=sanitizePublicRecord(row as Record<string,unknown>);
        const externalId=socrataRecordId(safeRow,offset+i);const hash=digest(safeRow);
        const prior=await queryPg('SELECT payload_sha256 FROM public.source_observations WHERE source_id=$1 AND external_record_id=$2',[sourceId,externalId]);
        if(!prior) throw new Error('Database query did not return observation state.');
        await queryPg(`INSERT INTO public.source_observations(source_id,external_record_id,record_kind,jurisdiction_state,jurisdiction_county,payload,payload_sha256)
          VALUES($1,$2,$3,$4,$5,$6::jsonb,$7)
          ON CONFLICT(source_id,external_record_id) DO UPDATE SET payload=EXCLUDED.payload,payload_sha256=EXCLUDED.payload_sha256,last_seen_at=now(),is_current=true`,
          [sourceId,externalId,source.source_kind,source.jurisdiction_state,source.jurisdiction_county,JSON.stringify(safeRow),hash]);
        if(prior.rowCount===0) inserted++; else if(prior.rows[0].payload_sha256===hash) unchanged++; else updated++;
        await persistProbateEvent(source,safeRow,externalId);
        await persistAssessorMatch(source,safeRow,externalId,ownerIndex);
      }
      if(rows.length<PAGE_SIZE) break;
      offset+=rows.length;
      await queryPg('UPDATE public.data_sources SET last_cursor=$2,last_checked_at=now() WHERE id=$1',[sourceId,String(offset)]);
      await wait(2000);
      if(pages>=2000) throw new Error("Socrata source exceeded the 1,000,000-row safety ceiling; checkpointed continuation is required.");
    }
    await queryPg(`UPDATE public.source_ingestion_runs SET completed_at=now(),status='completed',pages_fetched=$2,records_received=$3,records_inserted=$4,records_updated=$5,records_unchanged=$6,records_rejected=$7 WHERE id=$1`,[runId,pages,received,inserted,updated,unchanged,rejected]);
    // Incremental mode is a :updated_at delta, not a full snapshot. Never mark
    // untouched observations stale from a delta window; deletions require a
    // separately authorized full-snapshot reconciliation.
    await queryPg('UPDATE public.data_sources SET last_cursor=NULL,last_success_at=now(),last_modified_at=now(),consecutive_failures=0,paused_reason=NULL,next_eligible_at=NULL WHERE id=$1',[sourceId]);
    return {pages,received,inserted,updated,unchanged,rejected};
  } catch(error) {
    const message=error instanceof Error?error.message:String(error);
    const pause=message.match(/SOURCE_PAUSE:(401|403|429|503):([^:]*):/);
    const challenge=/access challenge|non-json response/i.test(message);
    const blocked=Boolean(pause&&(pause[1]==='401'||pause[1]==='403'))||challenge;
    const retryMs=pause?retryAfterMs(pause[2]||null):null;
    const nextEligible=blocked?'':new Date(Date.now()+Math.max(retryMs??(pause?60*60_000:15*60_000),15*60_000)).toISOString();
    await queryPg(`UPDATE public.source_ingestion_runs SET completed_at=now(),status='partial',pages_fetched=$2,records_received=$3,records_inserted=$4,records_updated=$5,records_unchanged=$6,records_rejected=$7,error_message=$8 WHERE id=$1`,[runId,pages,received,inserted,updated,unchanged,rejected,message]);
    await queryPg(`UPDATE public.data_sources SET consecutive_failures=consecutive_failures+1,paused_reason=$2,next_eligible_at=NULLIF($3,'')::timestamptz,authorization_status=CASE WHEN $4 THEN 'pending_review' ELSE authorization_status END WHERE id=$1`,[sourceId,message,nextEligible,blocked]);
    throw error;
  }
}

export function parseArcgisCheckpoint(value: unknown): { layerIndex: number; offset: number } {
  if (value == null || value === '') return { layerIndex: 0, offset: 0 };
  const raw = String(value);
  if (/^[0-9]+$/.test(raw)) return { layerIndex: 0, offset: Number(raw) };
  try {
    const parsed = JSON.parse(raw);
    if (Number.isInteger(parsed.layerIndex) && parsed.layerIndex >= 0 &&
        Number.isInteger(parsed.offset) && parsed.offset >= 0) {
      return { layerIndex: parsed.layerIndex, offset: parsed.offset };
    }
  } catch {
    // Report a single deterministic error below; never silently restart an unknown cursor.
  }
  throw new Error('ArcGIS initial-ingestion checkpoint is invalid; refusing to restart at an unknown position.');
}

/** Collects only publicly shared ArcGIS Feature Services carrying explicit open-license metadata. */
export async function collectApprovedArcgisSource(sourceId:string, mode:'initial'|'incremental'='incremental'):Promise<CollectionResult>{
  if(!isPostgresConfigured()) throw new Error('DATABASE_URL is required.');
  const src=await queryPg('SELECT * FROM public.data_sources WHERE id=$1',[sourceId]);
  if(!src) throw new Error('Database query did not return a source row.');
  const source=src.rows[0];
  if(!source) throw new Error(`Unknown source ${sourceId}`);
  if(source.provider!=='arcgis_hub') throw new Error('This collector only accepts ArcGIS sources.');
  if(source.authorization_status!=='approved_open_license') throw new Error('Source is not approved by explicit open-license evidence.');
  const ownerIndex=['assessor_parcel','tax_roll','recorder_deed'].includes(String(source.source_kind)) ? await loadActiveProbateOwnerIndex(source) : new Map<string,ActiveProbateOwner[]>();
  const serviceUrl=new URL(String(source.api_url));serviceUrl.searchParams.set('f','json');
  const service=await getJson(serviceUrl.toString());
  const layers=[...(Array.isArray(service.layers)?service.layers:[]),...(Array.isArray(service.tables)?service.tables:[])];
  if(layers.length===0) throw new Error('ArcGIS item is not a queryable Feature Service.');
  const checkpoint=mode==='initial' ? parseArcgisCheckpoint(source.last_cursor) : {layerIndex:0,offset:0};
  const resumeLayerIndex=checkpoint.layerIndex;
  const resumeOffset=checkpoint.offset;
  if(resumeLayerIndex>layers.length) throw new Error('ArcGIS checkpoint references a layer outside the current service schema.');
  const run=await queryPg('INSERT INTO public.source_ingestion_runs(source_id,run_mode) VALUES($1,$2) RETURNING id',[sourceId,mode]);
  if(!run) throw new Error('Could not create source ingestion run.');
  const runId=run.rows[0].id;
  let pages=0,received=0,inserted=0,updated=0,unchanged=0,rejected=0;
  try{
    for(let layerIndex=resumeLayerIndex;layerIndex<layers.length;layerIndex++){
      const layer=layers[layerIndex];
      const layerBase=String(source.api_url).replace(/\/$/,'')+'/'+Number(layer.id);
      const idsUrl=new URL(`${layerBase}/query`);
      idsUrl.searchParams.set('where','1=1');idsUrl.searchParams.set('returnIdsOnly','true');idsUrl.searchParams.set('f','json');
      const idResult=await getJson(idsUrl.toString());
      const objectIds=Array.isArray(idResult.objectIds)?idResult.objectIds:[];
      const firstOffset=mode==='initial' && layerIndex===resumeLayerIndex ? resumeOffset : 0;
      for(let offset=firstOffset;offset<objectIds.length;offset+=PAGE_SIZE){
        const batch=objectIds.slice(offset,offset+PAGE_SIZE);
        const pageUrl=new URL(`${layerBase}/query`);
        pageUrl.searchParams.set('objectIds',batch.join(','));pageUrl.searchParams.set('outFields','*');
        pageUrl.searchParams.set('returnGeometry','true');pageUrl.searchParams.set('f','json');
        const page=await getJson(pageUrl.toString());
        const features=Array.isArray(page.features)?page.features:[];
        pages++;received+=features.length;
        for(let i=0;i<features.length;i++){
          const feature=features[i];const attrs=feature?.attributes;
          if(!attrs||typeof attrs!=='object'){rejected++;continue;}
          const safeAttrs=sanitizePublicRecord(attrs as Record<string,unknown>);
          const externalId=String(safeAttrs.OBJECTID??safeAttrs.objectid??safeAttrs.FID??batch[i]??'');
          if(!externalId){rejected++;continue;}
          const payload={attributes:safeAttrs,geometry:feature.geometry??null,layerId:layer.id,layerName:layer.name??''};
          const hash=digest(payload);
          const prior=await queryPg('SELECT payload_sha256 FROM public.source_observations WHERE source_id=$1 AND external_record_id=$2',[sourceId,`${layer.id}:${externalId}`]);
          if(!prior) throw new Error('Database query did not return observation state.');
          await queryPg(`INSERT INTO public.source_observations(source_id,external_record_id,record_kind,jurisdiction_state,jurisdiction_county,payload,payload_sha256)
            VALUES($1,$2,$3,$4,$5,$6::jsonb,$7)
            ON CONFLICT(source_id,external_record_id) DO UPDATE SET payload=EXCLUDED.payload,payload_sha256=EXCLUDED.payload_sha256,last_seen_at=now(),is_current=true`,
            [sourceId,`${layer.id}:${externalId}`,source.source_kind,source.jurisdiction_state,source.jurisdiction_county,JSON.stringify(payload),hash]);
          if(prior.rowCount===0)inserted++;else if(prior.rows[0].payload_sha256===hash)unchanged++;else updated++;
          await persistProbateEvent(source,payload.attributes,`${layer.id}:${externalId}`);
          await persistAssessorMatch(source,payload.attributes,`${layer.id}:${externalId}`,ownerIndex);
        }
        await queryPg('UPDATE public.data_sources SET last_cursor=$2,last_checked_at=now() WHERE id=$1',[sourceId,JSON.stringify({layerIndex,offset:offset+batch.length})]);
        await wait(2000);
      }
      if(mode==='initial') await queryPg('UPDATE public.data_sources SET last_cursor=$2,last_checked_at=now() WHERE id=$1',[sourceId,JSON.stringify({layerIndex:layerIndex+1,offset:0})]);
    }
    await queryPg(`UPDATE public.source_ingestion_runs SET completed_at=now(),status='completed',pages_fetched=$2,records_received=$3,records_inserted=$4,records_updated=$5,records_unchanged=$6,records_rejected=$7 WHERE id=$1`,[runId,pages,received,inserted,updated,unchanged,rejected]);
    await queryPg('UPDATE public.source_observations SET is_current=false WHERE source_id=$1 AND last_seen_at < (SELECT started_at FROM public.source_ingestion_runs WHERE id=$2)',[sourceId,runId]);
    await queryPg('UPDATE public.data_sources SET last_cursor=NULL,last_success_at=now(),consecutive_failures=0,paused_reason=NULL,next_eligible_at=NULL WHERE id=$1',[sourceId]);
    return {pages,received,inserted,updated,unchanged,rejected};
  }catch(error){
    const message=error instanceof Error?error.message:String(error);
    await queryPg(`UPDATE public.source_ingestion_runs SET completed_at=now(),status='partial',pages_fetched=$2,records_received=$3,records_inserted=$4,records_updated=$5,records_unchanged=$6,records_rejected=$7,error_message=$8 WHERE id=$1`,[runId,pages,received,inserted,updated,unchanged,rejected,message]);
    await queryPg('UPDATE public.data_sources SET consecutive_failures=consecutive_failures+1,paused_reason=$2 WHERE id=$1',[sourceId,message]);
    throw error;
  }
}
