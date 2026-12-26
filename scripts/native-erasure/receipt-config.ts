import type {ErasureConfig} from './config'
import {approvedErasureEnvironment,productionErasureProject,productionErasureCallerSubject} from './workflow'
export type ReceiptServiceConfig=ErasureConfig&{role:'crankdoc_erasure_receipt_writer';origin:string;callerEmail:string;callerSubject:string}
/** Source-only private Cloud Run service, deliberately not in existing IaC. */
export function assertReceiptServiceConfig(env:NodeJS.ProcessEnv=process.env):ReceiptServiceConfig{
 const project=env.CRANKDOC_GCP_PROJECT_ID,number=env.CRANKDOC_GCP_PROJECT_NUMBER,callerSubject=env.CRANKDOC_ERASURE_RECEIPT_CALLER_SUBJECT
 if(!project||!approvedErasureEnvironment(project,env)||!number||!/^\d{6,20}$/.test(number)||!callerSubject||!/^\d{10,30}$/.test(callerSubject)||env.K_SERVICE!=='crankdoc-erasure-receipt'||env.CRANKDOC_GCP_WORKLOAD!=='private-erasure-receipt'||env.CRANKDOC_ERASURE_RECEIPT_SERVICE_ENABLED!=='true'||env.CRANKDOC_ERASURE_RECEIPT_IAM_VERIFIED!=='true'||env.GOOGLE_APPLICATION_CREDENTIALS)throw Error('Private receipt service disabled')
 if(project===productionErasureProject&&callerSubject!==productionErasureCallerSubject)throw Error('Production receipt caller identity changed')
 const origin=`https://crankdoc-erasure-receipt-${number}.europe-west1.run.app`,instance=`${project}:europe-west1:crankdoc-postgres`,user=`crankdoc-erasure-receipt@${project}.iam`,bucket=`${project}-erasure-ledger`
 if(env.CRANKDOC_ERASURE_RECEIPT_SERVICE_URL!==origin||env.CRANKDOC_CLOUD_SQL_INSTANCE!==instance||env.CRANKDOC_CLOUD_SQL_DATABASE!=='crankdoc'||env.CRANKDOC_CLOUD_SQL_IAM_USER!==user||env.CRANKDOC_ERASURE_LEDGER_BUCKET!==bucket)throw Error('Wrong receipt service target')
 return{project,origin,instance,database:'crankdoc',user,bucket,role:'crankdoc_erasure_receipt_writer',callerEmail:`crankdoc-web@${project}.iam.gserviceaccount.com`,callerSubject}
}
