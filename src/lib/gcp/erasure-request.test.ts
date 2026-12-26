// @vitest-environment node
import { afterEach,beforeEach,describe,expect,it,vi } from 'vitest'
import { requestNativeErasure } from './erasure-request'
import {erasureConfirmationBinding} from './session-security'
const {withNativeErasureRequest,withNativeErasureStatus:statusMock,query}=vi.hoisted(()=>({withNativeErasureRequest:vi.fn(),withNativeErasureStatus:vi.fn(),query:vi.fn()}))
vi.mock('./cloud-sql',()=>({withNativeErasureRequest,withNativeErasureStatus:statusMock}))
vi.mock('./identity-config',()=>({getNativeIdentityConfig:()=>({projectId:'crankdoc-staging',origin:'https://staging.example.test'})}))
vi.mock('next/headers',()=>({cookies:async()=>({get:(name:string)=>({value:name.includes('csrf')?'A'.repeat(43):'synthetic-session-cookie'})})}))
const csrf='A'.repeat(43), id='11111111-1111-4111-8111-111111111111'
const body={csrf,confirm:'DELETE MY ACCOUNT',binding:erasureConfirmationBinding('synthetic-session-cookie')}
const request=(data:unknown=body,origin='https://staging.example.test',method='POST')=>new Request('https://staging.example.test/account',{method,headers:{origin,'content-type':'application/json'},...(method==='POST'?{body:JSON.stringify(data)}:{})})
beforeEach(()=>{
 vi.clearAllMocks();vi.unstubAllEnvs();vi.stubEnv('CRANKDOC_GCP_WORKLOAD','public')
 withNativeErasureRequest.mockImplementation(async work=>work({query},'synthetic-A'))
 query.mockImplementation(async(sql:string)=>({rows:sql.includes('SELECT request_id')?[{request_id:id}]:[]}))
})
afterEach(()=>vi.unstubAllEnvs())
describe('unexposed owner-only erasure request operation',()=>{
 it('fails closed by default without reading identity or writing a request',async()=>{
  expect(await requestNativeErasure(request())).toEqual({ok:false,code:'unavailable'});expect(withNativeErasureRequest).not.toHaveBeenCalled()
 })
 it('rejects wrong origin, method, CSRF, confirmation and any supplied user identifier',async()=>{
  vi.stubEnv('CRANKDOC_GCP_ERASURE_REQUESTS_ENABLED','true')
  for(const r of [request(body,'https://other.example.test'),request(body,undefined,'GET'),request({...body,csrf:'B'.repeat(43)}),request({...body,confirm:'no'}),request({...body,binding:erasureConfirmationBinding('another-session')}),request({...body,uid:'synthetic-B'}),request({...body,ownerId:id}),request({...body,email:'other@example.test'}),request(null)])expect(await requestNativeErasure(r)).toEqual({ok:false,code:'invalid'})
  expect(withNativeErasureRequest).not.toHaveBeenCalled()
 })
 it('refuses other workloads and oversized input before the private request operation',async()=>{
  vi.stubEnv('CRANKDOC_GCP_ERASURE_REQUESTS_ENABLED','true');vi.stubEnv('CRANKDOC_GCP_WORKLOAD','private-admin')
  expect(await requestNativeErasure(request())).toEqual({ok:false,code:'unavailable'})
  vi.stubEnv('CRANKDOC_GCP_WORKLOAD','public')
  const oversized=new Request('https://staging.example.test/account',{method:'POST',headers:{origin:'https://staging.example.test','content-type':'application/json'},body:JSON.stringify({csrf,confirm:'x'.repeat(2048)})})
  expect(await requestNativeErasure(oversized)).toEqual({ok:false,code:'invalid'});expect(withNativeErasureRequest).not.toHaveBeenCalled()
 })
 it('rejects stale/invalid identity without a write',async()=>{
  vi.stubEnv('CRANKDOC_GCP_ERASURE_REQUESTS_ENABLED','true');withNativeErasureRequest.mockResolvedValueOnce(null)
  expect(await requestNativeErasure(request())).toEqual({ok:false,code:'reauthenticate'});expect(query).not.toHaveBeenCalled()
 })
 it('records only the trusted UID and returns the same internal receipt on retry',async()=>{
  vi.stubEnv('CRANKDOC_GCP_ERASURE_REQUESTS_ENABLED','true')
  for(let i=0;i<2;i++)expect(await requestNativeErasure(request())).toEqual({ok:true,requestId:id})
  expect(query.mock.calls.filter(([sql])=>sql.includes('INSERT INTO public.account_erasure_requests')).map(([,values])=>values)).toEqual([['synthetic-A'],['synthetic-A']])
  expect(query.mock.calls.filter(([sql])=>sql.includes('INSERT INTO public.account_erasure_requests'))[0][0]).toContain('ON CONFLICT(identity_uid) DO NOTHING')
 })
 it('returns a generic unavailable result on a transaction failure',async()=>{
  vi.stubEnv('CRANKDOC_GCP_ERASURE_REQUESTS_ENABLED','true');withNativeErasureRequest.mockRejectedValueOnce(Error('private synthetic details'))
  expect(await requestNativeErasure(request())).toEqual({ok:false,code:'unavailable'})
 })
})

// Status/retry is read-only and obtains the UID only from an already verified
// cookie. It must never reuse the fresh-create write operation.
import {withNativeErasureStatus} from './cloud-sql'
describe('stale but still valid pending request retries',()=>{
 beforeEach(()=>vi.stubEnv('CRANKDOC_GCP_ERASURE_REQUESTS_ENABLED','true'))
 it('reads the exact existing request through a separate status-only transaction',async()=>{
  vi.stubEnv('CRANKDOC_GCP_ERASURE_REQUESTS_ENABLED','true')
  vi.mocked(withNativeErasureStatus).mockImplementation(async work=>work({query} as never,'synthetic-A'))
  const r=await requestNativeErasure(request({csrf,action:'retry'}));expect(r).toEqual({ok:true,requestId:id});expect(withNativeErasureRequest).not.toHaveBeenCalled();expect(query.mock.calls.every(([sql])=>!sql.includes('INSERT'))).toBe(true)
 })
 it('returns not-requested for no marker without creating one; no verified cookie means sign-in-required',async()=>{
  vi.stubEnv('CRANKDOC_GCP_ERASURE_REQUESTS_ENABLED','true')
  vi.mocked(withNativeErasureStatus).mockResolvedValueOnce({requestId:null});expect(await requestNativeErasure(request({csrf,action:'retry'}))).toEqual({ok:false,code:'not-requested'})
  vi.mocked(withNativeErasureStatus).mockResolvedValueOnce(null);expect(await requestNativeErasure(request({csrf,action:'retry'}))).toEqual({ok:false,code:'sign-in-required'})
  expect(withNativeErasureRequest).not.toHaveBeenCalled()
 })
 it('rejects forged target/reference on retry',async()=>{
  vi.stubEnv('CRANKDOC_GCP_ERASURE_REQUESTS_ENABLED','true')
  expect(await requestNativeErasure(request({csrf,action:'retry',requestId:id}))).toEqual({ok:false,code:'invalid'})
  expect(await requestNativeErasure(request({csrf,action:'retry',uid:'synthetic-B'}))).toEqual({ok:false,code:'invalid'})
 })
})
