// @vitest-environment node
import { beforeEach,describe,expect,it,vi } from 'vitest'
import { getNativeIdentity,getFreshNativeTokenIdentity } from './firebase-admin'
const {verifySessionCookie,verifyIdToken}=vi.hoisted(()=>({verifySessionCookie:vi.fn(),verifyIdToken:vi.fn()}))
vi.mock('firebase-admin/app',()=>({applicationDefault:()=>({}),getApps:()=>[],initializeApp:()=>({options:{projectId:'crankdoc-staging'}})}))
vi.mock('firebase-admin/auth',()=>({getAuth:()=>({verifySessionCookie,verifyIdToken})}))
vi.mock('./identity-config',()=>({getNativeIdentityConfig:()=>({projectId:'crankdoc-staging',origin:'https://staging.example.test'})}))
vi.mock('next/headers',()=>({cookies:async()=>({get:()=>({value:'synthetic-cookie'})})}))
const claims=()=>({uid:'synthetic-A',email:'rider@example.test',email_verified:true,auth_time:Math.floor(Date.now()/1000),firebase:{sign_in_provider:'google.com'}})
beforeEach(()=>vi.clearAllMocks())
describe('recent native cookie verification',()=>{
 it('requires revocation check and a fresh verified claim for a sensitive operation',async()=>{
  verifySessionCookie.mockResolvedValue(claims())
  expect((await getNativeIdentity(true))?.uid).toBe('synthetic-A')
  expect(verifySessionCookie).toHaveBeenCalledWith('synthetic-cookie',true)
 })
 it('rejects old or unverified identity even if a normal session would still be valid',async()=>{
  verifySessionCookie.mockResolvedValue({...claims(),auth_time:Math.floor(Date.now()/1000)-301})
  expect(await getNativeIdentity(true)).toBeNull();expect((await getNativeIdentity())?.uid).toBe('synthetic-A')
  verifySessionCookie.mockResolvedValue({...claims(),email_verified:false})
  expect(await getNativeIdentity(true)).toBeNull()
 })
 it('rejects legacy password and non-Google cookies',async()=>{for(const provider of ['password','apple.com']){verifySessionCookie.mockResolvedValue({...claims(),firebase:{sign_in_provider:provider}});expect(await getNativeIdentity()).toBeNull()}})
 it('fails closed when the provider rejects a cookie',async()=>{
  verifySessionCookie.mockRejectedValue(Error('synthetic revoked'))
  expect(await getNativeIdentity(true)).toBeNull()
 })
})

describe('receipt-only fresh provider proof',()=>{
 it('requires fresh verified ID token and revocation check without minting session',async()=>{verifyIdToken.mockResolvedValue(claims());expect((await getFreshNativeTokenIdentity('synthetic-token'))?.uid).toBe('synthetic-A');expect(verifyIdToken).toHaveBeenCalledWith('synthetic-token',true);expect(verifySessionCookie).not.toHaveBeenCalled()});
 it('rejects stale, revoked, unverified and oversized tokens',async()=>{for(const claim of [{...claims(),auth_time:Math.floor(Date.now()/1000)-301},{...claims(),email_verified:false},{...claims(),firebase:{sign_in_provider:'password'}},{...claims(),firebase:{sign_in_provider:'apple.com'}}]){verifyIdToken.mockResolvedValueOnce(claim);expect(await getFreshNativeTokenIdentity('synthetic-token')).toBeNull()}verifyIdToken.mockRejectedValueOnce(Error('revoked'));expect(await getFreshNativeTokenIdentity('synthetic-token')).toBeNull();verifyIdToken.mockClear();expect(await getFreshNativeTokenIdentity('x'.repeat(16001))).toBeNull();expect(verifyIdToken).not.toHaveBeenCalled()});
})
