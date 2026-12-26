# Private erasure worker / suppression ledger candidate (source only)

> Isolated restore cleanup successor: [restored data cleanup](erasure-restore-cleanup.md). No production activation is implied; the new cleanup role is deliberately separate from both marker replay and the normal worker.

> Superseding staging-only source candidate: see [receipt-only durable intake](erasure-receipt-intake.md). It adds migration 08, a separate receipt writer and status role, and a default-off owner route/UI. Only the receipt writer creates/records receipt evidence; the deletion worker verifies it read-only and refuses phase0. Earlier descriptions of unexposed foundation and combined worker receipt writing describe the prior stage. No runtime membership or deployment is approved.

**Do not enable signup, request intake, a user-facing deletion UI, or grant any
runtime role membership based on this source alone.** No new service, job,
provider IAM binding, storage bucket, SQL migration or deletion has been applied.
The worker and restore commands explicitly accept staging only. Migration 07 is
also guarded staging-only and must follow the independently reviewed 06; never
replay earlier migrations. A reviewed production successor and separate staging
approvals will be required. Existing app/feature flag remain disabled; the
worker scripts and minimal 204-record runtime lock are not in any public image
or Cloud Build job path. They are source and test artifacts, not deployed jobs.

## Monotonic worker and independent receipt

The operator supplies one **opaque queued request UUID** plus explicit matching
approval. There is no email/UID argument, provider listing or arbitrary target.
The worker gets the immutable UID from the exact scoped queue row; presence of
that marker already denies workspace access. A dedicated DB client holds a
request-scoped session lock across work attempts; the separate UID transaction
lock is used in each short READ COMMITTED database transaction. No database
transaction is held while calling an external provider. Session locks release
when the dedicated client closes; stage CAS and idempotent external checks are
needed even if the connection dies between external work and SQL recording.

Phase 0: request/suppression exists, no external side effect.
Phase 1: the independent receipt object is written create-only (GCS
`ifGenerationMatch:0`), read back by exact generation, size/hash/canonical bytes
verified, and generation plus digest recorded in SQL. A precondition conflict
is accepted only if the existing object is the byte-identical receipt. Any
missing or changed generation after phase 1 stops work, not silently recreates
it. Receipt includes only exact project, opaque request ID, UID, request time,
and schema version. UID is pseudonymous personal information; restrict access.

Phase 2: retrieve exact Firebase identity, verify creation predates the request,
disable and revoke refresh tokens, re-read and confirm disabled and same
creation timestamp; or explicit `auth/user-not-found` only. Persist blocked or
absent snapshot. Unexpected re-enable/re-creation or changed chronology stops
processing for operator review. Transient errors never mean user absent.

Phase 3: reverify independent receipt and blocked/absent state; exact queued
owner row DELETE and phase3 advance in one SQL transaction. Existing foreign
keys remove bikes/jobs/notes/JPEG content. Scoped worker RLS permits owner UID
read only after block and DELETE only while phase2 for the exact queued UID.
The SQL trigger rejects phase3 while that owner remains. No rider content reads
or arbitrary owner update/delete grants.

Phase 4: verify owner absence and same blocked/absent identity, delete exact
Firebase identity if still present, persist deletion-attempt phase. A crash
between provider success and phase recording resumes with explicit not-found;
no new UID is selected. Phase 5: re-read provider and accept only explicit
not-found, verify owner still absent, commit completion. A completed retry
rechecks receipt and both absences; it does not delete a newly appeared UID.
SQL enforces monotonic phases and immutable evidence; the trusted private
adapter, not SQL alone, verifies external services. Do not manually advance
phases around errors. Do not reuse Firebase UIDs or re-enable suppressed users.

## Proposed infrastructure (not implemented; default unprovisioned)

A subsequent reviewed staging Terraform plan must create the following with
all feature/resource gates default **false** and no existing principal grants:

- Separate `crankdoc-erasure` Cloud Run job, no public endpoint or scheduling by
  default, one task/concurrency, only explicitly approved operator IAM invoke.
  Dedicated `crankdoc-erasure-worker` service account with ADC (no key files),
  private Cloud SQL connection and scoped IAM DB login. Only after explicit
  approval grant that login membership of `crankdoc_erasure_worker` (never the
  public, maintenance or reference login). No project Editor/Admin role.
- Custom project-scoped Identity Platform permissions only
  `firebaseauth.users.get`, `firebaseauth.users.update`, `firebaseauth.users.delete`
  for the worker account. They cannot be UID-limited by IAM, which is why the
  executable is restricted to the queued request, dedicated and private. Do
  not add delete/update permissions to the public session issuer. A compromised
  privileged worker remains a material residual threat. Never create UID reuse.
