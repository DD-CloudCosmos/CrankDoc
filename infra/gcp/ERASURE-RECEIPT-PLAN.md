# Erasure image and staging receipt candidate: disabled, not deployed

This is an isolated source review, not authorization to create a cloud resource,
change an IAM policy, grant a database role, invoke an erasure job, or activate
account deletion. Production, public registration, normal account data and
existing DNS are out of scope. The receipt candidate is limited to the exact
`crankdoc-staging-20261224` project with signup and anonymous invocation off, and
only independently approved **synthetic** fixtures. All new flags default false.
The receipt writer confirms immutable ledger evidence; it does not delete a user,
invoke a worker, or confer a claim about retention, privacy law or completion.

## Build candidate (no Linux/cloud build here)

The three Dockerfiles `Dockerfile.erasure-receipt`, `Dockerfile.erasure-worker`
and `Dockerfile.erasure-restore` use the previously reviewed official Linux/amd64
Node 24.24.0 executable and lock-derived isolated dependencies. The final image is
Google's non-debug nonroot `cc-debian13` distroless runtime at the exact AMD64
manifest `sha256:c1d567fe26771fdc8e105374fd74518b8c0b0835854e50002155f8bf0c5b3136`.
The official `nonroot` multi-arch index at review was
`sha256:147226966a55b5d45e282d5c504872f2b0abcc2ef2a3a7eba44f8e175f872bdd`.
The registry manifest, index, config and every layer had their content SHA-256
verified; the Linux/amd64 config declares UID 65532, Debian 13 libc and C++
shared libraries, CA bundle, and no shell/package manager in inspected layers.
This is not yet a signed-provenance or live Linux smoke attestation.

