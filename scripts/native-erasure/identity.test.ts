import {beforeEach,describe,expect,it,vi} from 'vitest'
import {workerIdentity} from './identity'
const {getUser,updateUser,revokeRefreshTokens,deleteUser}=vi.hoisted(()=>({getUser:vi.fn(),updateUser:vi.fn(),revokeRefreshTokens:vi.fn(),deleteUser:vi.fn()}))
vi.mock('firebase-admin/app',()=>({applicationDefault:()=>({}),initializeApp:(options:unknown)=>({options})}))
vi.mock('firebase-admin/auth',()=>({getAuth:()=>({getUser,updateUser,revokeRefreshTokens,deleteUser})}))
beforeEach(()=>vi.clearAllMocks())
describe('private identity adapter',()=>{
 it('only treats explicit provider user-not-found as absent, discards other user fields',async()=>{
  const identity=workerIdentity('crankdoc-staging-20261224')
  getUser.mockResolvedValueOnce({uid:'synthetic-A',email:'private@example.test',disabled:false,metadata:{creationTime:'2026-12-24T10:00:00Z'}})
  expect(await identity.get('synthetic-A')).toEqual({disabled:false,createdAt:'2026-12-24T10:00:00.000Z'})
  getUser.mockRejectedValueOnce({code:'auth/user-not-found'});expect(await identity.get('synthetic-A')).toBeNull()
  getUser.mockRejectedValueOnce({code:'auth/internal-error',message:'private'});await expect(identity.get('synthetic-A')).rejects.toThrow('Provider lookup unavailable')
 })
 it('never invokes provider functions for an unapproved production project',()=>{
  expect(()=>workerIdentity('crankdoc-production-20261224')).toThrow();expect(getUser).not.toHaveBeenCalled();expect(deleteUser).not.toHaveBeenCalled()
 })
 it('calls exact UID and fails safe on provider mutation errors',async()=>{
  const identity=workerIdentity('crankdoc-staging-20261224');updateUser.mockResolvedValue({uid:'synthetic-A',disabled:true});revokeRefreshTokens.mockResolvedValue(undefined);deleteUser.mockRejectedValueOnce({code:'auth/user-not-found'})
  await identity.disable('synthetic-A');await identity.revoke('synthetic-A');await identity.delete('synthetic-A')
  expect(updateUser).toHaveBeenCalledWith('synthetic-A',{disabled:true});expect(revokeRefreshTokens).toHaveBeenCalledWith('synthetic-A');expect(deleteUser).toHaveBeenCalledWith('synthetic-A')
  deleteUser.mockRejectedValueOnce({code:'auth/internal-error'});await expect(identity.delete('synthetic-A')).rejects.toThrow('Provider deletion unavailable')
 })
})
