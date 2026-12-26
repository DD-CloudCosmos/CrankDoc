/** Private worker state machine. Adapters are scoped to one queued request by
 * the operator-only DB session; no UID is accepted from a command or caller. */
// Canonical production context is deliberately exact, unlike disposable
// staging fixtures. No production service receives this flag by default.
export const productionErasureProject='crankdoc-production-20261224'
export const productionErasureProjectNumber='595097064602'
export const productionErasureCallerSubject='104396924259521537767'
export const stagingErasureProject=(project:string)=>/^crankdoc-staging-[a-z0-9-]{1,14}$/.test(project)
export const knownErasureProject=(project:string)=>stagingErasureProject(project)||project===productionErasureProject
export function approvedErasureEnvironment(project:string,env:Record<string,string|undefined>){
 return (env.CRANKDOC_ERASURE_ENVIRONMENT==='staging'&&stagingErasureProject(project))
  ||(env.CRANKDOC_ERASURE_ENVIRONMENT==='production-approved'&&project===productionErasureProject&&env.CRANKDOC_GCP_PROJECT_ID===project&&env.CRANKDOC_GCP_PROJECT_NUMBER===productionErasureProjectNumber&&env.CRANKDOC_ERASURE_PRODUCTION_RELEASE_APPROVED==='true')
}
export type ErasureRequest={requestId:string;uid:string;requestedAt:string}
export type ReceiptProof={generation:string;sha256:string}
export type BlockedIdentity={status:'absent'}|{status:'disabled';createdAt:string}
export type ErasureState=ErasureRequest&{phase:number;receipt:ReceiptProof|null;identity:BlockedIdentity|null}
export type ErasureRepository={
 load():Promise<ErasureState>
 recordIdentityBlocked(identity:BlockedIdentity):Promise<void>
 eraseWorkspace():Promise<void>
 assertWorkspaceAbsent():Promise<void>
 recordIdentityDelete():Promise<void>
 recordVerifiedAbsent():Promise<void>
}
export type Ledger={ensure(request:ErasureRequest):Promise<ReceiptProof>;verify(request:ErasureRequest,proof:ReceiptProof):Promise<void>}
export type IdentityProvider={get(uid:string):Promise<{disabled:boolean;createdAt:string}|null>;disable(uid:string):Promise<void>;revoke(uid:string):Promise<void>;delete(uid:string):Promise<void>}
export const validRequestId=(value:unknown):value is string=>typeof value==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(value)
export function validIso(value:unknown):value is string{
 return typeof value==='string'&&Number.isFinite(Date.parse(value))&&new Date(value).toISOString()===value
}
export function validateRequest(request:ErasureRequest){
 if(!validRequestId(request.requestId)||typeof request.uid!=='string'||!request.uid||request.uid.length>128||request.uid.includes('\0')||!validIso(request.requestedAt))throw Error('Invalid scoped request')
}
export function validateProof(proof:ReceiptProof){
 if(!proof||!/^\d{1,24}$/.test(proof.generation)||!/^[a-f0-9]{64}$/.test(proof.sha256))throw Error('Invalid receipt proof')
}
function validateState(state:ErasureState,expectedId:string){
 validateRequest(state)
 if(state.requestId!==expectedId||!Number.isInteger(state.phase)||state.phase<0||state.phase>5)throw Error('Invalid request state')
 if(state.phase===0){if(state.receipt!==null)throw Error('Unexpected receipt')}else{if(!state.receipt)throw Error('Missing receipt');validateProof(state.receipt)}
 if(state.phase<2){if(state.identity!==null)throw Error('Unexpected identity state')}
 else if(state.identity?.status!=='absent'&&(state.identity?.status!=='disabled'||!validIso(state.identity.createdAt)||state.identity.createdAt>state.requestedAt))throw Error('Invalid blocked identity')
}
function checkedUser(user:{disabled:boolean;createdAt:string},request:ErasureRequest){
 if(typeof user.disabled!=='boolean'||!validIso(user.createdAt)||user.createdAt>request.requestedAt)throw Error('Identity chronology changed; operator review required')
 return user
}
async function verifyBlocked(state:ErasureState,provider:IdentityProvider){
 const user=await provider.get(state.uid)
 if(user===null)return null // adapter treats ONLY explicit user-not-found as absent
 checkedUser(user,state)
 if(state.identity?.status!=='disabled'||user.createdAt!==state.identity.createdAt||!user.disabled)throw Error('Identity state changed; operator review required')
 return user
}
/** Caller must hold the exclusive, request-scoped DB session lock. Each repo
 * mutation is a short transaction guarded by request ID and previous phase. */
export async function processErasure(requestId:string,repo:ErasureRepository,ledger:Pick<Ledger,'verify'>,provider:IdentityProvider){
 if(!validRequestId(requestId))throw Error('Invalid request ID')
 let state=await repo.load();validateState(state,requestId)
 if(state.phase===0)throw Error('Independent receipt writer confirmation required')
 const original={uid:state.uid,requestedAt:state.requestedAt}
 for(let operations=0;operations<=5;operations++){
  const phase=state.phase
  {
   // Recheck the independently retained object, never recreate a missing
   // receipt after its generation/digest was recorded in SQL.
   await ledger.verify(state,state.receipt!)
   if(phase===1){
    const user=await provider.get(state.uid)
    if(user===null)await repo.recordIdentityBlocked({status:'absent'})
    else{
     checkedUser(user,state)
     if(!user.disabled)await provider.disable(state.uid)
     await provider.revoke(state.uid)
     const after=await provider.get(state.uid)
     if(after===null)await repo.recordIdentityBlocked({status:'absent'})
     else{
      checkedUser(after,state);if(!after.disabled||after.createdAt!==user.createdAt)throw Error('Identity block could not be verified')
      await repo.recordIdentityBlocked({status:'disabled',createdAt:after.createdAt})
     }
    }
   }else if(phase===2){
    await verifyBlocked(state,provider)
    await repo.eraseWorkspace() // cascade + phase advance atomically
   }else if(phase===3){
    await repo.assertWorkspaceAbsent()
    if(await verifyBlocked(state,provider))await provider.delete(state.uid)
    await repo.recordIdentityDelete()
   }else if(phase===4){
    await repo.assertWorkspaceAbsent()
    if(await provider.get(state.uid)!==null)throw Error('Identity absence not verified; operator review required')
    await repo.recordVerifiedAbsent()
   }else if(phase===5){
    await repo.assertWorkspaceAbsent()
    if(await provider.get(state.uid)!==null)throw Error('Previously deleted identity appeared; operator review required')
    return {requestId,phase:5 as const} // no UID or personal details in result
   }
  }
  const next=await repo.load();validateState(next,requestId)
  if(next.phase!==phase+1||next.uid!==original.uid||next.requestedAt!==original.requestedAt||state.receipt&&(next.receipt?.generation!==state.receipt.generation||next.receipt?.sha256!==state.receipt.sha256)||state.identity&&JSON.stringify(next.identity)!==JSON.stringify(state.identity))throw Error('Request changed unexpectedly')
  state=next
 }
 throw Error('Incomplete request state')
}
