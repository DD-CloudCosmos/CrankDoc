// @vitest-environment node
import { PGlite } from '@electric-sql/pglite'
import { readFileSync } from 'node:fs'
import { describe,it,expect } from 'vitest'
import type { PoolClient } from 'pg'
import { columns,tables,checkAndApply,inspectRow,validatePatchManifest } from './patch'
describe('reference operator in a real isolated PostgreSQL engine',()=>{
 it('permits a reviewed insert/update while denying delete, identity and private docs',async()=>{
  const db=new PGlite()
  try{
   for(const table of tables){
    const fields=columns[table].map(c=>'"'+c+'" text').join(',')
    await db.exec('CREATE TABLE public."'+table+'"(id uuid PRIMARY KEY,created_at timestamptz DEFAULT now(),'+fields+'); ALTER TABLE public."'+table+'" ENABLE ROW LEVEL SECURITY; ALTER TABLE public."'+table+'" FORCE ROW LEVEL SECURITY;')
   }
   await db.exec('CREATE TABLE public.app_users(id uuid); CREATE TABLE public.garage_bikes(id uuid); CREATE TABLE public.synced_diagnostic_jobs(id uuid); CREATE TABLE public.document_chunks(id uuid);')
   const role=readFileSync(new URL('../cloud-migration/sql/05-native-reference-operator.sql',import.meta.url),'utf8').replace("current_database()<>'crankdoc'","current_database()<>'postgres'")
   await expect(db.exec(role)).rejects.toThrow('Missing native target guard')
   await db.exec("ROLLBACK; SET crankdoc.migration_target='gcp-staging';")
   await db.exec(role);await db.exec('SET ROLE crankdoc_reference_operator')
   const client={query:async(sql:string,params?:unknown[])=>{const r=await db.query(sql,params);return {...r,rowCount:r.affectedRows??r.rows.length}}} as unknown as Pick<PoolClient,'query'>
   const id='00000000-0000-0000-0000-000000000001';const patch={table:'glossary_terms',id,expectedBeforeSha256:null,values:{term:'test',definition:'synthetic only',slug:'test',category:'QA'}}
   await db.exec('BEGIN')
   expect(await checkAndApply(client,validatePatchManifest({schemaVersion:1,patches:[patch]}),true)).toEqual({inserts:1,updates:0,applied:true})
   const sha=await inspectRow(client,'glossary_terms',id);expect(sha).toMatch(/^[a-f0-9]{64}$/)
   expect(await checkAndApply(client,validatePatchManifest({schemaVersion:1,patches:[{...patch,expectedBeforeSha256:sha,values:{definition:'updated synthetic'}}]}),true)).toEqual({inserts:0,updates:1,applied:true})
   expect((await db.query('SELECT definition FROM public.glossary_terms WHERE id=$1',[id])).rows[0]).toEqual({definition:'updated synthetic'})
   await expect(checkAndApply(client,validatePatchManifest({schemaVersion:1,patches:[patch]}),true)).rejects.toThrow('Stale')
   await db.exec('ROLLBACK')
   expect(await inspectRow(client,'glossary_terms',id)).toBeNull()
   await expect(db.query('DELETE FROM public.glossary_terms')).rejects.toThrow('permission denied')
   await expect(db.query('UPDATE public.glossary_terms SET id=id')).rejects.toThrow('permission denied')
   await expect(db.query('SELECT * FROM public.app_users')).rejects.toThrow('permission denied')
   await expect(db.query('SELECT * FROM public.document_chunks')).rejects.toThrow('permission denied')
  }finally{await db.close()}
 })
})
