import 'dotenv/config';
import { discoverNationwideSources, collectApprovedSocrataSource, collectApprovedArcgisSource } from './nationwideSourceDiscovery.ts';
import { queryPg, isPostgresConfigured } from './postgresPool.ts';

async function main(){
  if(!isPostgresConfigured()) throw new Error('DATABASE_URL is required.');
  const args=process.argv.slice(2);
  if(args.includes('--discover')){
    const result=await discoverNationwideSources();
    console.log(JSON.stringify({event:'nationwide_source_discovery_complete',...result}));
    return;
  }
  const mode=args.includes('--initial')?'initial':'incremental';
  const max=Math.max(1,Math.min(1000,Number(args.find(a=>a.startsWith('--max='))?.split('=')[1]||100)));
  const sources=await queryPg(`SELECT id,provider FROM public.data_sources
    WHERE provider IN ('socrata','arcgis_hub')
      AND authorization_status='approved_open_license'
      AND source_kind<>'unknown'
    ORDER BY last_success_at NULLS FIRST, discovered_at ASC LIMIT $1`,[max]);
  const results=[];
  for(const row of sources.rows){
    try{
      const collect=row.provider==='arcgis_hub'?collectApprovedArcgisSource:collectApprovedSocrataSource;
      results.push({sourceId:row.id,provider:row.provider,...await collect(row.id,mode)});
    }catch(error){
      results.push({sourceId:row.id,provider:row.provider,error:error instanceof Error?error.message:String(error)});
    }
  }
  console.log(JSON.stringify({event:'nationwide_public_data_collection_complete',mode,sourcesAttempted:sources.rows.length,results}));
}
main().catch(error=>{console.error('[nationwide-source-worker]',error instanceof Error?error.message:String(error));process.exit(1);});
