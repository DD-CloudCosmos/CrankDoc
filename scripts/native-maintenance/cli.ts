import { connectMaintenance } from './database'
import { runWorkspaceSmoke } from './workspace-smoke'
import { verifyNativeData,verifyStorage } from './audit'
import { catalogueItems } from './catalogue'
import { prepareCatalogue,preparePrivatePdf,manualTypes,planSummary,sourceExists,getEmbeddings,storeCompletedSource } from './pipeline'
import { prepareExtraction,runExtraction,createExtractionJob,finishExtractionJob } from './extraction'
import type { ExtractionType } from '../../src/lib/rag/extractor'
function parse(args:string[]){
 const command=args[0]??'verify';const options:Record<string,string>={}
 for(let i=1;i<args.length;i+=2){if(!/^--[a-z-]+$/.test(args[i])||args[i+1]===undefined||Object.hasOwn(options,args[i].slice(2)))throw Error('Use unique --option value pairs');options[args[i].slice(2)]=args[i+1]}
 return {command,options}
}
async function main(){
 const {command,options:o}=parse(process.argv.slice(2))
 const known:Record<string,string[]>={verify:[], 'workspace-smoke':[], 'catalogue-plan':[], embed:['key','apply','allow-external-processing','max-input-bytes'], ingest:['object','generation','make','model','year-start','year-end','type','motorcycle-id','max-document-bytes','apply','allow-external-processing','max-input-bytes'],extract:['source-id','type','apply','allow-external-processing','max-input-bytes']}
 if(!Object.hasOwn(known,command)||Object.keys(o).some(k=>!known[command].includes(k)))throw Error('Unknown maintenance operation or option')
 if(o.apply!==undefined&&o.apply!=='yes')throw Error('Use --apply yes to perform a reviewed write')
 const apply=o.apply==='yes'
 if(apply&&o['allow-external-processing']!=='yes')throw Error('External processing and its cost require explicit authorization')
 if(command==='workspace-smoke'){console.log(JSON.stringify(await runWorkspaceSmoke()));return}
 const db=await connectMaintenance()
 try{
  if(command==='verify'){console.log(JSON.stringify({...await db.transaction('read',verifyNativeData),...await verifyStorage(db.config.project,db.config.bucket)}));return}
  if(command==='catalogue-plan'){
   const report=await db.transaction('read',async sql=>{const items=await catalogueItems(sql);const missingKeys:string[]=[];for(const x of items)if(!await sourceExists(sql,x.key,null))missingKeys.push(x.key);return {items:items.length,existing:items.length-missingKeys.length,missing:missingKeys.length,missingKeys}})
   console.log(JSON.stringify(report));return
  }
  if(command==='extract'){
   const plan=await db.transaction('read',sql=>prepareExtraction(sql,o['source-id']??'',o.type as ExtractionType,Number(o['max-input-bytes'])))
   console.log(JSON.stringify({extraction:plan.type,chunks:plan.chunks.length,inputBytes:plan.inputBytes,apply}))
   if(!apply)return
   if(!process.env.ANTHROPIC_API_KEY)throw Error('Missing explicitly configured Anthropic secret')
   const id=await db.transaction('ingest',sql=>createExtractionJob(sql,plan))
   try{const result=await runExtraction(plan);await db.transaction('ingest',sql=>finishExtractionJob(sql,id,result));console.log(JSON.stringify({status:result.status,promptTokens:result.input,completionTokens:result.output}));if(result.status==='failed')process.exitCode=1}
   catch{await db.transaction('ingest',sql=>finishExtractionJob(sql,id,{status:'failed',data:null,error:'External extraction failed',input:0,output:0}));throw Error('Extraction failed')}
   return
  }
  const plan=command==='embed'?await db.transaction('read',async sql=>{const item=(await catalogueItems(sql)).find(x=>x.key===o.key);if(!item)throw Error('Select one exact catalogue item key');return prepareCatalogue(item)}):await preparePrivatePdf(db.config.project,db.config.bucket,{object:o.object??'',generation:o.generation??'',make:o.make??'',model:o.model??'',yearStart:Number(o['year-start']),yearEnd:o['year-end']?Number(o['year-end']):null,type:o.type??manualTypes[0],motorcycleId:o['motorcycle-id']??null},Number(o['max-document-bytes']))
  const duplicate=await db.transaction('read',sql=>sourceExists(sql,plan.key,plan.hash))
  console.log(JSON.stringify({...planSummary(plan),duplicate,apply}))
  if(!apply||duplicate)return
  const vectors=await getEmbeddings(plan,Number(o['max-input-bytes']))
  const result=await db.transaction('ingest',sql=>storeCompletedSource(sql,plan,vectors.embeddings))
  console.log(JSON.stringify({...result,totalTokens:vectors.totalTokens}))
 }finally{await db.close()}
}
main().catch(()=>{console.error('Maintenance failed; review command, scoped role, data limits and provider configuration. No content or credentials logged.');process.exitCode=1})
