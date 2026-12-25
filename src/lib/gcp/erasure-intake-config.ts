import {getNativeIdentityConfig} from './identity-config'
export type ErasureIntakeConfig={projectId:string;origin:string;receiptOrigin:string;supportEmail:string}
/** Staging only. No flags, service URLs or approved contact are provisioned in
 * infrastructure. Production needs a separate reviewed controller/release gate. */
export function getErasureIntakeConfig(env:Record<string,string|undefined>=process.env):ErasureIntakeConfig|null{
 if(env.CRANKDOC_GCP_WORKLOAD!=='public'||env.CRANKDOC_GCP_ERASURE_REQUESTS_ENABLED!=='true'||env.CRANKDOC_ERASURE_RECEIPT_IAM_VERIFIED!=='true'||env.CRANKDOC_ERASURE_INTAKE_VERIFIED!=='true'||env.NEXT_PUBLIC_CRANKDOC_ENVIRONMENT!=='staging'||env.GOOGLE_APPLICATION_CREDENTIALS)return null
 const identity=getNativeIdentityConfig(env),number=env.CRANKDOC_GCP_PROJECT_NUMBER,supportEmail=env.CRANKDOC_ERASURE_SUPPORT_EMAIL
 if(!identity||!/^crankdoc-staging-[a-z0-9-]{1,14}$/.test(identity.projectId)||!number||!/^\d{6,20}$/.test(number)||!supportEmail||supportEmail.length>150||!/^([a-zA-Z0-9._+-]+)@([a-zA-Z0-9.-]+\.[a-zA-Z]{2,})$/.test(supportEmail))return null
 const receiptOrigin=`https://crankdoc-erasure-receipt-${number}.europe-west1.run.app`
 if(env.CRANKDOC_ERASURE_RECEIPT_SERVICE_URL!==receiptOrigin)return null
 return {...identity,receiptOrigin,supportEmail}
}

/** Separate staging-only gate for the fresh-token receipt recovery path. */
export function getErasureRecoveryConfig(env:Record<string,string|undefined>=process.env):ErasureIntakeConfig|null{
 return env.CRANKDOC_ERASURE_RECOVERY_ENABLED==='true'?getErasureIntakeConfig(env):null
}
