// @vitest-environment node
import {beforeEach,describe,expect,it,vi} from 'vitest'
import {POST} from './route'
const {getErasureCompletionConfig,readNativeErasureCompletion}=vi.hoisted(()=>({getErasureCompletionConfig:vi.fn(),readNativeErasureCompletion:vi.fn()}))
vi.mock('@/lib/gcp/erasure-completion',()=>({getErasureCompletionConfig}))
vi.mock('@/lib/gcp/cloud-sql',()=>({readNativeErasureCompletion}))
const origin='https://crankdoc.com',code='cd1.11111111-1111-4111-8111-111111111111.1798300000.'+'A'.repeat(43)
const req=(body:unknown,host=origin,url=origin+'/api/gcp/erasure/completion')=>new Request(url,{method:'POST',headers:{origin:host,'content-type':'application/json'},body:JSON.stringify(body)})
beforeEach(()=>{vi.clearAllMocks();getErasureCompletionConfig.mockReturnValue({origin});readNativeErasureCompletion.mockResolvedValue('pending')})
describe('proof-only completion endpoint',()=>{
 it('disabled default; rejects origin, URL payload, UUID only, extra fields and oversized bodies before DB',async()=>{
  getErasureCompletionConfig.mockReturnValueOnce(null)
  expect((await POST(req({code}))).status).toBe(404)
  for(const r of [req({code},'https://other.example.test'),req({code},origin,origin+'/api/gcp/erasure/completion?code=leak'),req({code:'11111111-1111-4111-8111-111111111111'}),req({code,uid:'private'}),req({code:'x'.repeat(400)}),req({code:'wrong'}),req(null)])expect((await POST(r)).status).toBe(404)
  expect(readNativeErasureCompletion).not.toHaveBeenCalled()
 })
 it('returns generic pending/complete only, no cookies, identifiers or proof echo',async()=>{
  for(const status of ['pending','complete']){readNativeErasureCompletion.mockResolvedValueOnce(status);const response=await POST(req({code}));expect(response.status).toBe(200);expect(await response.json()).toEqual({ok:true,status});expect(response.headers.get('cache-control')).toBe('private, no-store');expect(response.headers.get('set-cookie')).toBeNull();expect(readNativeErasureCompletion).toHaveBeenLastCalledWith(code)}
 })
 it('invalid/expired or missing request state always looks unavailable; DB error is sanitized',async()=>{
  readNativeErasureCompletion.mockResolvedValueOnce(null)
  const missing=await POST(req({code}));expect(missing.status).toBe(404);expect(await missing.json()).toEqual({ok:false,code:'unavailable'})
  readNativeErasureCompletion.mockRejectedValueOnce(Error('private provider details'))
  const error=await POST(req({code}));expect(error.status).toBe(503);expect(await error.json()).toEqual({ok:false,code:'unavailable'})
 })
})
