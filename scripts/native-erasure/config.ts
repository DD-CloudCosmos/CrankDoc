import {validRequestId} from './workflow'
export type ErasureConfig={project:string;instance:string;database:'crankdoc';user:string;bucket:string;role:'crankdoc_erasure_worker'|'crankdoc_erasure_restore'|'crankdoc_erasure_restore_cleanup'|'crankdoc_erasure_receipt_writer'}
/** Staging only. A production worker needs a separately reviewed release gate.
 * No defaults, production environment aliases, downloaded credential files or
 * arbitrary endpoints. Cloud job identity/role grants are not provisioned here. */
export function assertErasureConfig(mode:'worker'|'restore'|'restore-cleanup',env:NodeJS.ProcessEnv=process.env):ErasureConfig{
 const project=env.CRANKDOC_GCP_PROJECT_ID,instance=env.CRANKDOC_CLOUD_SQL_INSTANCE,user=env.CRANKDOC_CLOUD_SQL_IAM_USER,bucket=env.CRANKDOC_ERASURE_LEDGER_BUCKET
 const cleaning=mode==='restore-cleanup',restoring=mode!=='worker',account=cleaning?'crankdoc-restore-cleanup':restoring?'crankdoc-erasure-restore':'crankdoc-erasure-worker'
 if(env.CRANKDOC_ERASURE_ENVIRONMENT!=='staging'||!project||!/^crankdoc-staging-[a-z0-9-]{1,14}$/.test(project)||env.GOOGLE_APPLICATION_CREDENTIALS||env.CRANKDOC_CLOUD_SQL_DATABASE!=='crankdoc'||user!==`${account}@${project}.iam`||bucket!==`${project}-erasure-ledger`||env.CLOUD_RUN_JOB!==`crankdoc-erasure${restoring?'-'+mode:''}`||!env.CLOUD_RUN_EXECUTION)throw Error('Exact isolated erasure job configuration required')
 if(restoring){
  if((cleaning?env.CRANKDOC_ERASURE_RESTORE_CLEANUP_ENABLED:env.CRANKDOC_ERASURE_RESTORE_ENABLED)!=='true'||env.CRANKDOC_GCP_WORKLOAD!==`private-erasure-${mode}`||!instance||!instance.startsWith(`${project}:europe-west1:crankdoc-erasure-restore-`)||!/^crankdoc-erasure-restore-[a-z0-9-]{1,20}$/.test(instance.split(':')[2]??'')||instance!==`${project}:europe-west1:${instance.split(':')[2]}`||env.CRANKDOC_ERASURE_APPROVED_RESTORE_INSTANCE!==instance||env.CRANKDOC_ERASURE_RESTORE_TRAFFIC_CLOSED!=='yes')throw Error('Explicit isolated restore approval required')
 }else if(env.CRANKDOC_ERASURE_WORKER_ENABLED!=='true'||env.CRANKDOC_GCP_WORKLOAD!=='private-erasure-worker'||instance!==`${project}:europe-west1:crankdoc-postgres`)throw Error('Private staging worker disabled')
 return {project,instance:instance!,database:'crankdoc',user,bucket,role:cleaning?'crankdoc_erasure_restore_cleanup':restoring?'crankdoc_erasure_restore':'crankdoc_erasure_worker'}
}
export function approvedRequest(args:string[],env:NodeJS.ProcessEnv=process.env){
 if(args.length!==5||args[0]!=='process'||args[1]!=='--request-id'||!validRequestId(args[2])||args[3]!=='--apply'||args[4]!=='yes'||env.CRANKDOC_ERASURE_APPROVED_REQUEST_ID!==args[2])throw Error('Exact queued request ID and operator approval required')
 return args[2]
}
