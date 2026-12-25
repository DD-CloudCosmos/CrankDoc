// Source-only private staging worker; no job, IAM bindings or deployment yet.
import {assertErasureConfig,approvedRequest} from './config'
import {ScopedErasureRepository,withErasureClient,withExclusiveRequest} from './database'
import {workerIdentity} from './identity'
import {workerLedger} from './ledger'
import {processErasure} from './workflow'
async function main(){
 const config=assertErasureConfig('worker'),id=approvedRequest(process.argv.slice(2))
 await withErasureClient(config,client=>withExclusiveRequest(client,id,async()=>{
  await processErasure(id,new ScopedErasureRepository(client,config,id),workerLedger(config.project,config.bucket),workerIdentity(config.project))
 }))
 console.log(JSON.stringify({verifiedComplete:true,phase:5}))
}
main().catch(()=>{console.error('Erasure worker stopped; keep access suppressed and review the authorized request state. No private contents or credentials logged.');process.exitCode=1})
