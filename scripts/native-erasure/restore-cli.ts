// Separate isolated restored-stage replay/cleanup roles; no Firebase credentials.
// Neither operation permits reopening traffic.
import {assertErasureConfig} from './config'
import {restoreMarker,restoreCleanupMarker,withErasureClient} from './database'
import {readRestoreLedger,replaySuppression,readRestoreEvidence,cleanupRestoredWorkspace} from './restore'
async function main(){
 const args=process.argv.slice(2);if(args.length!==3||!['replay','cleanup'].includes(args[0])||args[1]!=='--apply'||args[2]!=='yes')throw Error('Explicit restore approval required')
 if(args[0]==='cleanup'){
  const config=assertErasureConfig('restore-cleanup')
  const count=process.env.CRANKDOC_ERASURE_APPROVED_MANIFEST_COUNT,sha256=process.env.CRANKDOC_ERASURE_APPROVED_MANIFEST_SHA256
  if(!count||!/^\d{1,5}$/.test(count)||Number(count)>10000||!sha256||!/^[a-f0-9]{64}$/.test(sha256))throw Error('Independent manifest approval required')
  const result=await withErasureClient(config,client=>cleanupRestoredWorkspace(readRestoreEvidence(config.project,config.bucket),{count:Number(count),sha256},r=>restoreCleanupMarker(client,config,r),r=>restoreCleanupMarker(client,config,r,true)))
  console.log(JSON.stringify(result));return
 }
 const config=assertErasureConfig('restore')
 const result=await withErasureClient(config,client=>replaySuppression(readRestoreLedger(config.project,config.bucket),request=>restoreMarker(client,config,request)))
 console.log(JSON.stringify({...result,trafficMayReopen:false}))
}
main().catch(()=>{console.error('Restore marker replay stopped; keep traffic closed and review restricted ledger integrity. No private contents or credentials logged.');process.exitCode=1})
