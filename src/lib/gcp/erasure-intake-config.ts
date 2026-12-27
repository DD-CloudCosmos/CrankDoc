import {getNativeIdentityConfig} from './identity-config'
import {getErasureCompletionConfig} from './erasure-completion'
export type ErasureIntakeConfig={projectId:string;origin:string;receiptOrigin:string;supportEmail:string}
/** Default off. Production is limited to the exact canonical project/domain
 * and explicit controller/release approval; no flags are provisioned in IaC. */
export function getErasureIntakeConfig(env:Record<string,string|undefined>=process.env):ErasureIntakeConfig|null{
 if(env.CRANKDOC_GCP_WORKLOAD!=='public'||env.CRANKDOC_GCP_ERASURE_REQUESTS_ENABLED!=='true'||env.CRANKDOC_ERASURE_RECEIPT_IAM_VERIFIED!=='true'||env.CRANKDOC_ERASURE_INTAKE_VERIFIED!=='true'||env.GOOGLE_APPLICATION_CREDENTIALS)return null
 const identity=getNativeIdentityConfig(env),number=env.CRANKDOC_GCP_PROJECT_NUMBER,supportEmail=env.CRANKDOC_ERASURE_SUPPORT_EMAIL
 if(!identity||!number||!/^\d{6,20}$/.test(number)||!supportEmail||supportEmail.length>150||!/^([a-zA-Z0-9._+-]+)@([a-zA-Z0-9.-]+\.[a-zA-Z]{2,})$/.test(supportEmail))return null
 const staging=env.NEXT_PUBLIC_CRANKDOC_ENVIRONMENT==='staging'&&/^crankdoc-staging-[a-z0-9-]{1,14}$/.test(identity.projectId)
 const production=env.NEXT_PUBLIC_CRANKDOC_ENVIRONMENT==='production'&&identity.projectId==='crankdoc-production-20261224'&&number==='595097064602'&&identity.origin==='https://crankdoc.com'&&supportEmail==='support@crankdoc.com'&&env.CRANKDOC_ERASURE_PRODUCTION_RELEASE_APPROVED==='true'
 if(!staging&&!production)return null
 // Never open new production intake until the identity-independent completion path is verified.
 if(production&&!getErasureCompletionConfig(env))return null
 const receiptOrigin=`https://crankdoc-erasure-receipt-${number}.europe-west1.run.app`
 if(env.CRANKDOC_ERASURE_RECEIPT_SERVICE_URL!==receiptOrigin)return null
 return {...identity,receiptOrigin,supportEmail}
}

/** Separate default-off gate for the fresh-token receipt recovery path. */
export function getErasureRecoveryConfig(env:Record<string,string|undefined>=process.env):ErasureIntakeConfig|null{
 return env.CRANKDOC_ERASURE_RECOVERY_ENABLED==='true'?getErasureIntakeConfig(env):null
}
