import 'dotenv/config';
import { lookupProbateCandidateOnSocrataAssessor } from './nationwideSourceDiscovery.ts';

const args=process.argv.slice(2);
const value=(name:string)=>args.find((arg)=>arg.startsWith(`--${name}=`))?.slice(name.length+3)||'';
const sourceId=value('source');
const candidateId=value('candidate');
if(!sourceId || !candidateId){
  console.error('Usage: npm run lookup:probate-candidate -- --source=<registered-source-id> --candidate=<candidate-sha256>');
  process.exit(2);
}
try{
  const result=await lookupProbateCandidateOnSocrataAssessor(sourceId,candidateId);
  console.log(JSON.stringify({event:'probate_candidate_assessor_lookup_complete',sourceId,candidateId,...result}));
}catch(error){
  console.error('[lookup:probate-candidate] failed:',error instanceof Error?error.message:String(error));
  process.exit(1);
}
