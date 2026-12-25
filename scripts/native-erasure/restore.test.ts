import {describe,expect,it,vi} from 'vitest'
import {replaySuppression} from './restore'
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
