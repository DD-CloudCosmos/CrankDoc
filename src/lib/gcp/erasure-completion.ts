import {createHmac,timingSafeEqual} from 'node:crypto'
import {erasureRequestIdPattern,isCompletionCode} from './erasure-completion-code'
export type CompletionConfig={projectId:string;origin:string;supportEmail:string;key:Buffer;ttlSeconds:number}
/** Independent of the identity/session gate: status must remain available
 * after provider erasure. Default off, exact scope, server-only secret. */
export function getErasureCompletionConfig(env:Record<string,string|undefined>=process.env):CompletionConfig|null{
 if(env.CRANKDOC_GCP_WORKLOAD!=='public'||env.CRANKDOC_GCP_DATABASE_ENABLED!=='true'||env.CRANKDOC_ERASURE_COMPLETION_ENABLED!=='true'||env.CRANKDOC_ERASURE_COMPLETION_VERIFIED!=='true'||env.CRANKDOC_ERASURE_COMPLETION_RATE_LIMIT_VERIFIED!=='true'||env.GOOGLE_APPLICATION_CREDENTIALS)return null
 const projectId=env.CRANKDOC_GCP_PROJECT_ID,number=env.CRANKDOC_GCP_PROJECT_NUMBER,supportEmail=env.CRANKDOC_ERASURE_SUPPORT_EMAIL,origin=env.CRANKDOC_GCP_SITE_URL,encoded=env.CRANKDOC_ERASURE_COMPLETION_KEY,ttl=env.CRANKDOC_ERASURE_COMPLETION_TTL_DAYS
 if(!projectId||!origin||origin!==env.NEXT_PUBLIC_SITE_URL||env.NEXT_PUBLIC_FIREBASE_PROJECT_ID!==projectId||!encoded||!/^[A-Za-z0-9_-]{43}$/.test(encoded)||!ttl||!/^\d{1,3}$/.test(ttl))return null
 const days=Number(ttl),key=Buffer.from(encoded,'base64url')
 if(days<30||days>120||String(days)!==ttl||key.length!==32||key.toString('base64url')!==encoded||key.every(b=>b===key[0]))return null
 if(env.CRANKDOC_CLOUD_SQL_INSTANCE!==`${projectId}:europe-west1:crankdoc-postgres`||env.CRANKDOC_CLOUD_SQL_DATABASE!=='crankdoc'||env.CRANKDOC_CLOUD_SQL_IAM_USER!==`crankdoc-web@${projectId}.iam`)return null
 const stage=env.NEXT_PUBLIC_CRANKDOC_ENVIRONMENT==='staging'&&projectId==='crankdoc-staging-20261224'&&number==='422326180444'&&origin==='https://crankdoc-web-422326180444.europe-west1.run.app'&&Boolean(supportEmail&&/^[a-zA-Z0-9._+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(supportEmail))
 const prod=env.NEXT_PUBLIC_CRANKDOC_ENVIRONMENT==='production'&&projectId==='crankdoc-production-20261224'&&number==='595097064602'&&origin==='https://crankdoc.com'&&supportEmail==='support@crankdoc.com'&&env.CRANKDOC_ERASURE_PRODUCTION_RELEASE_APPROVED==='true'
 if(!stage&&!prod||!supportEmail)return null
 return {projectId,origin,supportEmail,key,ttlSeconds:days*86400}
}
const nowSeconds=()=>Math.floor(Date.now()/1000)
const signature=(config:CompletionConfig,payload:string)=>createHmac('sha256',config.key).update('crankdoc-erasure-completion-v1\0'+config.projectId+'\0'+config.origin+'\0'+payload).digest()
/** Call only after a freshly verified own request/receipt is confirmed durable.
 * No per-account secret, extra UID/email or token record is stored. The code
 * is a sensitive read-only bearer proof, never a login or deletion authority. */
export function issueCompletionCode(config:CompletionConfig,requestId:string,now=nowSeconds()):string{
 if(!erasureRequestIdPattern.test(requestId)||!Number.isSafeInteger(now)||now<1)throw Error('Completion proof unavailable')
 const expires=now+config.ttlSeconds
 if(!/^[0-9]{10}$/.test(String(expires)))throw Error('Completion proof unavailable')
 const payload=`cd1.${requestId}.${expires}`
 return payload+'.'+signature(config,payload).toString('base64url')
}
export function verifyCompletionCode(config:CompletionConfig,value:unknown,now=nowSeconds()):string|null{
 if(!isCompletionCode(value)||!Number.isSafeInteger(now)||now<1)return null
 const [version,id,expiresRaw,mac]=value.split('.'),expires=Number(expiresRaw)
 const supplied=Buffer.from(mac,'base64url')
 if(supplied.length!==32||supplied.toString('base64url')!==mac)return null
 const expected=signature(config,`${version}.${id}.${expiresRaw}`)
 if(!timingSafeEqual(supplied,expected)||expires<=now||expires>now+config.ttlSeconds+300)return null
 return id
}
/** Used only by the durable, authenticated receipt/recovery route. */
export function completionCodeForReceipt(receipt:{projectId:string;origin:string},requestId:string):string|undefined{
 const config=getErasureCompletionConfig()
 if(!config||config.projectId!==receipt.projectId||config.origin!==receipt.origin)return
 try{return issueCompletionCode(config,requestId)}catch{return undefined}
}
