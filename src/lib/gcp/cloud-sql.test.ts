// @vitest-environment node
import { afterEach,beforeEach,describe,expect,it,vi } from 'vitest'
import { withWorkspace,withNativeSessionAdmission,withNativeErasureRequest,withNativeErasureStatus,withNativeErasureStatusByIdToken,readNativeErasureCompletion } from './cloud-sql'
const {getNativeIdentity,getFreshNativeTokenIdentity,getErasureRecoveryConfig,inNativeTransaction,query,getErasureCompletionConfig,verifyCompletionCode}=vi.hoisted(()=>({getNativeIdentity:vi.fn(),getFreshNativeTokenIdentity:vi.fn(),getErasureRecoveryConfig:vi.fn(),inNativeTransaction:vi.fn(),query:vi.fn(),getErasureCompletionConfig:vi.fn(),verifyCompletionCode:vi.fn()}))
vi.mock('./firebase-admin',()=>({getNativeIdentity,getFreshNativeTokenIdentity}))
vi.mock('./erasure-intake-config',()=>({getErasureRecoveryConfig}))
vi.mock('./sql-transaction',()=>({inNativeTransaction}))
vi.mock('./erasure-completion',()=>({getErasureCompletionConfig,verifyCompletionCode}))
vi.mock('@google-cloud/cloud-sql-connector',()=>({Connector:class{getOptions(){return {}} close(){}},IpAddressTypes:{PRIVATE:'PRIVATE'},AuthTypes:{IAM:'IAM'}}))
vi.mock('pg',()=>({Pool:class{on(){}}}))
const owner={uid:'synthetic-A',email:'rider@example.test',provider:'google.com'}
const ownerId='11111111-1111-4111-8111-111111111111'
beforeEach(()=>{
  vi.clearAllMocks();vi.unstubAllEnvs()
  for(const [k,v] of Object.entries({CRANKDOC_GCP_WORKLOAD:'public',CRANKDOC_GCP_DATABASE_ENABLED:'true',CRANKDOC_GCP_PROJECT_ID:'crankdoc-staging',CRANKDOC_CLOUD_SQL_INSTANCE:'crankdoc-staging:europe-west1:synthetic',CRANKDOC_CLOUD_SQL_DATABASE:'crankdoc',CRANKDOC_CLOUD_SQL_IAM_USER:'synthetic'}))vi.stubEnv(k,v)
  getNativeIdentity.mockResolvedValue(owner)
  inNativeTransaction.mockImplementation(async(_pool,_role,_uid,work)=>work({query}))
  query.mockImplementation(async(sql:string)=>({rows:sql.includes('AS suppressed')?[{suppressed:false}]:sql.includes('crankdoc_current_owner')?[{id:ownerId}]:[]}))
})
afterEach(()=>vi.unstubAllEnvs())
describe('native account suppression boundary',()=>{
  it('checks suppression before creating owner mapping or accessing workspace',async()=>{
    const work=vi.fn().mockResolvedValue('ok')
    expect(await withWorkspace(null,work)).toBe('ok')
    expect(query.mock.calls[0][0]).toContain('account_erasure_requests')
    expect(query.mock.calls[1][0]).toContain('INSERT INTO public.app_users')
    expect(work).toHaveBeenCalledWith({query},ownerId)
  })
  it('fails closed without mapping/read/write if suppression present or unreadable',async()=>{
    for(const result of [{rows:[{suppressed:true}]},{rows:[]}] ){
      query.mockReset();query.mockResolvedValue(result);const work=vi.fn()
      await expect(withWorkspace(null,work)).rejects.toThrow()
      expect(query).toHaveBeenCalledOnce();expect(work).not.toHaveBeenCalled()
    }
  })
  it('checks the same verified UID before session issuance, without creating an owner',async()=>{
    const issue=vi.fn().mockResolvedValue('synthetic-cookie')
    expect(await withNativeSessionAdmission(owner,issue)).toBe('synthetic-cookie')
    expect(inNativeTransaction.mock.calls[0].slice(1,3)).toEqual(['workspace',owner.uid])
    expect(query).toHaveBeenCalledOnce();expect(issue).toHaveBeenCalledOnce()
    query.mockResolvedValue({rows:[{suppressed:true}]});issue.mockClear()
    await expect(withNativeSessionAdmission(owner,issue)).rejects.toThrow()
    expect(issue).not.toHaveBeenCalled()
  })
  it('does not open a request transaction while the internal feature is disabled',async()=>{
    await expect(withNativeErasureRequest(vi.fn())).rejects.toThrow()
    expect(getNativeIdentity).not.toHaveBeenCalled();expect(inNativeTransaction).not.toHaveBeenCalled()
  })
  it('status retries verify existing cookie without freshness and use separate read-only role',async()=>{
    vi.stubEnv('CRANKDOC_GCP_ERASURE_REQUESTS_ENABLED','true')
    const work=vi.fn().mockResolvedValue('existing-reference')
    expect(await withNativeErasureStatus(work)).toBe('existing-reference')
    expect(getNativeIdentity).toHaveBeenCalledWith()
    expect(inNativeTransaction.mock.calls[0].slice(1,3)).toEqual(['erasureStatus',owner.uid])
    expect(work).toHaveBeenCalledWith({query},owner.uid)
    getNativeIdentity.mockResolvedValueOnce(null);expect(await withNativeErasureStatus(work)).toBeNull()
    expect(inNativeTransaction).toHaveBeenCalledOnce()
  })
  it('requires fresh cookie verification, derives UID server-side and never maps an owner',async()=>{
    vi.stubEnv('CRANKDOC_GCP_ERASURE_REQUESTS_ENABLED','true')
    getNativeIdentity.mockResolvedValueOnce(null)
    expect(await withNativeErasureRequest(vi.fn())).toBeNull();expect(getNativeIdentity).toHaveBeenCalledWith(true)
    expect(inNativeTransaction).not.toHaveBeenCalled()
    const work=vi.fn().mockResolvedValue('internal-receipt')
    expect(await withNativeErasureRequest(work)).toBe('internal-receipt')
    expect(inNativeTransaction.mock.calls[0].slice(1,3)).toEqual(['erasureRequest',owner.uid])
    expect(work).toHaveBeenCalledWith({query},owner.uid);expect(query).not.toHaveBeenCalled()
  })
})

