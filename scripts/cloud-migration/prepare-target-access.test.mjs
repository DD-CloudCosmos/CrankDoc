import {describe,it} from 'node:test'
import assert from 'node:assert/strict'
import {prepareTargetAccess} from './prepare-target-access.mjs'
const tables=['motorcycles','diagnostic_trees','dtc_codes','service_intervals','technical_documents','motorcycle_images','recalls','glossary_terms','document_sources','document_chunks','extraction_jobs'].map(name=>({name,rows:1,sha256:'a'.repeat(64)}))
const objects=[{namespace:'motorcycle-images',key:"bike/one photo's.svg",access:'reference',bytes:2,sha256:'b'.repeat(64),mime:'image/svg+xml'},{namespace:'service-manuals',key:'manual.pdf',access:'private',bytes:5,sha256:'c'.repeat(64),mime:'application/pdf'}]
const m={version:1,authUsers:0,tables,objects}
const opts={source:m,destination:m,sourceOrigin:'https://example-source.supabase.co',projectId:'crankdoc-staging-20261224',environment:'gcp-staging',expectedReferences:1,accessSql:'BEGIN;\nSELECT 1;\nCOMMIT;',workspaceSql:'BEGIN;\nSELECT 2;\nCOMMIT;'}
describe('prepare guarded target access',()=>{
 it('includes exact raw row parity and quoted reference only',()=>{const sql=prepareTargetAccess(opts);assert.match(sql,/Raw parity failed for document_chunks/);assert.match(sql,/one photo''s\.svg/);assert.match(sql,/one%20photo''s\.svg/);assert.doesNotMatch(sql,/manual\.pdf/);assert.match(sql,/WITH INHERIT FALSE, SET TRUE/);assert.equal(sql.match(/^COMMIT;$/gm).length,1)})
 it('refuses mismatched target or nonzero auth users',()=>{assert.throws(()=>prepareTargetAccess({...opts,destination:{...m,authUsers:1}}));assert.throws(()=>prepareTargetAccess({...opts,destination:{...m,objects:[]}}))})
 it('refuses wrong scope, malformed refs and unknown transactions',()=>{assert.throws(()=>prepareTargetAccess({...opts,projectId:'production-example'}));assert.throws(()=>prepareTargetAccess({...opts,expectedReferences:undefined}));assert.throws(()=>prepareTargetAccess({...opts,accessSql:'SELECT 1;'}))})
})
