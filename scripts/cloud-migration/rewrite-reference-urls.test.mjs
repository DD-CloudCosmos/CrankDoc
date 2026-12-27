import {describe,it} from 'node:test'
import assert from 'node:assert/strict'
import {referenceUrl} from './rewrite-reference-urls.mjs'
const src='https://source-project.supabase.co'
const objects=[{namespace:'motorcycle-images',key:'bike/photo 1.jpg',access:'reference',sha256:'a'.repeat(64)}]
const base=src+'/storage/v1/object/'
describe('storage URL rewrite',()=>{
 it('maps precise source object to verified target',()=>assert.equal(referenceUrl(base+'public/motorcycle-images/bike/photo%201.jpg',src,objects),'/media/motorcycle-images/bike/photo%201.jpg'))
 it('preserves local and external references',()=>{for(const u of ['/images/static.jpg','https://other.example/photo',null])assert.equal(referenceUrl(u,src,objects),u)})
 it('blocks private or signed source objects and missing keys',()=>{for(const u of [base+'public/service-manuals/manual.pdf',base+'sign/motorcycle-images/bike/photo%201.jpg?token=redacted',base+'public/motorcycle-images/missing.jpg'])assert.throws(()=>referenceUrl(u,src,objects))})
})