Before any approved build, verify the upstream distroless signature with the
[official instructions](https://github.com/GoogleContainerTools/distroless#how-do-i-verify-distroless-images),
confirm the exact index-to-AMD64 digest mapping, and retain the evidence. The
build stage uses the existing pinned official Node digest and the reviewed
lockfiles, with no secrets, floating apt upgrades or global npm in final image.
Receipt/restore have no Firebase Admin package or identity adapter. The worker
alone includes Firebase Admin. Each final image copies only explicit source
files, runs UID/GID 65532, and its network-disabled image smoke check exercises
actual Linux Node/CA/module imports, absence of common shell/package tools, and
credential-free entrypoint refusal. The worker/restore have no mutating default
command. Mac context installs and entrypoint refusal passed; actual final Linux
image compatibility, signature, vulnerability inventory and size remain gates.

Use a new empty review/build context for **one** approved image. From the exact
reviewed Git tree, select only that image's `Dockerfile.erasure-<mode>` and the
literal paths named by its `.dockerignore` allowlist, including the ignore file
itself. Inspect the archive file listing; do not submit the whole checkout,
node_modules, migration exports, environment files, private records, state or
credentials. Build with Linux/amd64 and BuildKit. The receipt helper runs the
identical built image via `docker run --network=none` before Cloud Build publishes
it, because the bundled Dockerfile frontend rejects inline `RUN --network=none`.
Worker/restore remain source-only and retain their inline smoke gates. Use the previously approved staging build identity if a paid cloud
build is separately authorized. Pin the resulting immutable digest and review
its scan/provenance before even considering deployment. Do not build receipt,
worker and restore together merely because the source exists. No new Cloud Build
triggers, scheduled jobs or paid scans are registered by this candidate.

## Separate staging approvals, in order (do not combine apply phases)

Use a restricted existing staging state/workspace, review every full plan and
estimated incremental cost, and obtain owner approval for each phase. A flag
or operator attestation is not a substitute for verified evidence. None of the
following is approved just because source and mock plans pass.

1. **Resources only** (`staging_erasure_receipt_resources_enabled`): explicit
   synthetic-only ledger retention/backup horizon approval and value required,
   plus owner-approved cost. Create the independent uniform-access private
   `crankdoc-staging-20261224-erasure-ledger` bucket, versioning, no lifecycle
   expiry, no forced deletion, protected Terraform lifecycle, non-locked
   explicitly reviewed minimum retention; create dedicated receipt service
   account and unbound custom role definitions. No API credentials, IAM bindings,
   SQL login, service or requester change. Do not lock retention irreversibly
   or infer the final retention policy: seven retained backups by count and
   seven PITR log days do not establish the oldest recoverable snapshot;
   on-demand backup expiry is unresolved. The dedicated synthetic stage bucket
   is not an approval to store a real user's UID. Validate actual permissions
   inherited from project/folder/org, bucket protection and cost.
2. **Receipt-only IAM** (`staging_erasure_receipt_permissions_enabled`): after a
   reviewed resource inventory, authorize the receipt identity only. At the
   exact ledger bucket and `requests/` object prefix, custom permission set
   `storage.objects.create` and `storage.objects.get` (no list, update, delete,
   overwrite privilege, bucket administration, unrelated bucket access). GCS
   create uses `ifGenerationMatch: 0`; app verifies canonical bytes, checksum
   and generation, and never overwrites an existing record. Cloud SQL connector
   custom role has exactly `cloudsql.instances.get`, `.connect`, `.login`, with
   the documented per-instance resource-name/service condition on staging
   `crankdoc-postgres`; no instance list, user management or database/admin role.
   Create only the exact Cloud IAM database login. No Terraform-managed SQL
   membership. Confirm the condition actually permits needed connector calls
   and denies unrelated instance access; confirm effective role inheritance and
   no ability to act as other service accounts. Do not relax conditions or use
   predefined broad grants if they fail; return to review.
3. **SQL and service verification**: separately authorized migration operator
   checks that chronological staging migrations 06–08 are present and role
   grants still absent; retires any temporary principal. If independently
   approved, grant ONLY `crankdoc_erasure_receipt_writer` to the exact receipt
   database login with PG17 `INHERIT FALSE, SET TRUE, ADMIN FALSE`; verify no
   membership of catalogue/workspace/request/status/worker/restore/admin or
   owner roles, forced RLS scoped to an approved opaque request, no cross-owner
   workspace reads or writes, and no provider credentials. No grant to the
   web login in this phase. Verify actual scoped IAM/SQL and synthetic fixtures
   before setting `staging_erasure_receipt_activation_verified`; keep that flag
   false otherwise. Separate service approval + exact scanned staging receipt
   image digest + `staging_erasure_receipt_service_enabled` can create only
   the single receipt service (scale 0–1, concurrency 1, 30s timeout). No caller
   IAM binding in this phase. The service uses the verified project's numeric
   project number and exact web account's numeric `unique_id`; no static keys.
   Google Cloud Run IAM is required (`invoker_iam_disabled=false`); service
   itself independently verifies the intact signed token, exact issuer/audience,
   caller email and numeric subject. The deterministic HTTPS URL is
   `https://crankdoc-erasure-receipt-<project-number>.europe-west1.run.app`.
   **Network ingress is ALL**, not private-VPC-only: the current staging web
   VPC egress is PRIVATE_RANGES_ONLY; moving this endpoint to internal-only
   ingress requires a separately reviewed internal route/Private Google Access
   or PSC design and cost. It is an IAM-authenticated service on its default
   HTTPS endpoint, not a publicly invocable service. No IAP, custom domain, LB,
   DNS or anonymous membership; confirm effective inherited Run permissions,
   HTTPS URL/audience and anonymous/unrelated caller denial. The independent
   token check must deny even a caller with inherited Run privilege. Verify
   resource reality before adding the caller.
4. **Caller IAM only** (`staging_erasure_receipt_invoker_enabled`): separate
   specific approval to grant `roles/run.invoker` on that receipt service to
   exactly `crankdoc-web@crankdoc-staging-20261224.iam.gserviceaccount.com`.
   No project-level invocation, `allUsers`, `allAuthenticatedUsers`, web-ledger
   access, new web Cloud SQL role, worker invocation or token-creator/key grant.
   The application's `CRANKDOC_GCP_ERASURE_REQUESTS_ENABLED` and
   `CRANKDOC_ERASURE_INTAKE_VERIFIED` remain absent/off, as do worker and restore
   gates. The public requester is not activated by this plan. Only after
   separately authorized synthetic service-to-service validation using an
   isolated invocation harness running the exact web identity (do not broaden
   impersonation access) may further intake work be considered. Exercise empty,
   wrong-caller, wrong-audience, stale/invalid token, unknown request, bounded
   body, duplicate generation, response-loss, ledger/SQL outage and retry;
   only synthetic request IDs/UIDs and no real identity deletion. Verify object
   creation, exact generation and receipt proof in the synthetic bucket; denied
   unrelated object list/update/delete/overwrite, SQL owner content, wrong
   workspace, and receipt-only stage transitions. Preserve failure states,
   suppression, and the ledger. Do not activate request UI or registration.

These phases are independently guarded in Terraform; the owner and operator
must review/apportion real changes separately. Terraform `validate` and mock
`plan` tests demonstrate source shape, not live IAM propagation or granted access.
Never force a plan through a failed resource/role guard. For a freeze, disable
new intake, revoke the service-specific invoker in a reviewed plan, stop any
private jobs, preserve evidence and retain the independent ledger. Do not toggle
resource creation flags to destroy a populated ledger or disable deletion
protection. Existing cloud resources may need accurate state import, not creation.

## Worker and restore IAM deliberately blocked (images only)

Do **not** create a worker identity or grant Firebase Admin permissions in the
current staging project if it holds any real or personal QA identity. Firebase
`firebaseauth.users.get`, `.update` (disable/revoke) and `.delete` apply across
the Firebase project; the source request scope is not an IAM per-UID permission.
Before a real hosted worker test, use a separately owner-approved dedicated
**disposable synthetic-only** staging project (fresh Firebase identities, exact
isolated DB and independent synthetic receipt ledger, no imported actual account
data) and review the exact project binding, revised runtime project guard and
budget. No production worker is supported by this source. Future proposed
worker account `crankdoc-erasure-worker` would have the exact three provider
permissions only (no list/create/session/admin), custom SQL connector/login
permissions restricted to its exact disposable primary instance, separate
`crankdoc_erasure_worker` constrained SQL role granted manually to that exact
login, and `storage.objects.get` only at the dedicated ledger `requests/` prefix.
No object creation/list/delete/update, no other buckets, no receipt writer role.
Neither the web nor the receipt identity may invoke, impersonate, deploy or
modify the worker. Keep the provider permissions ungranted until synthetic-only
security/retention/controller review and separate authorization. A one-task,
one-parallel attempt Cloud Run Job should have `max_retries=0`, no scheduler or
trigger, no mutating default, and no generally privileged operators. Review
precise job-level execution rights: prefer a separately identified execution
operator with `run.jobs.run` on the single immutable job only and no
`run.jobs.runWithOverrides`, deploy/update, token creator, secret or project-level
rights. A separate authorized deployment operator would configure the exact
approved queued opaque request ID and matching CLI args on a reviewed immutable
job revision, never arbitrary UID. Test rejection of disabled gates, wrong
project, wrong ID, unprepared receipt, missing/changed provider chronology,
interruption at each phase, explicit not-found verification and unrelated-owner
preservation. Owner permission to prepare this source is not permission to
invoke an irreversible identity deletion.

Restore must instead use a distinct `crankdoc-erasure-restore` identity, no
Firebase provider permissions or SDK, no worker execution, no write access to
ledger. A future custom ledger role is get at dedicated `requests/` plus list
only on the exact dedicated ledger bucket (GCS object-list access is bucket
scoped, cannot be restricted to a prefix by IAM, so the bucket must contain only
ledger evidence). A separate custom connector/login role would target exactly
one approved isolated `crankdoc-erasure-restore-<id>` Cloud SQL instance, never
primary or production. Manually grant only marker-replay SQL role to that login
with no content discovery/deletion or worker/request role. A separately named
restore operator and deployment approver, fixed reviewed instance and job
revision, no override rights, traffic explicitly closed and zero automated
retries/triggers. Require full synthetic ledger inventory and backup/restore
rehearsal, verified generation/canonical integrity and conflicting-marker
refusal. Replay suppression alone is NOT restored-owner cleanup; restore source
returns `trafficMayReopen:false`. Reopening requires separately designed and
verified restored-owner cleanup, intact ledger reconciliation, controller and
retention approval, and explicit release sign-off. Do not reuse the primary
worker against a restored database without a separately reviewed target guard.
