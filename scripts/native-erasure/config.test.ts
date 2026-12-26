import {describe,expect,it} from 'vitest'
import {assertErasureConfig,approvedRequest} from './config'
const project='crankdoc-staging-20261224',id='11111111-1111-4111-8111-111111111111'
const worker={CRANKDOC_ERASURE_ENVIRONMENT:'staging',CRANKDOC_GCP_PROJECT_ID:project,CRANKDOC_CLOUD_SQL_INSTANCE:`${project}:europe-west1:crankdoc-postgres`,CRANKDOC_CLOUD_SQL_IAM_USER:`crankdoc-erasure-worker@${project}.iam`,CRANKDOC_ERASURE_LEDGER_BUCKET:`${project}-erasure-ledger`,CRANKDOC_CLOUD_SQL_DATABASE:'crankdoc',CLOUD_RUN_JOB:'crankdoc-erasure',CLOUD_RUN_EXECUTION:'synthetic',CRANKDOC_ERASURE_WORKER_ENABLED:'true',CRANKDOC_GCP_WORKLOAD:'private-erasure-worker'}
const restoreInstance=`${project}:europe-west1:crankdoc-erasure-restore-synthetic`
const restore={...worker,CRANKDOC_CLOUD_SQL_INSTANCE:restoreInstance,CRANKDOC_CLOUD_SQL_IAM_USER:`crankdoc-erasure-restore@${project}.iam`,CLOUD_RUN_JOB:'crankdoc-erasure-restore',CRANKDOC_GCP_WORKLOAD:'private-erasure-restore',CRANKDOC_ERASURE_RESTORE_ENABLED:'true',CRANKDOC_ERASURE_APPROVED_RESTORE_INSTANCE:restoreInstance,CRANKDOC_ERASURE_RESTORE_TRAFFIC_CLOSED:'yes'}
describe('private staging-only erasure job gates',()=>{
 it('requires exact staging workload, no static credential file, fixed project and account',()=>{
  expect(assertErasureConfig('worker',worker).role).toBe('crankdoc_erasure_worker')
  for(const changed of [{CRANKDOC_ERASURE_WORKER_ENABLED:'false'},{CRANKDOC_ERASURE_ENVIRONMENT:'production-approved'},{CRANKDOC_GCP_WORKLOAD:'public'},{CRANKDOC_GCP_PROJECT_ID:'crankdoc-production-20261224'},{GOOGLE_APPLICATION_CREDENTIALS:'synthetic.json'},{CRANKDOC_CLOUD_SQL_IAM_USER:'other'},{CRANKDOC_ERASURE_LEDGER_BUCKET:'other'},{CLOUD_RUN_JOB:'other'},{CLOUD_RUN_EXECUTION:''}])expect(()=>assertErasureConfig('worker',{...worker,...changed})).toThrow()
 })
 it('accepts only exact approved opaque request UUID, no target UID or default mutation',()=>{
  expect(approvedRequest(['process','--request-id',id,'--apply','yes'],{CRANKDOC_ERASURE_APPROVED_REQUEST_ID:id})).toBe(id)
  for(const args of [[],['process','--uid','synthetic-A','--apply','yes'],['process','--request-id',id,'--apply','no']])expect(()=>approvedRequest(args,{CRANKDOC_ERASURE_APPROVED_REQUEST_ID:id})).toThrow()
  expect(()=>approvedRequest(['process','--request-id',id,'--apply','yes'],{})).toThrow()
 })
 it('requires separate explicitly approved isolated restore instance and traffic-closed assertion',()=>{
  expect(assertErasureConfig('restore',restore).role).toBe('crankdoc_erasure_restore')
  expect(()=>assertErasureConfig('restore',worker)).toThrow()
  for(const changed of [{CRANKDOC_ERASURE_RESTORE_TRAFFIC_CLOSED:'no'},{CRANKDOC_ERASURE_APPROVED_RESTORE_INSTANCE:'wrong'},{CRANKDOC_CLOUD_SQL_INSTANCE:worker.CRANKDOC_CLOUD_SQL_INSTANCE},{CRANKDOC_ERASURE_RESTORE_ENABLED:'false'}])expect(()=>assertErasureConfig('restore',{...restore,...changed})).toThrow()
 })
})

