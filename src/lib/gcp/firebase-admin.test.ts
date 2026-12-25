// @vitest-environment node
import { beforeEach,describe,expect,it,vi } from 'vitest'
import { getNativeIdentity } from './firebase-admin'
const {verifySessionCookie}=vi.hoisted(()=>({verifySessionCookie:vi.fn()}))
vi.mock('firebase-admin/app',()=>({applicationDefault:()=>({}),getApps:()=>[],initializeApp:()=>({options:{projectId:'crankdoc-staging'}})}))
vi.mock('firebase-admin/auth',()=>({getAuth:()=>({verifySessionCookie})}))
vi.mock('./identity-config',()=>({getNativeIdentityConfig:()=>({projectId:'crankdoc-staging',origin:'https://staging.example.test'})}))
vi.mock('next/headers',()=>({cookies:async()=>({get:()=>({value:'synthetic-cookie'})})}))
const claims=()=>({uid:'synthetic-A',email:'rider@example.test',email_verified:true,auth_time:Math.floor(Date.now()/1000),firebase:{sign_in_provider:'password'}})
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
 it('fails closed when the provider rejects a cookie',async()=>{
  verifySessionCookie.mockRejectedValue(Error('synthetic revoked'))
  expect(await getNativeIdentity(true)).toBeNull()
 })
})
