import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {test} from 'node:test'
const siblings=[
 ['07-native-erasure-worker.sql',"COALESCE(current_setting('crankdoc.migration_target',true),'') <> 'gcp-staging'",'gcp-production-erasure-approved'],
 ['08-native-erasure-receipt-intake.sql',"COALESCE(current_setting('crankdoc.migration_target',true),'')<>'gcp-staging'",'gcp-production-erasure-approved'],
 ['09-native-restore-cleanup.sql',"COALESCE(current_setting('crankdoc.migration_target',true),'')<>'gcp-staging-restore-cleanup'",'gcp-production-restore-cleanup-approved'],
]
test('production SQL siblings differ only in deliberate guard, not RLS or grants',()=>{
 for(const [name,old,target] of siblings){
  const read=path=>readFileSync(new URL('./sql/'+path,import.meta.url),'utf8')
  const s=read(name)
  assert.equal(s.split(old).length,2)
  const guard=`(COALESCE(current_setting('crankdoc.migration_target',true),'')<>'${target}' OR COALESCE(current_setting('crankdoc.production_erasure_release',true),'')<>'yes')`
  assert.equal(read('production/'+name),'-- Production-specific source candidate; apply only following separate approved release.\n-- Staging sibling is immutable; only the initial target guard differs.\n'+s.replace(old,guard))
 }
})

test('completion staging and production schema differ only in target and verified queue gate',()=>{
 const read=path=>readFileSync(new URL('./sql/'+path,import.meta.url),'utf8')
 const stage=read('11-native-erasure-completion-read.sql')
 const expected=stage.replace("gcp-staging-erasure-completion-approved","gcp-production-erasure-completion-approved").replace(" OR (SELECT count(*) FROM pg_class", " OR COALESCE(current_setting('crankdoc.production_erasure_release',true),'')<>'yes'\n OR (SELECT count(*) FROM pg_class").replace("rolname='crankdoc_erasure_status'","rolname='crankdoc_erasure_queue_read'")
 assert.equal(read('production/11-native-erasure-completion-read.sql'),expected)
})
