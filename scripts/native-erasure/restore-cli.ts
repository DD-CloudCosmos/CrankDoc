// Separately isolated restored-stage marker replay; no Firebase credentials or
// data deletion; do not reopen traffic merely because marker replay completes.
import {assertErasureConfig} from './config'
import {restoreMarker,withErasureClient} from './database'
import {readRestoreLedger,replaySuppression} from './restore'
async function main(){
 const args=process.argv.slice(2);if(args.length!==3||args[0]!=='replay'||args[1]!=='--apply'||args[2]!=='yes')throw Error('Explicit restore replay approval required')
 const config=assertErasureConfig('restore')
 const result=await withErasureClient(config,client=>replaySuppression(readRestoreLedger(config.project,config.bucket),request=>restoreMarker(client,config,request)))
 console.log(JSON.stringify({...result,trafficMayReopen:false}))
}
main().catch(()=>{console.error('Restore marker replay stopped; keep traffic closed and review restricted ledger integrity. No private contents or credentials logged.');process.exitCode=1})
