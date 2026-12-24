import { NextResponse } from 'next/server'
import { getAppAccount } from '@/lib/app-account'
import { getNativeIdentityConfig } from '@/lib/gcp/identity-config'
export const dynamic='force-dynamic'
export const runtime='nodejs'
export async function GET(){
  const headers={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}
  if(!getNativeIdentityConfig())return NextResponse.json({error:'Unavailable'},{status:503,headers})
  const account=await getAppAccount()
  return account?.native?NextResponse.json({ownerId:account.userId},{headers}):NextResponse.json({error:'Sign in again'},{status:401,headers})
}
