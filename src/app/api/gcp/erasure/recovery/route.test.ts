// @vitest-environment node
import {beforeEach,describe,expect,it,vi} from 'vitest'
import {POST} from './route'
const {getErasureRecoveryConfig,withNativeErasureStatusByIdToken,confirmDurableReceipt,query,completionCodeForReceipt}=vi.hoisted(()=>({getErasureRecoveryConfig:vi.fn(),withNativeErasureStatusByIdToken:vi.fn(),confirmDurableReceipt:vi.fn(),query:vi.fn(),completionCodeForReceipt:vi.fn()}))
vi.mock('@/lib/gcp/erasure-intake-config',()=>({getErasureRecoveryConfig}))
vi.mock('@/lib/gcp/cloud-sql',()=>({withNativeErasureStatusByIdToken}))
vi.mock('@/lib/gcp/erasure-receipt-client',()=>({confirmDurableReceipt}))
vi.mock('@/lib/gcp/erasure-completion',()=>({completionCodeForReceipt}))
vi.mock('next/headers',()=>({cookies:async()=>({get:(name:string)=>name.includes('csrf')?{value:'A'.repeat(43)}:undefined})}))
const config={origin:'https://staging.example.test',projectId:'crankdoc-staging-20261224',receiptOrigin:'https://crankdoc-erasure-receipt-123456789012.europe-west1.run.app',supportEmail:'support@example.test'},id='11111111-1111-4111-8111-111111111111',csrf='A'.repeat(43)
const req=(body:unknown={csrf,idToken:'synthetic-fresh-id-token'},origin=config.origin)=>new Request(config.origin+'/api/gcp/erasure/recovery',{method:'POST',headers:{origin,'content-type':'application/json'},body:JSON.stringify(body)})
beforeEach(()=>{vi.clearAllMocks();getErasureRecoveryConfig.mockReturnValue(config);withNativeErasureStatusByIdToken.mockImplementation(async(_token,work)=>work({query},'synthetic-A'));query.mockResolvedValue({rows:[{request_id:id}]});confirmDurableReceipt.mockResolvedValue(undefined);completionCodeForReceipt.mockReturnValue(undefined)})
describe('receipt-only recovery from lost cookie',()=>{
 it('defaults off without identity or receipt action',async()=>{getErasureRecoveryConfig.mockReturnValue(null);expect((await POST(req())).status).toBe(404);expect(withNativeErasureStatusByIdToken).not.toHaveBeenCalled();expect(confirmDurableReceipt).not.toHaveBeenCalled()});
 it('requires exact Origin, bounded JSON, CSRF, verified-token schema and no target fields',async()=>{for(const r of [req({csrf,idToken:'synthetic'},'https://other.example.test'),req({csrf:'B'.repeat(43),idToken:'synthetic'}),req({csrf,idToken:'synthetic',uid:'synthetic-B'}),req({csrf,idToken:'synthetic',requestId:id}),req({csrf,idToken:'x'.repeat(20001)}),req({csrf,idToken:''})])expect([400,403,413]).toContain((await POST(r)).status);expect(withNativeErasureStatusByIdToken).not.toHaveBeenCalled()});
 it('uses only fresh verified identity and returns existing durable receipt without issuing a session',async()=>{const r=await POST(req());expect(r.status).toBe(202);expect(await r.json()).toEqual({ok:true,status:'durably-received',requestId:id});expect(query).toHaveBeenCalledWith('SELECT request_id FROM public.account_erasure_requests WHERE identity_uid=$1',['synthetic-A']);expect(confirmDurableReceipt).toHaveBeenCalledWith(config,id);expect(r.headers.get('set-cookie')).toBeNull();expect(r.headers.get('cache-control')).toBe('private, no-store')});
 it('cannot create a request for no marker or verify a rejected fresh token',async()=>{query.mockResolvedValueOnce({rows:[]});expect((await POST(req())).status).toBe(404);withNativeErasureStatusByIdToken.mockResolvedValueOnce(null);expect((await POST(req())).status).toBe(401);expect(confirmDurableReceipt).not.toHaveBeenCalled()});
 it('returns pending, not durable confirmation, on receipt service outage',async()=>{confirmDurableReceipt.mockRejectedValueOnce(Error('private'));const r=await POST(req());expect(r.status).toBe(503);expect(await r.json()).toEqual({ok:false,status:'pending-durable-confirmation',requestId:id})});
});

it('issues separate completion proof only after durable authenticated receipt; never on failed confirmation',async()=>{
 completionCodeForReceipt.mockReturnValue('synthetic-completion-proof')
 confirmDurableReceipt.mockRejectedValueOnce(Error('receipt unavailable'))
 const pending=await POST(req());expect(pending.status).toBe(503);expect((await pending.json()).completionCode).toBeUndefined();expect(completionCodeForReceipt).not.toHaveBeenCalled()
 const done=await POST(req());expect(done.status).toBe(202);expect((await done.json()).completionCode).toBe('synthetic-completion-proof');expect(completionCodeForReceipt).toHaveBeenCalledWith(config,id)
})
