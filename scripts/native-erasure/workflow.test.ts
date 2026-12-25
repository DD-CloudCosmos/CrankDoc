import {describe,expect,it,vi} from 'vitest'
import {processErasure,type ErasureState,type ErasureRepository,type Ledger,type IdentityProvider} from './workflow'
const requestId='11111111-1111-4111-8111-111111111111'
const uid='synthetic-owner-A'
const requestedAt='2026-12-25T10:00:00.000Z'
const createdAt='2026-12-24T10:00:00.000Z'
const proof={generation:'123',sha256:'a'.repeat(64)}
function fixture(){
 let state:ErasureState={requestId,uid,requestedAt,phase:1,receipt:proof,identity:null}
 let user:{disabled:boolean;createdAt:string}|null={disabled:false,createdAt}
 let workspace=true,stored=true
 const events:string[]=[]
 const repo:ErasureRepository={
  load:vi.fn(async()=>structuredClone(state)),
  recordIdentityBlocked:vi.fn(async(identity)=>{events.push('recordBlocked');state={...state,phase:2,identity}}),
  eraseWorkspace:vi.fn(async()=>{events.push('eraseWorkspace');workspace=false;state={...state,phase:3}}),
  assertWorkspaceAbsent:vi.fn(async()=>{if(workspace)throw Error('workspace remains')}),
  recordIdentityDelete:vi.fn(async()=>{events.push('recordDeleted');state={...state,phase:4}}),
  recordVerifiedAbsent:vi.fn(async()=>{events.push('complete');state={...state,phase:5}}),
 }
 const ledger:Ledger={ensure:vi.fn(async()=>{events.push('receipt');stored=true;return proof}),verify:vi.fn(async(_request,p)=>{events.push('verifyReceipt');if(!stored||p.sha256!==proof.sha256||p.generation!==proof.generation)throw Error('missing receipt')})}
 const provider:IdentityProvider={get:vi.fn(async()=>user?{...user}:null),disable:vi.fn(async()=>{events.push('disable');if(!user)throw Error('unexpected identity disappearance');user.disabled=true}),revoke:vi.fn(async()=>{events.push('revoke');if(!user?.disabled)throw Error('not disabled')}),delete:vi.fn(async()=>{events.push('deleteIdentity');user=null})}
 return {repo,ledger,provider,events,read:()=>({state,workspace,user}),setUser:(value:typeof user)=>{user=value},dropReceipt:()=>{stored=false},unconfirmed:()=>{state={...state,phase:0,receipt:null};stored=false},run:()=>processErasure(requestId,repo,ledger,provider)}
}
describe('erasure worker synthetic state machine',()=>{
 it('durably confirms receipt, blocks/revokes identity, deletes workspace, deletes identity then verifies absence',async()=>{
  const f=fixture();expect(await f.run()).toEqual({requestId,phase:5})
  expect(f.events.filter(x=>x!=='verifyReceipt')).toEqual(['disable','revoke','recordBlocked','eraseWorkspace','deleteIdentity','recordDeleted','complete'])
  expect(f.read()).toMatchObject({workspace:false,user:null,state:{phase:5}})
  for(const name of ['get','disable','revoke','delete'] as const)for(const call of vi.mocked(f.provider[name]).mock.calls)expect(call[0]).toBe(uid)
  const before=f.events.filter(x=>x==='deleteIdentity').length;await f.run();expect(f.events.filter(x=>x==='deleteIdentity').length).toBe(before)
 })
 it('does not make provider or workspace changes before receipt is durable',async()=>{
  const f=fixture();f.unconfirmed()
  await expect(f.run()).rejects.toThrow();expect(f.provider.disable).not.toHaveBeenCalled();expect(f.repo.eraseWorkspace).not.toHaveBeenCalled();expect(f.read().state.phase).toBe(0)
 })
 it('retries safely after successful provider disable and failed revocation',async()=>{
  const f=fixture();vi.mocked(f.provider.revoke).mockRejectedValueOnce(Error('transient'))
  await expect(f.run()).rejects.toThrow();expect(f.read()).toMatchObject({state:{phase:1},workspace:true,user:{disabled:true}})
  expect(await f.run()).toEqual({requestId,phase:5})
 })
 it('retries after workspace or identity-delete recording failure without requesting a new identity target',async()=>{
  const f=fixture();vi.mocked(f.repo.eraseWorkspace).mockRejectedValueOnce(Error('rollback'))
  await expect(f.run()).rejects.toThrow();expect(f.read()).toMatchObject({state:{phase:2},workspace:true});expect(f.provider.delete).not.toHaveBeenCalled()
  vi.mocked(f.repo.recordIdentityDelete).mockRejectedValueOnce(Error('recording failed'))
  await expect(f.run()).rejects.toThrow();expect(f.read()).toMatchObject({state:{phase:3},workspace:false,user:null})
  expect(await f.run()).toEqual({requestId,phase:5});expect(f.provider.delete).toHaveBeenCalledOnce()
 })
 it('accepts explicit provider absence, but never a transient get failure as absence',async()=>{
  const f=fixture();vi.mocked(f.provider.get).mockRejectedValueOnce(Error('provider offline'))
  await expect(f.run()).rejects.toThrow();expect(f.repo.eraseWorkspace).not.toHaveBeenCalled()
  f.setUser(null);expect(await f.run()).toEqual({requestId,phase:5});expect(f.provider.disable).not.toHaveBeenCalled();expect(f.provider.delete).not.toHaveBeenCalled()
 })
 it('stops if UID has been reused or receipt changed/disappeared',async()=>{
  const f=fixture();f.setUser({disabled:false,createdAt:'2026-12-26T00:00:00.000Z'})
  await expect(f.run()).rejects.toThrow();expect(f.provider.disable).not.toHaveBeenCalled();expect(f.repo.eraseWorkspace).not.toHaveBeenCalled()
  const g=fixture();vi.mocked(g.repo.eraseWorkspace).mockRejectedValueOnce(Error('rollback'));await expect(g.run()).rejects.toThrow();g.dropReceipt();await expect(g.run()).rejects.toThrow();expect(g.provider.delete).not.toHaveBeenCalled()
 })
 it('does not complete if absence verification fails, and does not delete a reappearing later identity',async()=>{
  const f=fixture();vi.mocked(f.repo.recordVerifiedAbsent).mockRejectedValueOnce(Error('rollback'))
  await expect(f.run()).rejects.toThrow();expect(f.read().state.phase).toBe(4)
  f.setUser({disabled:false,createdAt:'2026-12-26T00:00:00.000Z'});await expect(f.run()).rejects.toThrow();expect(f.provider.delete).toHaveBeenCalledOnce()
 })
})
