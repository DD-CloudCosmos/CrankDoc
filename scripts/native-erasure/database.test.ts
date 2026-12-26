// @vitest-environment node
import {readFileSync} from 'node:fs'
import {PGlite} from '@electric-sql/pglite'
import {describe,expect,it,vi} from 'vitest'
import type {Client} from 'pg'
import {ScopedErasureRepository,ScopedReceiptRepository,restoreMarker,restoreCleanupMarker,withExclusiveRequest} from './database'
import type {ErasureConfig} from './config'
import {processErasure,type ErasureRequest} from './workflow'
import {confirmReceipt} from './receipt-intake'
const A='11111111-1111-4111-8111-111111111111',B='22222222-2222-4222-8222-222222222222',R='33333333-3333-4333-8333-333333333333',time='2026-12-25T10:00:00.000Z'
const base={project:'crankdoc-staging-20261224',instance:'synthetic',database:'crankdoc' as const,user:'postgres',bucket:'synthetic'}
async function fixture(cleanup=false){
 const db=new PGlite()
 await db.exec(`CREATE ROLE crankdoc_workspace NOLOGIN NOBYPASSRLS;
 CREATE TABLE public.app_users(id uuid primary key default gen_random_uuid(),identity_uid text unique not null);
 ALTER TABLE public.app_users ENABLE ROW LEVEL SECURITY; ALTER TABLE public.app_users FORCE ROW LEVEL SECURITY;
 GRANT SELECT,INSERT(identity_uid) ON public.app_users TO crankdoc_workspace;
 CREATE POLICY identity_own_read ON public.app_users FOR SELECT TO crankdoc_workspace USING(identity_uid=nullif(current_setting('crankdoc.identity_uid',true),''));
 CREATE POLICY identity_own_create ON public.app_users FOR INSERT TO crankdoc_workspace WITH CHECK(identity_uid=nullif(current_setting('crankdoc.identity_uid',true),''));
 CREATE TABLE public.garage_bikes(id uuid primary key,owner_id uuid references public.app_users(id) ON DELETE CASCADE);
 CREATE TABLE public.synced_diagnostic_jobs(id uuid primary key,owner_id uuid references public.app_users(id) ON DELETE CASCADE);
 ALTER TABLE public.garage_bikes ENABLE ROW LEVEL SECURITY; ALTER TABLE public.garage_bikes FORCE ROW LEVEL SECURITY;
 ALTER TABLE public.synced_diagnostic_jobs ENABLE ROW LEVEL SECURITY; ALTER TABLE public.synced_diagnostic_jobs FORCE ROW LEVEL SECURITY;
 SET crankdoc.migration_target='gcp-staging';`)
 for(const name of ['06-native-erasure-foundation.sql','07-native-erasure-worker.sql','08-native-erasure-receipt-intake.sql'])await db.exec(readFileSync(new URL('../cloud-migration/sql/'+name,import.meta.url),'utf8').replace("current_database()<>'crankdoc'","current_database()<>'postgres'"))
 if(cleanup){await db.exec("SET crankdoc.migration_target='gcp-staging-restore-cleanup'");await db.exec(readFileSync(new URL('../cloud-migration/sql/09-native-restore-cleanup.sql',import.meta.url),'utf8').replace("current_database()<>'crankdoc'","current_database()<>'postgres'"))}
 await db.query('INSERT INTO public.app_users(id,identity_uid) VALUES($1,$2),($3,$4)',[A,'synthetic-A',B,'synthetic-B'])
 await db.query('INSERT INTO public.garage_bikes(id,owner_id) VALUES($1,$1),($2,$2)',[A,B]);await db.query('INSERT INTO public.synced_diagnostic_jobs(id,owner_id) VALUES($1,$1),($2,$2)',[A,B])
 await db.query("SELECT set_config('crankdoc.identity_uid',$1,false)",['synthetic-A'])
 await db.query('INSERT INTO public.account_erasure_requests(request_id,identity_uid,requested_at) VALUES($1,$2,$3)',[R,'synthetic-A',time])
 // Adapt only the database name for PGlite's isolated default, plus its affected
 // row-count property. Actual SQL, roles, RLS, stage checks and UID locks run.
 const bridge={query:async(sql:string,params?:unknown[])=>{const r=await db.query(sql.replace("current_database()='crankdoc'","current_database()='postgres'"),params);return {...r,rowCount:r.affectedRows??r.rows.length}}} as unknown as Pick<Client,'query'>
 return {db,bridge}
}
describe('real SQL worker repository and restore marker in isolated PostgreSQL',()=>{
 it('runs exact synthetic worker against RLS/constraints; completes only A cascade and preserves B',async()=>{
  const {db,bridge}=await fixture()
  try{
   const config:ErasureConfig={...base,role:'crankdoc_erasure_worker'}
   let user:{disabled:boolean;createdAt:string}|null={disabled:false,createdAt:'2026-12-24T10:00:00.000Z'}
   const ledger={ensure:vi.fn(async()=>({generation:'1',sha256:'a'.repeat(64)})),verify:vi.fn(async()=>{})}
   const provider={get:async()=>user?{...user}:null,disable:async()=>{if(user)user.disabled=true},revoke:async()=>{},delete:async()=>{user=null}}
   const receiptConfig:ErasureConfig={...base,role:'crankdoc_erasure_receipt_writer'}
   await withExclusiveRequest(bridge,R,()=>confirmReceipt(R,new ScopedReceiptRepository(bridge,receiptConfig,R),ledger))
   expect(await withExclusiveRequest(bridge,R,()=>processErasure(R,new ScopedErasureRepository(bridge,config,R),ledger,provider))).toEqual({requestId:R,phase:5})
   expect((await db.query('SELECT phase FROM public.account_erasure_progress WHERE request_id=$1',[R])).rows).toEqual([{phase:5}])
   expect((await db.query('SELECT owner_id FROM public.garage_bikes')).rows).toEqual([{owner_id:B}])
   expect((await db.query('SELECT owner_id FROM public.synced_diagnostic_jobs')).rows).toEqual([{owner_id:B}])
   expect((await db.query('SELECT identity_uid FROM public.account_erasure_requests')).rows).toEqual([{identity_uid:'synthetic-A'}])
  }finally{await db.close()}
 })
 it('receipt-only SQL adapter durably records phase1 and cannot mutate owner or provider progress',async()=>{
  const {db,bridge}=await fixture()
  try{
   const config:ErasureConfig={...base,role:'crankdoc_erasure_receipt_writer'},repo=new ScopedReceiptRepository(bridge,config,R)
   const ledger={ensure:vi.fn(async()=>({generation:'1',sha256:'a'.repeat(64)})),verify:vi.fn(async()=>{})}
   for(let i=0;i<2;i++)expect(await withExclusiveRequest(bridge,R,()=>confirmReceipt(R,repo,ledger))).toEqual({requestId:R,durable:true})
   expect(ledger.ensure).toHaveBeenCalledOnce();expect((await db.query('SELECT phase FROM public.account_erasure_progress WHERE request_id=$1',[R])).rows).toEqual([{phase:1}])
   expect((await db.query('SELECT count(*)::int AS n FROM public.app_users')).rows).toEqual([{n:2}])
   await db.exec('SET ROLE crankdoc_erasure_receipt_writer')
   await db.query("SELECT set_config('crankdoc.erasure_request_id',$1,false)",[R])
   await expect(db.query('SELECT provider_absent FROM public.account_erasure_progress')).rejects.toThrow(/permission denied/)
   await expect(db.query('DELETE FROM public.app_users')).rejects.toThrow(/permission denied/)
   expect((await db.query('UPDATE public.account_erasure_progress SET phase=2 WHERE request_id=$1',[R])).affectedRows).toBe(0)
   await db.exec('RESET ROLE; SET ROLE crankdoc_erasure_status; BEGIN ISOLATION LEVEL READ COMMITTED READ ONLY')
   await db.query("SELECT set_config('crankdoc.identity_uid',$1,true)",['synthetic-A'])
   await db.query('SELECT pg_advisory_xact_lock(hashtextextended($1,20261225::bigint))',['synthetic-A'])
   expect((await db.query('SELECT request_id FROM public.account_erasure_requests WHERE identity_uid=$1',['synthetic-A'])).rows).toEqual([{request_id:R}])
   await db.exec('ROLLBACK; RESET ROLE; SET ROLE crankdoc_erasure_status')
   await db.query("SELECT set_config('crankdoc.identity_uid',$1,false)",['synthetic-B'])
   expect((await db.query('SELECT request_id FROM public.account_erasure_requests')).rows).toEqual([])
   await expect(db.query('INSERT INTO public.account_erasure_requests(identity_uid) VALUES($1)',['synthetic-B'])).rejects.toThrow(/permission denied/)
   await db.exec('RESET ROLE')
  }finally{await db.close()}
 })
 it('restore is idempotent and fails on conflicting UID/receipt without deleting owners',async()=>{
  const {db,bridge}=await fixture()
  try{
   const config:ErasureConfig={...base,role:'crankdoc_erasure_restore'},request:ErasureRequest={requestId:'44444444-4444-4444-8444-444444444444',uid:'synthetic-C',requestedAt:time}
   await restoreMarker(bridge,config,request);await restoreMarker(bridge,config,request)
   await expect(restoreMarker(bridge,config,{...request,uid:'synthetic-B'})).rejects.toThrow('Restore suppression marker conflict')
   expect((await db.query('SELECT count(*)::int AS n FROM public.app_users')).rows).toEqual([{n:2}])
  }finally{await db.close()}
 })
})

