import 'dotenv/config';
import { collectApprovedSocrataSource, collectApprovedArcgisSource } from './nationwideSourceDiscovery.ts';
import { queryPg, isPostgresConfigured } from './postgresPool.ts';
import { applyNationwideSourceSchema } from './applyNationwideSourceSchema.ts';
import { runBrowardProbateCollector } from './browardProbateCollector.ts';

async function main(){
  if(!isPostgresConfigured()) throw new Error('DATABASE_URL is required.');
  await applyNationwideSourceSchema();
  const args=process.argv.slice(2);
  if(args.includes('--seed-sources')){
    const registry=await queryPg(`SELECT id,jurisdiction_state,jurisdiction_county,source_kind,authorization_status,access_terms_status,adapter_key FROM public.data_sources WHERE research_checked_at IS NOT NULL ORDER BY jurisdiction_state,id`);
    if(!registry) throw new Error('Could not read the fixed source registry.');
    console.log(JSON.stringify({event:'fixed_source_registry_ready',sources:registry.rows.length,registry:registry.rows}));
    return;
  }
  if(args.includes('--discover')) throw new Error('Runtime internet-wide catalog discovery is disabled. Add researched official endpoints to the fixed source registry instead.');
  const mode=args.includes('--initial')?'initial':'incremental';
  const max=Math.max(1,Math.min(1000,Number(args.find(a=>a.startsWith('--max='))?.split('=')[1]||100)));
  const tz=(args.find(a=>a.startsWith('--tz='))?.split('=')[1]||'ALL').toUpperCase();
  await queryPg(`UPDATE public.data_sources SET adapter_key=CASE provider WHEN 'socrata' THEN 'socrata_soda' WHEN 'arcgis_hub' THEN 'arcgis_feature_service' ELSE adapter_key END WHERE adapter_key IS NULL AND authorization_status='approved_open_license' AND provider IN ('socrata','arcgis_hub') AND license_url IS NOT NULL AND NULLIF(trim(license_name),'') IS NOT NULL`);
  const sources=await queryPg(`SELECT id,provider,adapter_key FROM public.data_sources
    WHERE provider IN ('socrata','arcgis_hub','court_portal')
      AND adapter_key IN ('socrata_soda','arcgis_feature_service','broward_clerk_api')
      AND authorization_status IN ('approved_open_license','approved_contract')
      AND source_kind<>'unknown'
      AND ($2='ALL' OR jurisdiction_timezone=$2 OR ($2='ET' AND jurisdiction_timezone IS NULL))
    ORDER BY last_success_at NULLS FIRST, discovered_at ASC LIMIT $1`,[max,tz]);
  if(!sources) throw new Error('Database query did not return source registry rows.');
  if(sources.rows.length===0) throw new Error('No fixed source has an enabled collector. Source permissions, provider agreements and source-specific adapters must be completed before acquisition can run.');
  const results=[];
  for(const row of sources.rows){
    try{
      if(row.adapter_key==='broward_clerk_api'){
        results.push({sourceId:row.id,provider:row.provider,...await runBrowardProbateCollector(mode)});
      }else{
        const collect=row.adapter_key==='arcgis_feature_service'?collectApprovedArcgisSource:collectApprovedSocrataSource;
        results.push({sourceId:row.id,provider:row.provider,...await collect(row.id,mode)});
      }
    }catch(error){
      results.push({sourceId:row.id,provider:row.provider,error:error instanceof Error?error.message:String(error)});
    }
  }
  const failures=results.filter((result:any)=>Boolean(result.error));
  console.log(JSON.stringify({
    event:failures.length?'nationwide_public_data_collection_partial':'nationwide_public_data_collection_complete',
    mode,sourcesAttempted:sources.rows.length,sourcesSucceeded:results.length-failures.length,
    sourcesFailed:failures.length,results
  }));
  if(failures.length) process.exitCode=1;
}
main().catch(error=>{console.error('[nationwide-source-worker]',error instanceof Error?error.message:String(error));process.exit(1);});
