import {describe,it,expect} from 'vitest'
import {buildReferenceQuery,type PublicTable} from './reference-query'
describe('native reference query protection',()=>{
 it('binds user search values and escapes wildcards while using AND across symptom words',()=>{
   const q=buildReferenceQuery('motorcycles',{search:{terms:['Honda',"' OR 1=1 --%_!"],columns:['make','model']},order:[{column:'make'}],limit:5,offset:10,count:true})
   expect(q.sql).not.toContain('OR 1=1')
   expect(q.values).toEqual(['%Honda%',"%' OR 1=1 --!%!_!!%",5,10])
   expect(q.countValues).toHaveLength(2)
   expect(q.sql).toContain('"make" ILIKE $1')
   expect(q.sql).toContain(' AND (')
 })
 it('disallows private tables, manipulated columns and malicious ordering',()=>{
   expect(()=>buildReferenceQuery('document_chunks' as PublicTable)).toThrow()
   expect(()=>buildReferenceQuery('motorcycles',{order:[{column:'make; SELECT 1'}]})).toThrow()
   expect(()=>buildReferenceQuery('motorcycles',{filters:[{column:'owner_id',op:'eq',value:'x'}]})).toThrow()
 })
 it('supports empty in, nullable guide association, stable ordering and strict pagination',()=>{
   expect(buildReferenceQuery('motorcycle_images',{filters:[{column:'motorcycle_id',op:'in',value:[]}]}).sql).toContain('WHERE FALSE')
   expect(buildReferenceQuery('diagnostic_trees',{filters:[{column:'motorcycle_id',op:'is-null'}]}).sql).toContain('"motorcycle_id" IS NULL')
   expect(buildReferenceQuery('motorcycles').sql).toContain('ORDER BY "id" ASC')
   expect(()=>buildReferenceQuery('motorcycles',{limit:1001})).toThrow()
 })
})
