import {describe,expect,it,vi} from 'vitest'
import type {PoolClient} from 'pg'
import {verifyUidLocks} from './uid-lock-smoke'
const fake=(results: {rows?: unknown[]; error?: Error}[])=>{
 const query=vi.fn(async (sql:string)=>{
  expect(sql).not.toMatch(/\b(?:INSERT|UPDATE|DELETE|TRUNCATE|DROP)\b/i);
  const next=results.shift(); if(next?.error)throw next.error;
  return {rows:next?.rows??[]}
 });return {query} as unknown as Pick<PoolClient,'query'>
}
const blank=()=>({rows:[{clean:true}]})
const result=(locked:boolean)=>({rows:[{locked}]})
const timeout=Object.assign(new Error('lock timeout'),{code:'55P03'})
describe('hosted staging advisory lock smoke',()=>{
 it('requires same-UID contention, independent UID progress, explicit timeout and rollback release',async()=>{
  const a=fake([{}, {}, {}, {}, {}, {},blank()]);
  const setup=[{}, {}, {}, {}];
  const b=fake([...setup,result(false),{},...setup,result(true),{},...setup,{error:timeout},{},...setup,result(true),{},blank()]);
  await expect(verifyUidLocks(a,b)).resolves.toEqual({sameUidBlocked:true,differentUidIndependent:true,lockTimeout:true,rollbackReleases:true,identityClean:true,persistentFixtures:0});
 });
 it('fails and rolls back both clients when the second UID incorrectly acquires the locked key',async()=>{
  const a=fake([{}, {}, {}, {}, {}, {}]); const b=fake([{}, {}, {}, {},result(true)]);
  await expect(verifyUidLocks(a,b)).rejects.toThrow('Same UID unexpectedly acquired lock');
  expect(a.query).toHaveBeenLastCalledWith('ROLLBACK');expect(b.query).toHaveBeenLastCalledWith('ROLLBACK');
 });
});
