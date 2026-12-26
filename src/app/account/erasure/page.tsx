import {notFound} from 'next/navigation'
import {cookies} from 'next/headers'
import {SESSION_COOKIE,erasureConfirmationBinding} from '@/lib/gcp/session-security'
import {getErasureIntakeConfig,getErasureRecoveryConfig} from '@/lib/gcp/erasure-intake-config'
import {getNativeIdentity} from '@/lib/gcp/firebase-admin'
import {getErasureCompletionConfig} from '@/lib/gcp/erasure-completion'
import {withNativeErasureStatus} from '@/lib/gcp/cloud-sql'
import {ErasureForm} from './ErasureForm'
import {RecoveryForm} from './RecoveryForm'
export const dynamic='force-dynamic'
export default async function ErasurePage(){
 const config=getErasureIntakeConfig();if(!config)notFound()
 const completionEnabled=Boolean(getErasureCompletionConfig())
 const identity=await getNativeIdentity()
 if(!identity&&getErasureRecoveryConfig())return <div className="mx-auto max-w-[500px] p-5"><RecoveryForm supportEmail={config.supportEmail} completionEnabled={completionEnabled} providers={[...(process.env.CRANKDOC_GCP_OAUTH_HELPER_ENABLED==='true'&&process.env.CRANKDOC_GCP_GOOGLE_ENABLED==='true'?['google' as const]:[])]}/></div>
 if(!identity)return <div className="mx-auto max-w-[500px] p-5"><h1 className="text-xl font-semibold">Secure account verification required</h1><p className="mt-3 text-sm">If you already recorded a request and cannot sign in, contact <a href={`mailto:${config.supportEmail}`} className="text-link">{config.supportEmail}</a> with any reference you saved. Do not send private completion codes, passwords or verification codes.</p>{completionEnabled&&<a className="mt-4 block text-link" href="/account/erasure/completion">Check with a saved private completion code</a>}<a className="mt-4 inline-block text-link" href="/account">Sign in</a></div>
 let details:{pending:boolean;recent:boolean;binding:string|null}|null=null
 try{
  // Read only via the separate status role. This page must still work while
  // the existing verified cookie is valid but the workspace is suppressed.
  const status=await withNativeErasureStatus(async(db,uid)=>{
   const {rows}=await db.query<{request_id:string}>('SELECT request_id FROM public.account_erasure_requests WHERE identity_uid=$1',[uid]);if(rows.length>1)throw Error('Status unavailable');return {pending:rows.length===1}
  })
  if(!status)throw Error('Status unavailable')
  const recent=status.pending?false:(await getNativeIdentity(true))?.uid===identity.uid
  const binding=recent?erasureConfirmationBinding((await cookies()).get(SESSION_COOKIE)?.value):null
  if(recent&&!binding)throw Error('Confirmation unavailable')
  details={pending:status.pending,recent,binding}
 }catch{/* fail closed without revealing database/provider errors */}
 if(!details)return <div className="mx-auto max-w-[500px] p-5"><h1 className="text-xl font-semibold">Request status unavailable</h1><p className="mt-3 text-sm">Do not sign out if you are waiting for confirmation. Retry later or contact <a className="text-link" href={`mailto:${config.supportEmail}`}>{config.supportEmail}</a>.</p></div>
 return <div className="mx-auto max-w-[500px] p-5"><ErasureForm emailAddress={identity.email} pending={details.pending} recent={details.recent} binding={details.binding} supportEmail={config.supportEmail} completionEnabled={completionEnabled}/></div>
}
