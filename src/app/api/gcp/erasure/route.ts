import {NextResponse} from 'next/server'
import {getErasureIntakeConfig} from '@/lib/gcp/erasure-intake-config'
import {requestNativeErasure} from '@/lib/gcp/erasure-request'
import {confirmDurableReceipt} from '@/lib/gcp/erasure-receipt-client'
import {completionCodeForReceipt} from '@/lib/gcp/erasure-completion'
export const runtime='nodejs'
export const dynamic='force-dynamic'
const json=(body:unknown,status:number)=>NextResponse.json(body,{status,headers:{'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}})
export async function POST(request:Request){
 const config=getErasureIntakeConfig()
 if(!config)return json({ok:false,code:'unavailable'},404)
 const result=await requestNativeErasure(request)
 if(!result.ok){const status={invalid:400,reauthenticate:401,'sign-in-required':401,'not-requested':404,unavailable:503}[result.code];return json(result,status)}
 try{
  await confirmDurableReceipt(config,result.requestId)
  // Retain the verified cookie for status/receipt retries if the response is
  // interrupted. Suppression/RLS already prevents all private workspace access.
  const completionCode=completionCodeForReceipt(config,result.requestId)
  return json({ok:true,status:'durably-received',requestId:result.requestId,...(completionCode?{completionCode}:{})},202)
 }catch{return json({ok:false,status:'pending-durable-confirmation',requestId:result.requestId},503)}
}
