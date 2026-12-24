import test from 'node:test'
import assert from 'node:assert/strict'
import { compareManifests } from './verify-manifest.mjs'

const tables=['motorcycles','diagnostic_trees','dtc_codes','service_intervals','technical_documents','motorcycle_images','recalls','glossary_terms','document_sources','document_chunks','extraction_jobs'].map(name=>({name,rows:1,sha256:'a'.repeat(64)}))
const base={version:1,authUsers:0,tables,objects:[
  {namespace:'motorcycle-images',key:'bike.jpg',bytes:12,sha256:'b'.repeat(64),mime:'image/jpeg',access:'reference'},
  {namespace:'service-manuals',key:'private.pdf',bytes:45,sha256:'c'.repeat(64),mime:'application/pdf',access:'private'},
]}
const copy=()=>JSON.parse(JSON.stringify(base))
test('matching table and object digests pass',()=>assert.equal(compareManifests(base,copy()).ok,true))
test('same row count with changed content fails',()=>{let b=copy();b.tables[0].sha256='f'.repeat(64);assert.equal(compareManifests(base,b).ok,false)})
test('same object size with changed digest fails',()=>{let b=copy();b.objects[0].sha256='f'.repeat(64);assert.equal(compareManifests(base,b).ok,false)})
test('private data classification cannot become reference',()=>{let b=copy();b.objects[1].access='reference';assert.throws(()=>compareManifests(base,b))})
test('users need explicit separate migration',()=>{let b=copy();b.authUsers=1;assert.equal(compareManifests(base,b).ok,false)})
test('missing private table cannot be silently ignored',()=>{let b=copy();b.tables.pop();assert.throws(()=>compareManifests(base,b))})
test('missing object causes parity failure without exposing private key',()=>{let b=copy();b.objects.pop();let result=compareManifests(base,b);assert.equal(result.ok,false);assert.equal(JSON.stringify(result).includes('private.pdf'),false)})
test('path traversal or duplicate object rejected',()=>{let b=copy();b.objects[0].key='../private';assert.throws(()=>compareManifests(base,b));b=copy();b.objects.push(b.objects[0]);assert.throws(()=>compareManifests(base,b))})