describe('isolated restored-owner cleanup SQL boundary',()=>{
 it('physically removes only the exact replayed owner and both cascades; retry is harmless',async()=>{
  const {db,bridge}=await fixture(true)
  const config:ErasureConfig={...base,role:'crankdoc_erasure_restore_cleanup'}
  const request:ErasureRequest={requestId:R,uid:'synthetic-A',requestedAt:time}
  try{
   await expect(restoreCleanupMarker(bridge,config,{...request,uid:'synthetic-B'},true)).rejects.toThrow('marker mismatch')
   await expect(restoreCleanupMarker(bridge,config,{...request,requestedAt:'2026-12-24T10:00:00.000Z'},true)).rejects.toThrow('marker mismatch')
   await restoreCleanupMarker(bridge,config,request)
   expect((await db.query('SELECT count(*)::int AS n FROM public.app_users')).rows).toEqual([{n:2}])
   for(let i=0;i<2;i++)await restoreCleanupMarker(bridge,config,request,true)
   expect((await db.query('SELECT identity_uid FROM public.app_users')).rows).toEqual([{identity_uid:'synthetic-B'}])
   for(const table of ['garage_bikes','synced_diagnostic_jobs'])expect((await db.query('SELECT owner_id FROM public.'+table)).rows).toEqual([{owner_id:B}])
   expect((await db.query('SELECT request_id FROM public.account_erasure_requests')).rows).toEqual([{request_id:R}])
   expect((await db.query('SELECT count(*)::int AS n FROM public.account_erasure_progress')).rows).toEqual([{n:0}])
  }finally{await db.close()}
 })
 it('cleanup cannot invent a marker, change progress, inspect private content or delete unrelated owner',async()=>{
  const {db}=await fixture(true)
  try{
   await db.exec('SET ROLE crankdoc_erasure_restore_cleanup')
   await db.query("SELECT set_config('crankdoc.erasure_request_id',$1,false),set_config('crankdoc.identity_uid',$2,false)",[R,'synthetic-B'])
   expect((await db.query('DELETE FROM public.app_users WHERE identity_uid=$1',['synthetic-B'])).affectedRows).toBe(0)
   await expect(db.query('INSERT INTO public.account_erasure_requests(identity_uid) VALUES($1)',['synthetic-B'])).rejects.toThrow(/permission denied/)
   await expect(db.query('UPDATE public.account_erasure_progress SET phase=5')).rejects.toThrow(/permission denied/)
   await expect(db.query('SELECT * FROM public.garage_bikes')).rejects.toThrow(/permission denied/)
   await expect(db.query('SELECT * FROM public.synced_diagnostic_jobs')).rejects.toThrow(/permission denied/)
   await db.exec('RESET ROLE; SET ROLE crankdoc_erasure_restore')
   await expect(db.query('DELETE FROM public.app_users')).rejects.toThrow(/permission denied/)
   await db.exec('RESET ROLE')
   expect((await db.query('SELECT count(*)::int AS n FROM public.app_users')).rows).toEqual([{n:2}])
  }finally{await db.close()}
 })
})

