import { describe,it,expect,vi } from 'vitest'
import { inNativeTransaction, type NativeConnection } from './sql-transaction'
const fixture=()=>{const query=vi.fn().mockResolvedValue({rows:[]}),release=vi.fn();return {pool:{connect:vi.fn().mockResolvedValue({query,release})} as unknown as NativeConnection,query,release}}
describe('native SQL transaction isolation',()=>{
 it('sets only static role and parameterized verified Firebase UID transaction-locally',async()=>{
   const {pool,query,release}=fixture()
   expect(await inNativeTransaction(pool,'workspace',"' OR 1=1 --",async()=>42)).toBe(42)
   expect(query.mock.calls).toEqual([
     ['BEGIN'],['SET LOCAL ROLE crankdoc_workspace'],["SET LOCAL statement_timeout = '10s'"],["SELECT set_config('crankdoc.identity_uid',$1,true)",["' OR 1=1 --"]],['COMMIT']
   ])
   expect(release).toHaveBeenCalledWith(false)
 })
 it('makes public catalogue and private admin read-only',async()=>{
   const {pool,query}=fixture()
   await inNativeTransaction(pool,'catalogue',null,async()=>{})
   expect(query).toHaveBeenNthCalledWith(1,'BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY')
   expect(query).toHaveBeenNthCalledWith(2,'SET LOCAL ROLE crankdoc_catalogue')
 })
 it('rejects absent workspace UID without opening a connection',async()=>{
  const {pool}=fixture(); await expect(inNativeTransaction(pool,'workspace',null,async()=>{})).rejects.toThrow('identity')
  expect(pool.connect).not.toHaveBeenCalled()
 })
 it('rolls back errors and drops a connection if rollback fails',async()=>{
  const {pool,query,release}=fixture()
  await expect(inNativeTransaction(pool,'workspace','owner',async()=>{throw new Error('database issue')})).rejects.toThrow()
  expect(query).toHaveBeenLastCalledWith('ROLLBACK')
  expect(release).toHaveBeenCalledWith(false)
  const failed=fixture();failed.query.mockImplementation(async(sql:string)=>{if(sql==='ROLLBACK')throw Error('connection lost');return {rows:[]}})
  await expect(inNativeTransaction(failed.pool,'workspace','owner',async()=>{throw Error('first error')})).rejects.toThrow()
  expect(failed.release).toHaveBeenCalledWith(true)
 })
})
