import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import {test} from 'node:test'
const script=fileURLToPath(new URL('./submit-native-stage-build.py',import.meta.url))
const production='crankdoc-production-20261224',stage='crankdoc-staging-20261224',other='crankdoc-production-other'
const denied=(project,kind,flags,expected)=>{
 const r=spawnSync('python3',[script,'--project',project,'--account','qa@example.test','--tree','a'.repeat(40),'--kind',kind,...flags],{encoding:'utf8',timeout:5000})
 assert.ifError(r.error);assert.equal(r.status,2);assert.match(r.stderr,expected);assert.equal(r.stdout,'')
}
test('worker build requires exact separately approved production project before any Git, cloud or credential operation',()=>{
 denied(production,'erasure-worker',[],/production needs explicit project approval/)
 denied(production,'erasure-worker',['--production-project-approved',production],/Worker image requires separate approval/)
 denied(stage,'erasure-worker',['--approve-worker-build','production-private'],/Worker image requires separate approval/)
 denied(other,'erasure-worker',['--production-project-approved',other,'--approve-worker-build','production-private'],/Worker image requires separate approval/)
 denied(production,'erasure-worker',['--production-project-approved',production,'--approve-receipt-build','production-private','--approve-worker-build','production-private'],/Receipt build approval cannot be reused/)
 denied(production,'erasure-receipt',['--production-project-approved',production,'--approve-receipt-build','production-private','--approve-worker-build','production-private'],/Worker build approval cannot be reused/)
})
