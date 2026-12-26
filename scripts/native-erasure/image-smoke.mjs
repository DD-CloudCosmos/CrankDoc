// Build-time only, executed in the actual final image as the nonroot user,
// with Docker BuildKit network disabled and no credentials. It must not call
// Google APIs, a database or any identity mutation.
import assert from 'node:assert/strict'
import {existsSync} from 'node:fs'
import {createRequire} from 'node:module'
import {spawnSync} from 'node:child_process'
import {rootCertificates} from 'node:tls'

const mode=process.argv[2]
const modes={
 receipt:['receipt-service-cli.ts','Private receipt service disabled or unavailable.'],
 worker:['cli.ts','Erasure worker stopped; keep access suppressed'],
 restore:['restore-cli.ts','Restore marker replay stopped; keep traffic closed'],
}
assert.ok(Object.hasOwn(modes,mode),'Wrong image smoke mode')
assert.equal(process.platform,'linux')
assert.equal(process.arch,'x64')
assert.equal(process.getuid(),65532)
assert.equal(process.getgid(),65532)
assert.equal(process.version,'v24.24.0')
assert.ok(rootCertificates.length>0,'Missing Node CA trust')
for(const binary of ['/bin/sh','/bin/bash','/usr/bin/sh','/usr/bin/bash','/usr/bin/apt','/usr/bin/dpkg','/usr/local/bin/npm','/usr/local/bin/npx','/usr/local/bin/yarn','/usr/local/bin/yarnpkg'])assert.equal(existsSync(binary),false,`Unexpected runtime tool ${binary}`)
const require=createRequire(import.meta.url)
if(mode==='worker')assert.ok(require.resolve('firebase-admin/app'))
else assert.throws(()=>require.resolve('firebase-admin/app'),{code:'MODULE_NOT_FOUND'})
const [entry,message]=modes[mode]
const result=spawnSync(process.execPath,['--import','tsx',`scripts/native-erasure/${entry}`],{
 env:{PATH:'/usr/local/bin',HOME:'/home/nonroot',NODE_ENV:'production',TSX_DISABLE_CACHE:'1'},
 encoding:'utf8',timeout:15000,
})
assert.ifError(result.error)
assert.equal(result.status,1,'Credential-free/default execution must fail closed')
assert.equal(result.stdout,'','Default execution must not report a successful operation')
assert.ok(result.stderr.includes(message),'Expected explicit fail-closed guard')
if(mode==='restore'){
 const cleanup=spawnSync(process.execPath,['--import','tsx',`scripts/native-erasure/${entry}`,'cleanup','--apply','yes'],{
  env:{PATH:'/usr/local/bin',HOME:'/home/nonroot',NODE_ENV:'production',TSX_DISABLE_CACHE:'1'},encoding:'utf8',timeout:15000
 })
 assert.ifError(cleanup.error);assert.equal(cleanup.status,1);assert.equal(cleanup.stdout,'');assert.ok(cleanup.stderr.includes(message))
}
console.log(`Verified ${mode} image runtime and default-disabled entrypoint`)