- Dedicated, uniform-access, public-access-prevention private suppression ledger
  bucket `<staging-project>-erasure-ledger`, independent of Cloud SQL backups;
  worker custom bucket permissions `storage.objects.create` and
  `storage.objects.get` only. No overwrite, update, delete or list authority
  for the worker; no public app access. Verify generation preconditions and
  full retention/restore behavior in actual staging. Restrict break-glass
  administrators and audit changes. The canonical hash proves byte integrity,
  not independent cryptographic authorization; exclusive trusted writer IAM and
  independently monitored ledger completeness remain critical. Consider separate
  project retention for production. Decide retention and any irreversible
  retention lock only with owner/legal approval, through longest recoverable
  source/export/backup lifetime; no seven-day guarantee.
- Separate `crankdoc-erasure-restore` job and service account, object get/list
  only on ledger (no create/delete/update), private isolated restore SQL login
  with `crankdoc_erasure_restore` membership only. No Firebase admin privileges.
  Neither service account is available to the public app. Actual provider/SQL
  IAM execution, immutable bucket retention, and authorized staging fixture
  consent must be separately reviewed and tested. Require exact version-pinned,
  minimal-runtime image build/scan before creating either job.

The source worker requires `CRANKDOC_ERASURE_WORKER_ENABLED=true`,
`CRANKDOC_ERASURE_ENVIRONMENT=staging`, actual `CLOUD_RUN_JOB=crankdoc-erasure`,
fixed staging project/instance/DB/user/bucket and matching
`CRANKDOC_ERASURE_APPROVED_REQUEST_ID` UUID; no downloaded credential files. Its
entrypoint is `node --import tsx scripts/native-erasure/cli.ts process --request-id <queued-uuid> --apply yes`.
Without those settings it fails before contacting a provider. The restore job
has a separate config gate, `CLOUD_RUN_JOB=crankdoc-erasure-restore`, exact
approved disposable restore instance `crankdoc-erasure-restore-*`, traffic-closed
assertion and distinct restore IAM user; entrypoint
`node --import tsx scripts/native-erasure/restore-cli.ts replay --apply yes`.
This deliberately cannot target the primary or production database. Cloud Run
and SQL IAM are the actual trust boundary; environment assertions alone are not
authorization. Application logs contain only generic completion/failure/counts,
not UID, email, contents, tokens or raw provider errors. Restricted service audit
logs can still contain target metadata and must be inventoried/retained properly.

## Restore and remaining blockers

The restore reader freezes intake/workers and traffic, lists receipt objects
under a fixed prefix, pins each generation, verifies size/hash/canonical project
record, and validates the whole bounded set (max 10,000) before applying markers.
Duplicate request IDs or UIDs, malformed/missing/conflicting records or a failed
listing stop the operation. Restore inserts exact original marker ID/UID/time
using a restore-only role and existing UID lock; conflicts stop, never overwrite.
Retries are idempotent. Return explicitly states `trafficMayReopen:false`.

Before reopening a restored copy: apply genuinely missing chronology, verify
independent ledger completeness against reviewed receipt checkpoints/logs and
retention inventory, replay suppression, and reconcile every pending/completed
marker with a separately approved isolated restore-cascade worker and identity
state. This candidate intentionally only replays markers on a restore clone;
the main worker refuses that clone, and the restore-only role cannot delete
content or act on Firebase. A separately reviewed restore cleanup target and
actual pre-deletion recovery rehearsal are still required; hiding restored
workspace rows is not proof of erasure. Do not reopen traffic merely because
marker replay passed. If recovery exceeds the bounded ledger size, design a
reviewed batch/checkpoint process, do not truncate records.

Before public intake can acknowledge a request, independently confirm its
receipt durable outside the SQL recovery boundary. The current unexposed
foundation produces an internal SQL marker only; the worker creates ledger
receipts later. A catastrophic DB loss before that ledger write could lose an
unacknowledged request. Implement and test durable intake acknowledgement,
recovery reconciliation and receipt/support UX before exposing anything;
never claim receipt or deletion on SQL input alone. Legal/controller/privacy
retention decisions remain outstanding. Run real multi-connection PostgreSQL
lock/race and Cloud Run staging IAM tests, provider disable/revoke/delete and
absence verification with approved synthetic accounts, GCS create/get/list and
no-delete checks, exact image scans, fault injection, and restore rehearsal.
Local mocked providers and single-session PGlite SQL tests establish state/role
logic, not real provider behavior, multi-session lock timing or regulatory
compliance. Keep public signup disabled.
