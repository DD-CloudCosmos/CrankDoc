import { getAccount } from '@/lib/account'
import { nativeReferenceEnabled } from '@/lib/gcp/reference-repository'
import { getNativeIdentity } from '@/lib/gcp/firebase-admin'
import { withWorkspace } from '@/lib/gcp/cloud-sql'
import { getNativeIdentityConfig } from '@/lib/gcp/identity-config'
import { accountsAvailable } from '@/lib/accountAvailability'

export type AppAccount={userId:string;email:string;native:boolean}
export function applicationAccountsAvailable(){
  return nativeReferenceEnabled()?Boolean(getNativeIdentityConfig()):accountsAvailable()
}
export async function getAppAccount():Promise<AppAccount|null>{
  if(!nativeReferenceEnabled()){
    const legacy=await getAccount()
    return legacy?{userId:legacy.userId,email:legacy.email,native:false}:null
  }
  try{
    const identity=await getNativeIdentity()
    if(!identity)return null
    return await withWorkspace(null,async(_db,ownerId)=>({userId:ownerId,email:identity.email,native:true}))
  }catch{return null}
}
