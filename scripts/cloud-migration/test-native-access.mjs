// Isolated real PostgreSQL engine: no hosted database, no credentials. Install
// @electric-sql/pglite@0.6.4 in a separate temp directory, supply its module paths.
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
const {PGlite}=await import(process.env.CRANKDOC_PGLITE_MODULE??'@electric-sql/pglite')
const db=new PGlite()
// The vector function here is a signature-compatible fixture for access tests only.
// Actual pgvector parity and distances must be tested on Cloud SQL staging.
try {
  const model='00000000-0000-0000-0000-000000000003',guide='00000000-0000-0000-0000-000000000004',bike='00000000-0000-0000-0000-000000000005',id='00000000-0000-0000-0000-000000000006',newId='00000000-0000-0000-0000-000000000007'
  const progress={history:['start','check'],observations:{check:'12.4V'},outcome:'unconfirmed',outcomeNote:'',revision:'a123',startedAt:'2026-12-24T00:00:00Z',updatedAt:'2026-12-24T00:00:00Z'}
  const tree={nodes:[{id:'start',type:'question',options:[{next:'check'}]},{id:'check',type:'check',next:'end'},{id:'end',type:'solution'}]}
  await db.exec(`CREATE SCHEMA extensions; CREATE DOMAIN public.vector AS text; CREATE TABLE public.motorcycles(id uuid primary key,make text,model text); CREATE TABLE public.diagnostic_trees(id uuid primary key,motorcycle_id uuid,title text,tree_data jsonb);
  CREATE TABLE public.dtc_codes(id int); CREATE TABLE public.service_intervals(id int); CREATE TABLE public.technical_documents(id int); CREATE TABLE public.motorcycle_images(id int); CREATE TABLE public.recalls(id int); CREATE TABLE public.glossary_terms(id int); CREATE TABLE public.document_sources(id int,processing_status text,processing_error text,processed_at timestamptz); CREATE TABLE public.document_chunks(id int); CREATE TABLE public.extraction_jobs(id int,status text,result_data jsonb,error_message text,prompt_tokens int,completion_tokens int,cost_usd numeric,completed_at timestamptz);
  CREATE FUNCTION public.match_document_chunks(vector,integer,uuid,text,text,text,double precision) RETURNS integer LANGUAGE sql SECURITY INVOKER AS $$SELECT count(*)::int FROM public.document_chunks$$;
  INSERT INTO public.motorcycles VALUES ('${model}','Honda','CB1000R'); INSERT INTO public.diagnostic_trees VALUES ('${guide}','${model}','No start','${JSON.stringify(tree)}');
  INSERT INTO public.document_chunks VALUES(1);`)
  const access=readFileSync(new URL('./sql/01-native-access.sql',import.meta.url),'utf8')
  const workspace=readFileSync(new URL('./sql/02-native-workspace.sql',import.meta.url),'utf8')
  // Refuses unmarked source and Supabase-like schema.
  await assert.rejects(db.exec(access),/Missing explicit new-target/)
  await db.exec('ROLLBACK; SET crankdoc.migration_target = \'gcp-staging\'; CREATE SCHEMA auth;')
  await assert.rejects(db.exec(access),/Supabase-managed schemas found/)
  await db.exec('ROLLBACK; DROP SCHEMA auth;')
  await db.exec(access)
  await db.exec(workspace)
  // The local engine's default database name is postgres; preserve the real
  // production guard, adapting only this isolated unit fixture's expected name.
  const maintenance=readFileSync(new URL('./sql/03-native-maintenance.sql',import.meta.url),'utf8').replace("current_database()<>'crankdoc'","current_database()<>'postgres'")
  await db.exec(maintenance)
  await db.exec('SET ROLE crankdoc_maintenance')
  assert.equal((await db.query('SELECT count(*)::int AS n FROM public.motorcycles')).rows[0].n,1)
  await db.query('INSERT INTO public.document_sources(id,processing_status) VALUES(5,$1)',['processing'])
  await db.query('UPDATE public.document_sources SET processing_status=$1 WHERE id=5',['completed'])
  await db.query('INSERT INTO public.document_chunks(id) VALUES(2)')
  await assert.rejects(db.query('UPDATE public.document_chunks SET id=3'),/permission denied/)
  await assert.rejects(db.query('DELETE FROM public.document_chunks'),/permission denied/)
  await assert.rejects(db.query('SELECT * FROM public.app_users'),/permission denied/)
  await assert.rejects(db.query('INSERT INTO public.motorcycles VALUES($1)',[newId]),/permission denied/)
  await db.exec('RESET ROLE')
  const hostedSmoke=readFileSync(new URL('./sql/04-hosted-workspace-rollback-smoke.sql',import.meta.url),'utf8').replace("current_database()<>'crankdoc'","current_database()<>'postgres'")
  await db.exec(hostedSmoke)
  await db.exec('SET ROLE crankdoc_catalogue')
  assert.equal((await db.query('SELECT count(*)::int AS n FROM public.motorcycles')).rows[0].n,1)
  await assert.rejects(db.query('SELECT * FROM public.document_chunks'),/permission denied/)
  await assert.rejects(db.query('SELECT public.match_document_chunks(NULL::vector,1,NULL,NULL,NULL,NULL,0.5)'),/permission denied/)
  await assert.rejects(db.query('INSERT INTO public.motorcycles VALUES($1)',[newId]),/permission denied/)
  await db.exec('RESET ROLE; SET ROLE crankdoc_admin_read')
  assert.equal((await db.query('SELECT public.match_document_chunks(NULL::vector,1,NULL,NULL,NULL,NULL,0.5) AS n')).rows[0].n,2)
  await assert.rejects(db.query('SELECT * FROM public.app_users'),/permission denied/)
  await db.exec('RESET ROLE; SET ROLE crankdoc_workspace')
  // Identity setting MUST be transaction-local; pooled session must not inherit it.
  await db.exec('BEGIN')
  await db.query("SELECT set_config('crankdoc.identity_uid',$1,true)",['firebase-owner-A'])
  const owner=(await db.query('INSERT INTO public.app_users(identity_uid) VALUES($1) RETURNING id',['firebase-owner-A'])).rows[0].id
  await db.query('INSERT INTO public.garage_bikes(id,owner_id,motorcycle_id,make,model) VALUES($1,$2,$3,$4,$5)',[bike,owner,model,'Honda','CB1000R'])
  const insert=(jobId,ownerId,bikeId,log,scope='model-specific')=>db.query('INSERT INTO public.synced_diagnostic_jobs(id,owner_id,garage_bike_id,catalogue_bike_id,guide_id,title,bike_name,guide_scope,progress) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9::jsonb) RETURNING revision,steps,outcome',[jobId,ownerId,bikeId,model,guide,'No start','Honda CB1000R',scope,JSON.stringify(log)])
  assert.deepEqual((await insert(id,owner,bike,progress)).rows,[{revision:1,steps:2,outcome:'unconfirmed'}])
  await db.exec('COMMIT')
  assert.equal((await db.query('SELECT * FROM public.synced_diagnostic_jobs')).rows.length,0)
  async function identity(uid) { await db.exec('RESET ROLE; SET ROLE crankdoc_workspace;'); await db.query("SELECT set_config('crankdoc.identity_uid',$1,false)",[uid]) }
  // Persistent setting is used only to simulate isolated test requests, never in production pool.
  await identity('firebase-owner-B')
  const other=(await db.query('INSERT INTO public.app_users(identity_uid) VALUES($1) RETURNING id',['firebase-owner-B'])).rows[0].id
  assert.notEqual(owner,other)
  assert.equal((await db.query('SELECT * FROM public.garage_bikes')).rows.length,0)
  assert.equal((await db.query('SELECT * FROM public.synced_diagnostic_jobs')).rows.length,0)
  assert.equal((await db.query('UPDATE public.synced_diagnostic_jobs SET revision=2 WHERE id=$1 AND revision=1 RETURNING id',[id])).rows.length,0)
  await assert.rejects(insert(newId,other,bike,progress),/Physical bike unavailable/)
  await assert.rejects(db.query('INSERT INTO public.garage_bikes(id,owner_id,make,model) VALUES($1,$2,$3,$4)',[newId,owner,'x','y']),/row-level security/)
  await assert.rejects(db.query('INSERT INTO public.app_users(identity_uid) VALUES($1)',['firebase-owner-A']),/row-level security/)
  await identity('firebase-owner-A')
  await assert.rejects(insert(newId,owner,bike,{...progress,history:['start','end'],observations:{}}),/Invalid diagnostic path/)
  await assert.rejects(insert(newId,owner,bike,progress,'general'),/Guide scope mismatch/)
  const next={...progress,history:['start','check','end']}
  assert.deepEqual((await db.query('UPDATE public.synced_diagnostic_jobs SET progress=$1::jsonb,revision=2 WHERE id=$2 AND revision=1 RETURNING revision,steps',[JSON.stringify(next),id])).rows,[{revision:2,steps:3}])
  assert.equal((await db.query('UPDATE public.synced_diagnostic_jobs SET revision=2 WHERE id=$1 AND revision=1 RETURNING id',[id])).rows.length,0)
  await assert.rejects(db.query('UPDATE public.synced_diagnostic_jobs SET owner_id=$1 WHERE id=$2',[other,id]),/permission denied/)
  await assert.rejects(db.query('DELETE FROM public.garage_bikes WHERE id=$1',[bike]),/foreign key constraint/)
  await db.exec('RESET ROLE')
  await db.query('DELETE FROM public.app_users WHERE id=$1',[owner])
  await identity('firebase-owner-A')
  assert.equal((await db.query('SELECT * FROM public.garage_bikes')).rows.length,0)
  assert.equal((await db.query('SELECT * FROM public.synced_diagnostic_jobs')).rows.length,0)
  console.log('PASS new-target guard, least privilege catalogue/admin/maintenance, verified-identity owner mapping, local setting isolation, cross-owner denial, path/scope validation, CAS, protected deletion, and owner cascade.')
} finally { await db.close() }
