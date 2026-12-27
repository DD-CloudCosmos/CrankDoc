import {describe,expect,it,vi} from 'vitest'
import {replaySuppression,cleanupRestoredWorkspace,restoreManifest} from './restore'
import type {ErasureRequest} from './workflow'
const a={requestId:'11111111-1111-4111-8111-111111111111',uid:'synthetic-A',requestedAt:'2026-12-25T10:00:00.000Z'}
const b={...a,requestId:'22222222-2222-4222-8222-222222222222',uid:'synthetic-B'}
async function* records(...requests:ErasureRequest[]){for(const request of requests)yield request}
describe('restore suppression replay',()=>{
 it('validates complete set before marker writes and returns count only',async()=>{
  const suppress=vi.fn().mockResolvedValue(undefined)
  expect(await replaySuppression(records(a,b),suppress)).toEqual({markersVerified:2});expect(suppress.mock.calls).toEqual([[a],[b]])
 })
 it('rejects duplicate UID, duplicate request ID or malformed receipt before any writes',async()=>{
  for(const conflict of [{...b,uid:a.uid},{...b,requestId:a.requestId},{...b,requestedAt:'invalid'}]){const suppress=vi.fn();await expect(replaySuppression(records(a,conflict),suppress)).rejects.toThrow();expect(suppress).not.toHaveBeenCalled()}
 })
 it('stops on listing or marker conflict; retry never grants reopening permission',async()=>{
  const suppress=vi.fn();async function* broken(){yield a;throw Error('listing incomplete')}
  await expect(replaySuppression(broken(),suppress)).rejects.toThrow();expect(suppress).not.toHaveBeenCalled()
  suppress.mockResolvedValueOnce(undefined).mockRejectedValueOnce(Error('conflict'));await expect(replaySuppression(records(a,b),suppress)).rejects.toThrow()
 })
})

const evidenceA={request:a,proof:{generation:'1',sha256:'a'.repeat(64)}}
const evidenceB={request:b,proof:{generation:'2',sha256:'b'.repeat(64)}}
async function* evidence(...items:typeof evidenceA[]){yield* items}
describe('isolated restored-owner cleanup',()=>{
 it('requires an independently approved whole manifest; validates all marker matches before any physical cascade',async()=>{
  const approved=restoreManifest([evidenceA,evidenceB])
  const calls:string[]=[]
  const check=vi.fn(async (r:ErasureRequest)=>{calls.push('check:'+r.uid)})
  const remove=vi.fn(async (r:ErasureRequest)=>{calls.push('remove:'+r.uid)})
  expect(await cleanupRestoredWorkspace(evidence(evidenceB,evidenceA),approved,check,remove)).toEqual({markersVerified:2,workspacesScrubbed:2,trafficMayReopen:false})
  expect(calls.slice(0,2).every(x=>x.startsWith('check:'))).toBe(true)
  expect(remove).toHaveBeenCalledTimes(2)
 })
 it('refuses truncated, substituted, repeated, changed proof or conflicting marker sets before cascade',async()=>{
  const approved=restoreManifest([evidenceA,evidenceB])
  const check=vi.fn(),remove=vi.fn()
  for(const rows of [[evidenceA],[evidenceA,evidenceA],[evidenceA,{...evidenceB,request:{...b,uid:'wrong'}}],[evidenceA,{...evidenceB,proof:{...evidenceB.proof,generation:'3'}}]]) {
   await expect(cleanupRestoredWorkspace(evidence(...rows),approved,check,remove)).rejects.toThrow()
  }
  expect(check).not.toHaveBeenCalled();expect(remove).not.toHaveBeenCalled()
  check.mockResolvedValueOnce(undefined).mockRejectedValueOnce(Error('marker mismatch'))
  await expect(cleanupRestoredWorkspace(evidence(evidenceA,evidenceB),approved,check,remove)).rejects.toThrow()
  expect(remove).not.toHaveBeenCalled()
  await expect(cleanupRestoredWorkspace(evidence(evidenceA,evidenceB),{...approved,sha256:'bad'},check,remove)).rejects.toThrow()
  expect(remove).not.toHaveBeenCalled()
 })
 it('propagates failure and never reports traffic reopen or completeness after a partial cascade',async()=>{
  const check=vi.fn().mockResolvedValue(undefined),remove=vi.fn().mockResolvedValueOnce(undefined).mockRejectedValueOnce(Error('cascade unavailable'))
  await expect(cleanupRestoredWorkspace(evidence(evidenceA,evidenceB),restoreManifest([evidenceA,evidenceB]),check,remove)).rejects.toThrow()
 })
})