describe('lost-cookie receipt recovery database scope',()=>{
 it('fails closed until separately gated',async()=>{getErasureRecoveryConfig.mockReturnValue(null);await expect(withNativeErasureStatusByIdToken('synthetic-token',vi.fn())).rejects.toThrow();expect(getFreshNativeTokenIdentity).not.toHaveBeenCalled();expect(inNativeTransaction).not.toHaveBeenCalled()});
 it('uses only status role and verified token UID, never cookie identity or writes',async()=>{getErasureRecoveryConfig.mockReturnValue({});getFreshNativeTokenIdentity.mockResolvedValue(owner);const work=vi.fn().mockResolvedValue('receipt');expect(await withNativeErasureStatusByIdToken('synthetic-token',work)).toBe('receipt');expect(getFreshNativeTokenIdentity).toHaveBeenCalledWith('synthetic-token');expect(getNativeIdentity).not.toHaveBeenCalled();expect(inNativeTransaction.mock.calls[0].slice(1,3)).toEqual(['erasureStatus',owner.uid]);expect(query).not.toHaveBeenCalled();getFreshNativeTokenIdentity.mockResolvedValueOnce(null);expect(await withNativeErasureStatusByIdToken('invalid',work)).toBeNull();expect(inNativeTransaction).toHaveBeenCalledOnce()});
})

describe('identity-independent signed completion read',()=>{
 it('fails before connecting for invalid/unavailable proof and never checks provider identity',async()=>{
  getErasureCompletionConfig.mockReturnValueOnce(null)
  expect(await readNativeErasureCompletion('code')).toBeNull()
  getErasureCompletionConfig.mockReturnValue({});verifyCompletionCode.mockReturnValue(null)
  expect(await readNativeErasureCompletion('forged')).toBeNull()
  expect(inNativeTransaction).not.toHaveBeenCalled();expect(getNativeIdentity).not.toHaveBeenCalled();expect(getFreshNativeTokenIdentity).not.toHaveBeenCalled()
 })
 it('queries only exact HMAC-verified UUID and returns complete only for phase 5',async()=>{
  getErasureCompletionConfig.mockReturnValue({});verifyCompletionCode.mockReturnValue(ownerId)
  for(const [phase,expected] of [[1,'pending'],[2,'pending'],[3,'pending'],[4,'pending'],[5,'complete'],[0,null],[6,null]] as const){
   query.mockResolvedValueOnce({rows:[{phase}]});expect(await readNativeErasureCompletion('synthetic')).toBe(expected)
   expect(inNativeTransaction.mock.calls.at(-1)?.slice(1,3)).toEqual(['erasureCompletion',ownerId])
   expect(query).toHaveBeenLastCalledWith('SELECT phase FROM public.account_erasure_progress WHERE request_id=$1',[ownerId])
  }
  query.mockResolvedValueOnce({rows:[]});expect(await readNativeErasureCompletion('synthetic')).toBeNull()
  expect(getNativeIdentity).not.toHaveBeenCalled()
 })
})