describe('separate restore cleanup job',()=>{
 it('requires an exact isolated clone, independent cleanup flag and manifest approval',()=>{
  const cleanup={...restore,CRANKDOC_ERASURE_RESTORE_CLEANUP_ENABLED:'true',CRANKDOC_GCP_WORKLOAD:'private-erasure-restore-cleanup',CLOUD_RUN_JOB:'crankdoc-erasure-restore-cleanup',CRANKDOC_CLOUD_SQL_IAM_USER:`crankdoc-restore-cleanup@${project}.iam`}
  expect(assertErasureConfig('restore-cleanup',cleanup).role).toBe('crankdoc_erasure_restore_cleanup')
  for(const changed of [{CRANKDOC_ERASURE_RESTORE_CLEANUP_ENABLED:'false'},{CRANKDOC_ERASURE_RESTORE_TRAFFIC_CLOSED:'no'},{CRANKDOC_CLOUD_SQL_INSTANCE:worker.CRANKDOC_CLOUD_SQL_INSTANCE},{CRANKDOC_GCP_PROJECT_ID:'crankdoc-production-20261224'},{CLOUD_RUN_JOB:'crankdoc-erasure-restore'},{CRANKDOC_CLOUD_SQL_IAM_USER:restore.CRANKDOC_CLOUD_SQL_IAM_USER}])expect(()=>assertErasureConfig('restore-cleanup',{...cleanup,...changed})).toThrow()
 })
})

describe('production-specific source gate (never configured by default)',()=>{
 const project='crankdoc-production-20261224',number='595097064602'
 const candidate={...worker,CRANKDOC_ERASURE_ENVIRONMENT:'production-approved',CRANKDOC_ERASURE_PRODUCTION_RELEASE_APPROVED:'true',CRANKDOC_GCP_PROJECT_ID:project,CRANKDOC_GCP_PROJECT_NUMBER:number,CRANKDOC_CLOUD_SQL_INSTANCE:`${project}:europe-west1:crankdoc-postgres`,CRANKDOC_CLOUD_SQL_IAM_USER:`crankdoc-erasure-worker@${project}.iam`,CRANKDOC_ERASURE_LEDGER_BUCKET:`${project}-erasure-ledger`}
 it('requires exact production identity and independent explicit release flag',()=>{
  expect(assertErasureConfig('worker',candidate).project).toBe(project)
  for(const changed of [{CRANKDOC_ERASURE_PRODUCTION_RELEASE_APPROVED:'false'},{CRANKDOC_GCP_PROJECT_NUMBER:'422326180444'},{CRANKDOC_ERASURE_ENVIRONMENT:'production'},{CRANKDOC_GCP_PROJECT_ID:'crankdoc-production-other'},{CRANKDOC_GCP_WORKLOAD:'public'}])expect(()=>assertErasureConfig('worker',{...candidate,...changed})).toThrow()
 })
 it('production restore cleanup still refuses primary, unapproved clone and wrong role',()=>{
  const instance=`${project}:europe-west1:crankdoc-erasure-restore-synthetic`
  const cleanup={...candidate,CRANKDOC_ERASURE_RESTORE_CLEANUP_ENABLED:'true',CRANKDOC_GCP_WORKLOAD:'private-erasure-restore-cleanup',CLOUD_RUN_JOB:'crankdoc-erasure-restore-cleanup',CRANKDOC_CLOUD_SQL_IAM_USER:`crankdoc-restore-cleanup@${project}.iam`,CRANKDOC_CLOUD_SQL_INSTANCE:instance,CRANKDOC_ERASURE_APPROVED_RESTORE_INSTANCE:instance,CRANKDOC_ERASURE_RESTORE_TRAFFIC_CLOSED:'yes'}
  expect(assertErasureConfig('restore-cleanup',cleanup).role).toBe('crankdoc_erasure_restore_cleanup')
  for(const changed of [{CRANKDOC_CLOUD_SQL_INSTANCE:candidate.CRANKDOC_CLOUD_SQL_INSTANCE,CRANKDOC_ERASURE_APPROVED_RESTORE_INSTANCE:candidate.CRANKDOC_CLOUD_SQL_INSTANCE},{CRANKDOC_ERASURE_APPROVED_RESTORE_INSTANCE:'wrong'},{CRANKDOC_ERASURE_PRODUCTION_RELEASE_APPROVED:'false'},{CRANKDOC_ERASURE_RESTORE_TRAFFIC_CLOSED:'no'}])expect(()=>assertErasureConfig('restore-cleanup',{...cleanup,...changed})).toThrow()
 })
})
