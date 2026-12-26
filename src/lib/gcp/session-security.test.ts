import { describe,it,expect } from 'vitest'
import { equalCsrf,makeCsrf,trustedOrigin,verifiedIdentity } from './session-security'
import { getNativeIdentityConfig } from './identity-config'
const now=Date.now()/1000
const claims={uid:'firebase-owner',email:'rider@example.com',email_verified:true,auth_time:now-5,firebase:{sign_in_provider:'google.com'}}
describe('GCP native identity security boundary',()=>{
 it('fails closed until explicitly enabled with exact project and approved origin',()=>{
   const base={CRANKDOC_GCP_AUTH_ENABLED:'true',CRANKDOC_GCP_PROJECT_ID:'crankdoc-staging',NEXT_PUBLIC_FIREBASE_PROJECT_ID:'crankdoc-staging',CRANKDOC_GCP_SITE_URL:'https://staging.example.com',NEXT_PUBLIC_SITE_URL:'https://staging.example.com'}
   expect(getNativeIdentityConfig(base)).toEqual({projectId:'crankdoc-staging',origin:'https://staging.example.com'})
   expect(getNativeIdentityConfig({...base,CRANKDOC_GCP_AUTH_ENABLED:'false'})).toBeNull()
   expect(getNativeIdentityConfig({...base,NEXT_PUBLIC_FIREBASE_PROJECT_ID:'another-project'})).toBeNull()
   expect(getNativeIdentityConfig({...base,CRANKDOC_GCP_SITE_URL:'https://staging.example.com/path'})).toBeNull()
 })
 it('accepts verified recent Google claims only',()=>{
  expect(verifiedIdentity(claims,true,now)?.uid).toBe('firebase-owner')
  expect(verifiedIdentity({...claims,firebase:{sign_in_provider:'apple.com'}},true,now)).toBeNull()
  expect(verifiedIdentity({...claims,firebase:{sign_in_provider:'password'}},true,now)).toBeNull()
  expect(verifiedIdentity({...claims,firebase:{sign_in_provider:'password'}},false,now)).toBeNull()
  expect(verifiedIdentity({...claims,email_verified:false},true,now)).toBeNull()
  expect(verifiedIdentity({...claims,firebase:{sign_in_provider:'anonymous'}},true,now)).toBeNull()
  expect(verifiedIdentity({...claims,auth_time:now-301},true,now)).toBeNull()
  expect(verifiedIdentity({...claims,auth_time:now+60},true,now)).toBeNull()
  expect(verifiedIdentity({...claims,firebase:{sign_in_provider:'custom'}},true,now)).toBeNull()
 })
 it('checks exact origin and constant-time CSRF equality',()=>{
   const token=makeCsrf()
   expect(equalCsrf(token,token)).toBe(true)
   expect(equalCsrf(token,makeCsrf())).toBe(false)
   expect(equalCsrf(undefined,token)).toBe(false)
   const request=(origin:string)=>new Request('https://staging.example.com/api/gcp/session',{method:'POST',headers:{origin,'content-type':'application/json'}})
   expect(trustedOrigin(request('https://staging.example.com'),'https://staging.example.com')).toBe(true)
   expect(trustedOrigin(request('https://evil.example.com'),'https://staging.example.com')).toBe(false)
 })
})
