import assert from 'node:assert/strict';
import { readdirSync,readFileSync } from 'node:fs';
import { test } from 'node:test';
function* walk(url){for(const entry of readdirSync(url,{withFileTypes:true})){const next=new URL(entry.name+(entry.isDirectory()?'/':''),url);if(entry.isDirectory())yield* walk(next);else yield next}}
test('receipt intake has only gated owner routes; no worker invocation, runtime flags or role grants',()=>{
 for(const url of walk(new URL('../../src/',import.meta.url))){
  if(!/\.(?:ts|tsx)$/.test(url.pathname)||/\.test\./.test(url.pathname)||/\/lib\/gcp\/(?:cloud-sql|erasure-request|erasure-receipt-client)\.ts$/.test(url.pathname))continue;
  const source=readFileSync(url,'utf8');
  assert.doesNotMatch(source,/native-erasure|processErasure|workerIdentity|restoreMarker|withNativeErasureRequest/,'No public deletion worker or raw intake role invocation');
  if(!/\/api\/gcp\/erasure\/route\.ts$/.test(url.pathname))assert.doesNotMatch(source,/requestNativeErasure|erasure-request|confirmDurableReceipt/,'Only exact gated owner route may submit');
 }
 for(const url of walk(new URL('../../infra/gcp/',import.meta.url))){
  if(!url.pathname.endsWith('.tf'))continue;
  assert.doesNotMatch(readFileSync(url,'utf8'),/CRANKDOC_GCP_ERASURE_REQUESTS_ENABLED|CRANKDOC_ERASURE_WORKER_ENABLED|CRANKDOC_ERASURE_RESTORE_ENABLED|CRANKDOC_ERASURE_INTAKE_VERIFIED|CRANKDOC_ERASURE_RECEIPT_SERVICE_ENABLED|CRANKDOC_ERASURE_RECEIPT_IAM_VERIFIED|crankdoc_erasure_status|crankdoc_erasure_receipt_writer|crankdoc_erasure_request|crankdoc_erasure_worker|crankdoc_erasure_restore/,'Do not enable request role or runtime feature in foundation');
 }
 const infra=readFileSync(new URL('../../infra/gcp/main.tf',import.meta.url),'utf8');
 assert.match(infra,/disabled_user_deletion\s*=\s*true/);
});
