import { beforeEach,describe,it,expect,vi } from 'vitest'
import { EMBEDDING_DIMENSIONS } from '../../src/lib/rag/rag.types'
import { assertNativeConfig,type Db } from './database'
import { planSummary,validateEmbeddings,validateManualInput,storeCompletedSource,type SourcePlan } from './pipeline'
const p='crankdoc-staging-local'
const env={CRANKDOC_MAINTENANCE_ENABLED:'true',CRANKDOC_GCP_PROJECT_ID:p,CRANKDOC_MAINTENANCE_ENVIRONMENT:'staging',CRANKDOC_CLOUD_SQL_INSTANCE:p+':europe-west1:crankdoc-postgres',CRANKDOC_CLOUD_SQL_DATABASE:'crankdoc',CRANKDOC_CLOUD_SQL_IAM_USER:'crankdoc-maintenance@'+p+'.iam',CRANKDOC_PRIVATE_MANUAL_BUCKET:p+'-private-manuals'}
const manual={object:'service-manuals/example.pdf',generation:'1234',make:'Honda',model:'CB1000R',yearStart:2008,yearEnd:2008,type:'service_manual'}
const fixture:SourcePlan={key:'db:fake',title:'Synthetic source',sourceType:'database',hash:'fake-hash',make:'Honda',model:'CB1000R',yearStart:2008,yearEnd:2008,manualType:null,motorcycleId:null,pages:1,chunks:[{content:"synthetic 'quoted' text",contentLength:23,chunkIndex:0,contentType:'prose',sectionTitle:null,sectionHierarchy:[],pageNumbers:[1]}]}
const embedding=Array(EMBEDDING_DIMENSIONS).fill(0.1)
describe('native maintenance guards',()=>{
  it('only accepts the explicitly isolated maintenance service, database and bucket',()=>{
    expect(assertNativeConfig(env).project).toBe(p)
    for(const override of [{CRANKDOC_MAINTENANCE_ENABLED:'false'},{CRANKDOC_CLOUD_SQL_INSTANCE:'unrelated:europe-west1:crankdoc-postgres'},{CRANKDOC_CLOUD_SQL_IAM_USER:'postgres'},{CRANKDOC_PRIVATE_MANUAL_BUCKET:'unrelated'},{CRANKDOC_GCP_PROJECT_ID:'production'}])expect(()=>assertNativeConfig({...env,...override})).toThrow()
  })
  it('requires exact object generation, path, manual type, years',()=>{
    expect(()=>validateManualInput(manual)).not.toThrow()
    for(const override of [{object:'https://outside.test/a.pdf'},{object:'service-manuals/../x.pdf'},{generation:''},{yearStart:1800},{yearEnd:2000},{type:'unknown'}])expect(()=>validateManualInput({...manual,...override})).toThrow()
  })
  it('reports bytes/chunk count without disclosing content',()=>{
    expect(planSummary(fixture)).toEqual({sourceType:'database',pages:1,chunks:1,inputBytes:23})
  })
  it('rejects invalid vector responses before writes',()=>{
    for(const e of [[],[Array(1536).fill(1)],[Array(512).fill(0)],[Array(512).fill(NaN)]])expect(()=>validateEmbeddings(fixture,e)).toThrow()
  })
})
describe('native ingestion repository',()=>{
 const query=vi.fn()
 beforeEach(()=>{query.mockReset();query.mockResolvedValue({rows:[]})})
 it('locks source identity, checks duplicates, then writes parameterized source and chunks',async()=>{
   query.mockResolvedValueOnce({rows:[]}).mockResolvedValueOnce({rows:[]}).mockResolvedValueOnce({rows:[{n:0}]}).mockResolvedValueOnce({rows:[{id:'source-1'}]})
   expect(await storeCompletedSource({query} as unknown as Db,fixture,[embedding])).toEqual({inserted:1,duplicate:false})
   expect(query.mock.calls[0][1]).toEqual([fixture.key])
   expect(query.mock.calls[1][1]).toEqual([fixture.hash])
   expect(query.mock.calls[4][1][2]).toBe(fixture.chunks[0].content)
   expect(query.mock.calls[4][0]).not.toContain(fixture.chunks[0].content)
   expect(query.mock.calls[5][0]).toContain("processing_status='completed'")
 })
 it('does not insert an existing source',async()=>{
   query.mockResolvedValueOnce({rows:[]}).mockResolvedValueOnce({rows:[]}).mockResolvedValueOnce({rows:[{n:1}]})
   expect(await storeCompletedSource({query} as unknown as Db,fixture,[embedding])).toEqual({inserted:0,duplicate:true})
   expect(query).toHaveBeenCalledTimes(3)
 })
 it('rejects a partial embedding batch before opening the database',async()=>{
   await expect(storeCompletedSource({query} as unknown as Db,fixture,[])).rejects.toThrow()
   expect(query).not.toHaveBeenCalled()
 })
})
