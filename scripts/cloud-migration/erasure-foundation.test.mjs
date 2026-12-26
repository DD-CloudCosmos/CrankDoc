import assert from 'node:assert/strict';
import { readdirSync,readFileSync } from 'node:fs';
import { test } from 'node:test';
function* walk(url){for(const entry of readdirSync(url,{withFileTypes:true})){const next=new URL(entry.name+(entry.isDirectory()?'/':''),url);if(entry.isDirectory())yield* walk(next);else yield next}}
test('receipt intake has only gated owner routes; receipt-only candidate never enables requester or destructive jobs',()=>{
 for(const url of walk(new URL('../../src/',import.meta.url))){
  if(!/\.(?:ts|tsx)$/.test(url.pathname)||/\.test\./.test(url.pathname)||/\/lib\/gcp\/(?:cloud-sql|erasure-request|erasure-receipt-client)\.ts$/.test(url.pathname))continue;
  const source=readFileSync(url,'utf8');
  if(!/\/api\/gcp\/erasure\/(?:recovery\/)?route\.ts$/.test(url.pathname)&&!url.pathname.endsWith('/lib/gcp/erasure-completion.ts'))assert.doesNotMatch(source,/completionCodeForReceipt/,'Only authenticated durable intake or receipt recovery may issue a completion proof');
  if(!url.pathname.endsWith('/api/gcp/erasure/completion/route.ts'))assert.doesNotMatch(source,/readNativeErasureCompletion/,'Only status endpoint may check a completion proof');
  if(url.pathname.endsWith('/api/gcp/erasure/completion/route.ts')){
   assert.match(source,/readNativeErasureCompletion/);
   assert.match(source,/readBoundedBody\(request,256\)/);
   assert.doesNotMatch(source,/cookies\(|withWorkspace|requestNativeErasure|confirmDurableReceipt|createSessionCookie|INSERT INTO|UPDATE public|DELETE FROM/,'Completion status has no session, identity, receipt or mutation path');
  }

  assert.doesNotMatch(source,/native-erasure|processErasure|workerIdentity|restoreMarker|withNativeErasureRequest/,'No public deletion worker or raw intake role invocation');
  if(/\/api\/gcp\/erasure\/recovery\/route\.ts$/.test(url.pathname)){
   assert.match(source,/getErasureRecoveryConfig/);assert.match(source,/withNativeErasureStatusByIdToken/);
   assert.doesNotMatch(source,/requestNativeErasure|erasure-request|INSERT INTO|UPDATE public|DELETE FROM|createSessionCookie|withWorkspace/,'Recovery may confirm only an existing receipt; never create marker or session');
  }else if(!/\/api\/gcp\/erasure\/route\.ts$/.test(url.pathname))assert.doesNotMatch(source,/requestNativeErasure|erasure-request|confirmDurableReceipt|withNativeErasureStatusByIdToken/,'Only exact gated intake or receipt-recovery route may call these operations');
 }
 for(const url of walk(new URL('../../infra/gcp/',import.meta.url))){
  if(!url.pathname.endsWith('.tf'))continue;
  const infra=readFileSync(url,'utf8');
  if(url.pathname.endsWith('/production-erasure-queue.tf')){
   assert.match(infra,/resource "google_sql_user" "prod_erasure_queue_operator"/);
   assert.match(infra,/contains\(var\.approved_qa_or_admin_members/);
   assert.doesNotMatch(infra,/google_project_iam_member|google_cloud_run_v2|google_service_account_key|google_cloud_scheduler_job|CRANKDOC_ERASURE_|crankdoc_erasure_|allUsers|allAuthenticatedUsers/,'Queue preparation may create only the separately reviewed IAM SQL login');
   continue;
  }
  if(url.pathname.endsWith('/production-erasure-worker.tf')){
   assert.match(infra,/resource "google_cloud_run_v2_job" "prod_erasure_worker"/);
   assert.match(infra,/args\s*=\s*\[\]/);
   assert.match(infra,/max_retries\s*=\s*0/);
   assert.match(infra,/var\.production_erasure_worker_activation_verified/);
   assert.equal((infra.match(/CRANKDOC_ERASURE_WORKER_ENABLED/g)??[]).length,1);
   assert.doesNotMatch(infra,/CRANKDOC_GCP_ERASURE_REQUESTS_ENABLED|CRANKDOC_ERASURE_RESTORE_ENABLED|CRANKDOC_ERASURE_INTAKE_VERIFIED|CRANKDOC_ERASURE_RECOVERY_ENABLED|CRANKDOC_ERASURE_APPROVED_REQUEST_ID|CRANKDOC_ERASURE_COMPLETION_ENABLED|CRANKDOC_ERASURE_COMPLETION_KEY|crankdoc_erasure_completion_read|google_cloud_run_v2_job_iam_member|google_cloud_scheduler_job|google_service_account_key|allUsers|allAuthenticatedUsers|roles\/(?:owner|editor|run\.admin|storage\.admin|cloudsql\.admin)|crankdoc_erasure_(?:status|receipt_writer|request|worker|restore)/,'Worker candidate has no auto-trigger, broad grant, SQL role membership or requester flag');
   continue;
  }
  if(url.pathname.endsWith('/main.tf')){
   assert.equal((infra.match(/CRANKDOC_ERASURE_COMPLETION_KEY/g)??[]).length,1)
   assert.match(infra,/value_source\s*\{\s*secret_key_ref/)
   assert.match(infra,/each\.key == "public" && local\.completion_runtime/)
   assert.doesNotMatch(infra,/CRANKDOC_GCP_ERASURE_REQUESTS_ENABLED|CRANKDOC_ERASURE_WORKER_ENABLED|CRANKDOC_ERASURE_RESTORE_ENABLED|CRANKDOC_ERASURE_INTAKE_VERIFIED|CRANKDOC_ERASURE_RECOVERY_ENABLED|CRANKDOC_ERASURE_RECEIPT_SERVICE_ENABLED|CRANKDOC_ERASURE_RECEIPT_IAM_VERIFIED|crankdoc_erasure_(?:status|receipt_writer|request|worker|restore|completion_read)/,'Status-only source must never enable requester, deletion or runtime memberships');
   continue;
  }
  if(url.pathname.endsWith('/erasure-completion.tf')){
   assert.match(infra,/google_secret_manager_secret_iam_member/)
   assert.match(infra,/roles\/secretmanager\.secretAccessor/)
   assert.match(infra,/google_secret_manager_secret\.erasure_completion\[0\]\.secret_id/)
   assert.doesNotMatch(infra,/google_secret_manager_secret_version|secret_data|google_project_iam_member|google_service_account_key|allUsers|allAuthenticatedUsers/,'Never put key material in Terraform or grant project-wide secret access');
   continue;
  }
  assert.doesNotMatch(infra,/CRANKDOC_GCP_ERASURE_REQUESTS_ENABLED|CRANKDOC_ERASURE_WORKER_ENABLED|CRANKDOC_ERASURE_RESTORE_ENABLED|CRANKDOC_ERASURE_INTAKE_VERIFIED|CRANKDOC_ERASURE_RECOVERY_ENABLED|CRANKDOC_ERASURE_COMPLETION_ENABLED|CRANKDOC_ERASURE_COMPLETION_KEY|crankdoc_erasure_completion_read|crankdoc_erasure_status|crankdoc_erasure_receipt_writer|crankdoc_erasure_request|crankdoc_erasure_worker|crankdoc_erasure_restore/,'Do not enable requester, destructive job, or runtime SQL role membership');
  if(url.pathname.endsWith('/erasure-receipt.tf')||url.pathname.endsWith('/production-erasure-receipt.tf')){
   assert.match(infra,/resource "google_cloud_run_v2_service" "(?:prod_)?erasure_receipt"/);
   assert.match(infra,/invoker_iam_disabled\s*=\s*false/);
   assert.doesNotMatch(infra,/google_cloud_run_v2_job|firebaseauth\.|google_service_account_key|allUsers|allAuthenticatedUsers|roles\/(?:owner|editor|run\.admin|storage\.admin|cloudsql\.admin)|invoker_iam_disabled\s*=\s*true/,'Receipt-only candidate must never add destructive, anonymous or broad permissions');
   assert.equal((infra.match(/CRANKDOC_ERASURE_RECEIPT_SERVICE_ENABLED/g)??[]).length,1);
   assert.equal((infra.match(/CRANKDOC_ERASURE_RECEIPT_IAM_VERIFIED/g)??[]).length,1);
   if(url.pathname.endsWith('/production-erasure-receipt.tf')){
    assert.match(infra,/var\.production_erasure_receipt_release_approved/)
    assert.match(infra,/595097064602/)
    assert.match(infra,/104396924259521537767/)
    assert.equal((infra.match(/CRANKDOC_ERASURE_PRODUCTION_RELEASE_APPROVED/g)??[]).length,1)
   }
  }else assert.doesNotMatch(infra,/CRANKDOC_ERASURE_RECEIPT_SERVICE_ENABLED|CRANKDOC_ERASURE_RECEIPT_IAM_VERIFIED/,'Only independent gated receipt service may configure its own runtime flags');
 }
 const infra=readFileSync(new URL('../../infra/gcp/main.tf',import.meta.url),'utf8');
 assert.match(infra,/disabled_user_deletion\s*=\s*true/);
});
