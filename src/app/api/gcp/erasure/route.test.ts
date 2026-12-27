// @vitest-environment node
import {beforeEach,describe,expect,it,vi} from 'vitest'
import {POST} from './route'
const {getErasureIntakeConfig,requestNativeErasure,confirmDurableReceipt,completionCodeForReceipt}=vi.hoisted(()=>({getErasureIntakeConfig:vi.fn(),requestNativeErasure:vi.fn(),confirmDurableReceipt:vi.fn(),completionCodeForReceipt:vi.fn()}))
vi.mock('@/lib/gcp/erasure-intake-config',()=>({getErasureIntakeConfig}))
vi.mock('@/lib/gcp/erasure-request',()=>({requestNativeErasure}))
vi.mock('@/lib/gcp/erasure-receipt-client',()=>({confirmDurableReceipt}))
vi.mock('@/lib/gcp/erasure-completion',()=>({completionCodeForReceipt}))
const id='11111111-1111-4111-8111-111111111111', config={projectId:'crankdoc-staging-20261224',origin:'https://staging.example.test',receiptOrigin:'https://crankdoc-erasure-receipt-123456789012.europe-west1.run.app',supportEmail:'privacy@example.test'}
const req=()=>new Request('https://staging.example.test/api/gcp/erasure',{method:'POST',headers:{origin:config.origin,'content-type':'application/json'},body:JSON.stringify({csrf:'A'.repeat(43),confirm:'DELETE MY ACCOUNT'})})
beforeEach(()=>{vi.clearAllMocks();getErasureIntakeConfig.mockReturnValue(config);requestNativeErasure.mockResolvedValue({ok:true,requestId:id});confirmDurableReceipt.mockResolvedValue(undefined);completionCodeForReceipt.mockReturnValue(undefined)})
describe('gated durable owner request route',()=>{
 it('returns 404 and no side effects unless all intake gates configured',async()=>{getErasureIntakeConfig.mockReturnValueOnce(null);const r=await POST(req());expect(r.status).toBe(404);expect(requestNativeErasure).not.toHaveBeenCalled();expect(confirmDurableReceipt).not.toHaveBeenCalled()})
 it('acknowledges only after receipt service verifies exact own pending reference',async()=>{const r=await POST(req());expect(r.status).toBe(202);expect(await r.json()).toEqual({ok:true,status:'durably-received',requestId:id});expect(confirmDurableReceipt).toHaveBeenCalledWith(config,id);expect(r.headers.get('cache-control')).toBe('private, no-store');expect(r.headers.get('set-cookie')).toBeNull()})
 it('preserves pending reference without acknowledging success during private ledger outage, then retries',async()=>{confirmDurableReceipt.mockRejectedValueOnce(Error('private ledger details'));const first=await POST(req());expect(first.status).toBe(503);expect(await first.json()).toEqual({ok:false,status:'pending-durable-confirmation',requestId:id});const next=await POST(req());expect(next.status).toBe(202)})
 it('never invokes receipt writer for invalid or stale creation, unauthenticated retry, or missing marker',async()=>{for(const [code,status] of [['invalid',400],['reauthenticate',401],['sign-in-required',401],['not-requested',404],['unavailable',503]]){requestNativeErasure.mockResolvedValueOnce({ok:false,code});expect((await POST(req())).status).toBe(status)}expect(confirmDurableReceipt).not.toHaveBeenCalled()})
})

it('issues separate completion proof only after durable authenticated receipt; never on failed confirmation',async()=>{
 completionCodeForReceipt.mockReturnValue('synthetic-completion-proof')
 confirmDurableReceipt.mockRejectedValueOnce(Error('receipt unavailable'))
 const pending=await POST(req());expect(pending.status).toBe(503);expect((await pending.json()).completionCode).toBeUndefined();expect(completionCodeForReceipt).not.toHaveBeenCalled()
 const done=await POST(req());expect(done.status).toBe(202);expect((await done.json()).completionCode).toBe('synthetic-completion-proof');expect(completionCodeForReceipt).toHaveBeenCalledWith(config,id)
})
