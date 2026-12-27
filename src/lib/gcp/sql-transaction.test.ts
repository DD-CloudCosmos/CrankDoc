import { describe,it,expect,vi } from 'vitest'
import { inNativeTransaction, type NativeConnection } from './sql-transaction'
const fixture=()=>{const query=vi.fn().mockResolvedValue({rows:[]}),release=vi.fn();return {pool:{connect:vi.fn().mockResolvedValue({query,release})} as unknown as NativeConnection,query,release}}
describe('native SQL transaction isolation',()=>{
 it('sets only static role and parameterized verified Firebase UID transaction-locally',async()=>{
   const {pool,query,release}=fixture()
   expect(await inNativeTransaction(pool,'workspace',"' OR 1=1 --",async()=>42)).toBe(42)
   expect(query.mock.calls).toEqual([
     ['BEGIN ISOLATION LEVEL READ COMMITTED'],['SET LOCAL ROLE crankdoc_workspace'],["SET LOCAL statement_timeout = '10s'"],["SET LOCAL lock_timeout = '3s'"],["SET LOCAL idle_in_transaction_session_timeout = '15s'"],["SELECT set_config('crankdoc.identity_uid',$1,true)",["' OR 1=1 --"]],["SELECT pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended($1, 20261225::bigint))",["' OR 1=1 --"]],['COMMIT']
   ])
   expect(release).toHaveBeenCalledWith(false)
 })
 it('uses the same keyed transaction lock for the restricted erasure-request role',async()=>{
   const {pool,query}=fixture()
   await inNativeTransaction(pool,'erasureRequest','synthetic-A',async()=>{})
   expect(query).toHaveBeenNthCalledWith(2,'SET LOCAL ROLE crankdoc_erasure_request')
   expect(query).toHaveBeenCalledWith("SELECT pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended($1, 20261225::bigint))",['synthetic-A'])
 })
 it('uses a read-only READ COMMITTED transaction for an existing receipt lookup',async()=>{
   const {pool,query}=fixture();await inNativeTransaction(pool,'erasureStatus','synthetic-A',async()=>{})
   expect(query).toHaveBeenNthCalledWith(1,'BEGIN ISOLATION LEVEL READ COMMITTED READ ONLY')
   expect(query).toHaveBeenNthCalledWith(2,'SET LOCAL ROLE crankdoc_erasure_status')
   expect(query).toHaveBeenCalledWith('SELECT pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended($1, 20261225::bigint))',['synthetic-A'])
 })
 it('never runs the callback if the UID lock fails',async()=>{
   const {pool,query}=fixture(),work=vi.fn()
   query.mockImplementation(async(sql:string)=>{if(sql.includes('pg_advisory_xact_lock'))throw Error('lock timeout');return {rows:[]}})
   await expect(inNativeTransaction(pool,'workspace','synthetic-A',work)).rejects.toThrow('lock timeout')
   expect(work).not.toHaveBeenCalled();expect(query).toHaveBeenLastCalledWith('ROLLBACK')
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

it('completion uses exact UUID parameter in read-only scope without identity lookup or lock',async()=>{
 const {pool,query}=fixture(),id='11111111-1111-4111-8111-111111111111'
 await expect(inNativeTransaction(pool,'erasureCompletion','arbitrary-uid',async()=>{})).rejects.toThrow('scope')
 expect(pool.connect).not.toHaveBeenCalled()
 await inNativeTransaction(pool,'erasureCompletion',id,async()=>{})
 expect(query.mock.calls).toEqual([['BEGIN ISOLATION LEVEL READ COMMITTED READ ONLY'],['SET LOCAL ROLE crankdoc_erasure_completion_read'],["SET LOCAL statement_timeout = '10s'"],["SELECT set_config('crankdoc.erasure_request_id',$1,true)",[id]],['COMMIT']])
})
