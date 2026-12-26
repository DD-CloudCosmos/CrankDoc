import {describe,expect,it,vi} from 'vitest'
import {canonicalReceipt,ensureReceipt,verifyReceipt,parseReceipt,type LedgerObjectStore} from './ledger'
const request={requestId:'11111111-1111-4111-8111-111111111111',uid:'synthetic-A',requestedAt:'2026-12-25T10:00:00.000Z'}
const project='crankdoc-staging-20261224'
function fixture(){let bytes:Buffer|null=null;let generation='1';const store:LedgerObjectStore={create:vi.fn(async(_path,b)=>{if(bytes)return false;bytes=Buffer.from(b);return true}),read:vi.fn(async(_path,g)=>{if(!bytes||g&&g!==generation)throw Error('missing generation');return {bytes:Buffer.from(bytes),generation}})};return{store,change:(b:Buffer,g='1')=>{bytes=b;generation=g}}}
describe('append-only synthetic suppression ledger',()=>{
 it('creates only once, reads back exact canonical bytes and accepts a matching retry',async()=>{
  const {store}=fixture();const p=await ensureReceipt(store,project,request);expect(p.generation).toBe('1');expect(await ensureReceipt(store,project,request)).toEqual(p)
  const [path,bytes]=vi.mocked(store.create).mock.calls[0];expect(path).toBe(`requests/${request.requestId}.json`);expect(bytes).toEqual(canonicalReceipt(project,request));await verifyReceipt(store,project,request,p)
 })
 it('rejects conflicting content or unexpected generation instead of overwriting/recreating',async()=>{
  const f=fixture();const p=await ensureReceipt(f.store,project,request);f.change(canonicalReceipt(project,{...request,uid:'synthetic-B'}));await expect(ensureReceipt(f.store,project,request)).rejects.toThrow();await expect(verifyReceipt(f.store,project,request,p)).rejects.toThrow()
  f.change(canonicalReceipt(project,request),'2');await expect(verifyReceipt(f.store,project,request,p)).rejects.toThrow()
 })
 it('restore accepts only canonical exact-project records with matching object name',()=>{
  const bytes=canonicalReceipt(project,request);expect(parseReceipt(project,`requests/${request.requestId}.json`,bytes)).toEqual(request)
  expect(()=>parseReceipt('crankdoc-staging-other',`requests/${request.requestId}.json`,bytes)).toThrow()
  expect(()=>parseReceipt(project,'requests/other.json',bytes)).toThrow()
  expect(()=>parseReceipt(project,`requests/${request.requestId}.json`,Buffer.from(JSON.stringify({...JSON.parse(bytes.toString()),email:'private@example.test'})))).toThrow()
 })
})

import {GcsLedgerStore} from './ledger'
import {createHash} from 'node:crypto'
import type {Storage} from '@google-cloud/storage'
describe('GCS receipt adapter with synthetic bucket',()=>{
 it('uses a create-only generation precondition and pinned checksum read, never overwrite',async()=>{
  const bytes=canonicalReceipt(project,request),path=`requests/${request.requestId}.json`
  const save=vi.fn().mockResolvedValue(undefined),getMetadata=vi.fn().mockResolvedValue([{generation:'12',size:String(bytes.length),contentType:'application/json',metadata:{sha256:createHash('sha256').update(bytes).digest('hex')}}]),download=vi.fn().mockResolvedValue([bytes])
  const file=vi.fn().mockReturnValue({save,getMetadata,download})
  const store=new GcsLedgerStore({file} as unknown as ReturnType<Storage['bucket']>)
  expect(await store.create(path,bytes)).toBe(true);expect(save.mock.calls[0][1].preconditionOpts).toEqual({ifGenerationMatch:0})
  save.mockRejectedValueOnce({code:412});expect(await store.create(path,bytes)).toBe(false)
  expect(await store.read(path,'12')).toEqual({bytes,generation:'12'});expect(file).toHaveBeenCalledWith(path,{generation:'12'})
  await expect(store.read(path,'13')).rejects.toThrow();await expect(store.create('../other',bytes)).rejects.toThrow()
 })
 it('does not interpret a storage outage as an existing receipt',async()=>{
  const store=new GcsLedgerStore({file:()=>({save:vi.fn().mockRejectedValue({code:503})})} as unknown as ReturnType<Storage['bucket']>)
  await expect(store.create(`requests/${request.requestId}.json`,canonicalReceipt(project,request))).rejects.toThrow()
 })
})

it('production canonical receipts are project-separated from staging receipts',()=>{
 const prod='crankdoc-production-20261224',path=`requests/${request.requestId}.json`
 const bytes=canonicalReceipt(prod,request)
 expect(parseReceipt(prod,path,bytes)).toEqual(request)
 expect(()=>parseReceipt(project,path,bytes)).toThrow()
 expect(()=>parseReceipt(prod,path,canonicalReceipt(project,request))).toThrow()
 expect(()=>canonicalReceipt('crankdoc-production-other',request)).toThrow()
})
