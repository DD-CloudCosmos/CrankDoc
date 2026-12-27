import {OAuth2Client} from 'google-auth-library'
import type {ReceiptServiceConfig} from './receipt-config'
/** Cloud Run IAM verifies its separate header. Independently validate the
 * intact signed Authorization ID token and exact service identity/audience. */
export function receiptCaller(config:ReceiptServiceConfig){
 const verifier=new OAuth2Client()
 return async(token:string)=>{
  const ticket=await verifier.verifyIdToken({idToken:token,audience:config.origin}),payload=ticket.getPayload()
  return Boolean(payload&&payload.aud===config.origin&&payload.sub===config.callerSubject&&payload.email===config.callerEmail&&payload.email_verified===true)
 }
}
