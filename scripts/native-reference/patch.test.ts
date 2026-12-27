import { describe,it,expect,vi } from 'vitest'
import type { PoolClient } from 'pg'
import { digest,validatePatchManifest,validateTree,checkAndApply,inspectRow,refAssetKey } from './patch'
import { verifyReferenceAsset } from './storage'
const id='00000000-0000-0000-0000-000000000001'
const insert={table:'glossary_terms',id,expectedBeforeSha256:null,values:{term:'Synthetic',slug:'synthetic',definition:"Wholly fictional 'quoted' test",category:'QA'}}
const manifest=(patches:unknown[])=>({schemaVersion:1,patches})
describe('native catalogue patches',()=>{
 it('permits a bounded reviewed insert and rejects private tables, owner fields, dynamic SQL, legacy URLs and stale format',()=>{
  expect(validatePatchManifest(manifest([insert]))).toEqual([insert])
  for(const x of [{...insert,table:'app_users'},{...insert,table:'document_chunks'},{...insert,table:'motorcycles; DROP TABLE'},{...insert,values:{id,term:'x'}},{...insert,values:{owner_id:id}},{...insert,expectedBeforeSha256:'unknown'}, {...insert,table:'motorcycles',values:{image_url:'https://old.supabase.co/x'}},{...insert,table:'motorcycles',values:{image_url:'/media/technical-docs/foo.pdf'}}])expect(()=>validatePatchManifest(manifest([x]))).toThrow()
  expect(()=>validatePatchManifest(manifest([insert,insert]))).toThrow()
 })
 it('validates a reachable diagnostic graph with safety markers',()=>{
  const start={id:'start',type:'question',text:'Fictional test only',safety:'green',options:[{text:'Yes',next:'end'}]}
  const end={id:'end',type:'solution',text:'End test',safety:'green',action:'End test'}
  expect(()=>validateTree({nodes:[start,end]})).not.toThrow()
  expect(()=>validateTree({nodes:[start,{...end,id:'elsewhere'}]})).toThrow()
  expect(()=>validateTree({nodes:[{...start,options:[{text:'Loop',next:'start'}]}]})).toThrow()
  expect(()=>validateTree({nodes:[start,{...end,safety:'unknown'}]})).toThrow()
 })
 it('dry runs only inspect, and rejects an unexpected row without a mutation',async()=>{
  const query=vi.fn().mockResolvedValue({rows:[]});const db={query} as unknown as Pick<PoolClient,'query'>
  const p=validatePatchManifest(manifest([insert]))
  expect(await checkAndApply(db,p,false)).toEqual({inserts:1,updates:0,applied:false})
  expect(query).toHaveBeenCalledTimes(1)
  query.mockClear();query.mockResolvedValue({rows:[{canonical:'existing'}]})
  await expect(checkAndApply(db,p,true)).rejects.toThrow('Stale')
  expect(query).toHaveBeenCalledTimes(1)
 })
 it('parameterizes writes and requires the inspected fingerprint for updates',async()=>{
  const query=vi.fn().mockResolvedValueOnce({rows:[{canonical:'existing'}]}).mockResolvedValueOnce({rowCount:1});const db={query} as unknown as Pick<PoolClient,'query'>
  const p=validatePatchManifest(manifest([{...insert,expectedBeforeSha256:digest('existing')}]))
  expect(await checkAndApply(db,p,true)).toEqual({inserts:0,updates:1,applied:true})
  expect(query.mock.calls[0][0]).toContain('FOR UPDATE')
  expect(query.mock.calls[1][0]).not.toContain('fictional')
  expect(query.mock.calls[1][1]).toEqual([id,JSON.stringify(insert.values)])
  await expect(inspectRow(db,'app_users' as never,id)).rejects.toThrow()
 })
 it('permits native immutable reference media only, not uploads of HTML or private documents',()=>{
  expect(refAssetKey('/media/motorcycle-images/example.jpg')).toBe('motorcycle-images/example.jpg')
  expect(()=>refAssetKey('/media/service-manuals/manual.pdf')).toThrow()
  expect(()=>refAssetKey('/media/motorcycle-images/../x.jpg')).toThrow()
  expect(verifyReferenceAsset(Buffer.from([0xff,0xd8,0xff]),'image/jpeg','motorcycle-images/example.jpg')).toBe('motorcycle-images/example.jpg')
  expect(()=>verifyReferenceAsset(Buffer.from('<html>'),'image/jpeg','motorcycle-images/example.jpg')).toThrow()
  expect(()=>verifyReferenceAsset(Buffer.from('%PDF-'),'application/pdf','motorcycle-images/example.jpg')).toThrow()
 })
})