it('cleanup migration refuses the primary guard and an unexpected owner cascade inventory',async()=>{
 const {db}=await fixture()
 const migration=readFileSync(new URL('../cloud-migration/sql/09-native-restore-cleanup.sql',import.meta.url),'utf8').replace("current_database()<>'crankdoc'","current_database()<>'postgres'")
 try{
  await expect(db.exec(migration)).rejects.toThrow('isolated restore cleanup guard')
  await db.exec("ROLLBACK; SET crankdoc.migration_target='gcp-staging-restore-cleanup'; ALTER TABLE public.garage_bikes DROP CONSTRAINT garage_bikes_owner_id_fkey")
  await expect(db.exec(migration)).rejects.toThrow('cascade inventory')
  await db.exec('ROLLBACK')
  expect((await db.query("SELECT count(*)::int AS n FROM pg_roles WHERE rolname='crankdoc_erasure_restore_cleanup'")).rows).toEqual([{n:0}])
 }finally{await db.close()}
})

it('production SQL grants remain closed unless the distinct release session guard is explicitly set',async()=>{
 const db=new PGlite()
 try{
  await db.exec(`CREATE ROLE crankdoc_workspace NOLOGIN NOBYPASSRLS;
   CREATE TABLE public.app_users(id uuid primary key default gen_random_uuid(),identity_uid text unique not null);
   ALTER TABLE public.app_users ENABLE ROW LEVEL SECURITY; ALTER TABLE public.app_users FORCE ROW LEVEL SECURITY;
   GRANT SELECT,INSERT(identity_uid) ON public.app_users TO crankdoc_workspace;
   CREATE POLICY identity_own_read ON public.app_users FOR SELECT TO crankdoc_workspace USING(identity_uid=nullif(current_setting('crankdoc.identity_uid',true),''));
   CREATE POLICY identity_own_create ON public.app_users FOR INSERT TO crankdoc_workspace WITH CHECK(identity_uid=nullif(current_setting('crankdoc.identity_uid',true),''));
   CREATE TABLE public.garage_bikes(id uuid primary key,owner_id uuid references public.app_users(id) ON DELETE CASCADE);
   CREATE TABLE public.synced_diagnostic_jobs(id uuid primary key,owner_id uuid references public.app_users(id) ON DELETE CASCADE);
   ALTER TABLE public.garage_bikes ENABLE ROW LEVEL SECURITY; ALTER TABLE public.garage_bikes FORCE ROW LEVEL SECURITY;
   ALTER TABLE public.synced_diagnostic_jobs ENABLE ROW LEVEL SECURITY; ALTER TABLE public.synced_diagnostic_jobs FORCE ROW LEVEL SECURITY; SET crankdoc.migration_target='gcp-production-approved';`)
  const migration=(name:string)=>readFileSync(new URL('../cloud-migration/sql/'+name,import.meta.url),'utf8').replace("current_database()<>'crankdoc'","current_database()<>'postgres'")
  await db.exec(migration('06-native-erasure-foundation.sql'))
  await expect(db.exec(migration('production/07-native-erasure-worker.sql'))).rejects.toThrow()
  await db.exec("ROLLBACK; SET crankdoc.migration_target='gcp-production-erasure-approved'")
  await expect(db.exec(migration('production/07-native-erasure-worker.sql'))).rejects.toThrow()
  await db.exec("ROLLBACK; SET crankdoc.production_erasure_release='yes'")
  await db.exec(migration('production/07-native-erasure-worker.sql'))
  await db.exec("SET crankdoc.production_erasure_release='no'")
  await expect(db.exec(migration('production/08-native-erasure-receipt-intake.sql'))).rejects.toThrow()
  await db.exec("ROLLBACK; SET crankdoc.production_erasure_release='yes'")
  await db.exec(migration('production/08-native-erasure-receipt-intake.sql'))
  await expect(db.exec(migration('production/09-native-restore-cleanup.sql'))).rejects.toThrow()
  await db.exec("ROLLBACK; SET crankdoc.migration_target='gcp-production-restore-cleanup-approved'; SET crankdoc.production_erasure_release='no'")
  await expect(db.exec(migration('production/09-native-restore-cleanup.sql'))).rejects.toThrow()
  await db.exec("ROLLBACK; SET crankdoc.production_erasure_release='yes'")
  await db.exec(migration('production/09-native-restore-cleanup.sql'))
  expect((await db.query("SELECT pg_has_role('crankdoc_workspace','crankdoc_erasure_restore_cleanup','MEMBER') AS granted")).rows).toEqual([{granted:false}])
 }finally{await db.close()}
})
