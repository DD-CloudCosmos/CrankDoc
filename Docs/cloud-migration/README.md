# CrankDoc — full Google Cloud migration

**Status: isolated Google Cloud staging deployed; production migration not yet cut over.** On 24 December 2026 David explicitly chose to move **all** of CrankDoc, including authentication, storage and data, to Google Cloud; do not activate the old Supabase account release. Keep the existing production Vercel deployment and the original Supabase project operational until the new stack is verified. Do not incur charges or alter DNS until the project, region, pricing and cutover plan are approved. No source credentials or private document content belong in this repository.

## 1. Target architecture

| Existing | Target | Design |
|---|---|---|
| Vercel / Next.js | Cloud Run, Belgium (`europe-west1`) | One stateless Next.js container; request-based billing; minimum 0 instances, initial capped maximum 3; immutable image by digest in Artifact Registry. Size and concurrency validated by load test; no VM or permanently paid worker. |
| Supabase Postgres 17 | Cloud SQL PostgreSQL 17 in Belgium | Preserve IDs, JSONB trees, relationships, indexes, constraints and pgvector. Backups and point-in-time recovery, deletion protection, private VPC connectivity and Cloud SQL connector; dedicated runtime roles rather than owner/superuser. Production machine size and zonal versus HA require a priced decision. |
| Supabase Auth | Google Identity Platform / Firebase Auth | Email/password and verified email, Google and Apple social login where correctly configured. No users currently registered in source, so no password-hash migration is needed provided recheck remains zero. Map verified Firebase subject to a separate internal UUID. Don't trust email or browser-supplied UID as owner. |
| Supabase Storage | Two Cloud Storage buckets in Belgium | Separate public-reference objects from private manuals; uniform bucket-level access, public access prevention and service-mediated delivery. Public route only permits reference objects; never expose or make private manuals public. Preserve object bytes, keys, metadata and access classification; audit any external URL. |
| Runtime secrets / Vercel env | Secret Manager | Only the intended workload identities access secrets. No service-account key files, database credentials in frontend JS, .env files, image layers or GitHub, nor broad roles. |
| Vercel preview CI/CD | GitHub Actions + Workload Identity Federation + Artifact Registry / Cloud Run | Pull requests run unit, integration, and container tests without credentials. A dedicated deploy job uses short-lived federation; production requires protected branch and explicit environment approval. Staging and production separate projects or equivalent genuinely isolated IAM and databases. |
| Domains | Google-managed TLS and custom-domain routing | Validate staging run.app URL before any DNS switch. Use supported TLS routing and price any load balancer before choosing it. Keep domain registrar/DNS unchanged until final cutover; retain TTL/record inventory for rollback. |
| Existing provider-specific analytics | Cloud Logging/Monitoring (or explicit no-analytics choice) | Remove Vercel-only Analytics and VERCEL_ENV coupling in target, collect minimal operational health data; never log auth tokens, notes, private manuals, passwords or credentials. |

### Cost guardrails

Cloud Run request billing can scale to zero; its free-tier credit is priced relative to US-central1 and not a promise of zero cost. Identity Platform's standard email/social methods have a 50,000 monthly-active-user free tier on current published pricing (verify account/project). Cloud SQL has continuous compute/storage/backup costs even with no app traffic; shared-core tiers do not include the Cloud SQL SLA. A dedicated-core single-zone production DB with tested backup/PITR is a reasonable early-product baseline, but actual Belgium pricing and HA trade-off must be reviewed. Budget notifications are alerts, not a hard cap. No unbounded autoscaling or always-on compute. Sources: [Cloud Run pricing](https://cloud.google.com/run/pricing), [Cloud SQL pricing](https://cloud.google.com/sql/pricing), [Identity Platform prices](https://cloud.google.com/identity-platform/pricing), [Cloud Run regions](https://cloud.google.com/run/docs/locations), [Cloud SQL extensions](https://cloud.google.com/sql/docs/postgres/extensions).

## 2. Source verification (read-only 24 December 2026)

- Source is PostgreSQL 17.12, about 17 MB for whole database, pgvector 0.8.0, installed uuid-ossp and pgcrypto. `match_document_chunks` is SECURITY INVOKER. Preserve schema, extension compatibility and vector semantics; do not blindly copy Supabase-managed schemas, vault, roles, extension-owned functions or default grants.
- Public tables: motorcycles 20; diagnostic_trees 119; dtc_codes 664; service_intervals 264; technical_documents 34; motorcycle_images 20; recalls 45; glossary_terms 220.
- Private tables: document_sources 212; document_chunks 334; extraction_jobs 0. These must remain inaccessible from public app requests.
- Supabase Auth users: **0**. Recheck immediately before the final source freeze; if this changes, stop and plan explicit account migration.
- Storage: motorcycle-images public 15 objects / 9,473,392 bytes; technical-docs public 18 objects / 74,604 bytes; service-manuals **private** 14 objects / 104,309,916 bytes. Total 47 objects / 113,857,912 bytes. The target must not transiently expose private manuals. Source counts are inventory, not proof of content equality; use SHA-256 manifest at actual export.
- Synced workspace tables are **not** on source production; their schema exists in draft PR #39 (head a804a7a). Adapt to Identity Platform; use original path/revision integrity tests. Current published app is account-free. The old draft's auth/preview UI remains preserved and must not be activated against the source.

## 3. Application refactor — do not emulate insecure shortcuts

1. Replace server-side Supabase/PostgREST calls with explicit typed PostgreSQL data repositories and bounded connection pools, parameterized SQL for values, allowlisted columns/ordering, distinct read-only catalogue and privileged admin roles. All database traffic server-side. Do not build a generic client-exposed SQL API or disable RLS. Preserve catalogue/diagnosis search, general fallback, recalls date sorting, glossary and DTC pagination. External NHTSA results, if cached, only through a tightly scoped trusted writer; never grant a public reader write privileges.
2. Implement Identity Platform with Google, Apple, email/password, confirmation, reset and sign-out. For server rendering, use verified Firebase ID token to issue explicit HttpOnly Secure SameSite session cookie, CSRF protected same-origin login endpoint, recent auth check, verifySessionCookie with revocation checks where required. Keep provider config fail-closed; hide unconfigured OAuth controls. Enable actual email and verify provider redirects in staging. Apple may need an enrolled developer team and separate provider setup; no unapproved spend. [Session cookie guidance](https://firebase.google.com/docs/auth/admin/manage-cookies). Apple and Google redirect and account-linking tests required, including cancellation and private relay email. Never link accounts merely on an unverified email.
3. Create internal UUID owner in `app_users` with unique verified Identity Platform UID; use stable UUID throughout garage and job tables. No direct browser access to SQL. Scope every request by authenticated owner as well as Postgres RLS; set owner context transaction-locally with parameters, never per pooled session globally. Use separate narrowly granted app role, not table owner; force RLS on private tables. Preserve composite foreign key owner/bike associations and compare-and-swap revision; verify two identities cannot read/write/delete each other's data by changing path or body.
4. Inventory URL-bearing columns and actual object references; rewrite only exact original storage host/path into approved app media routes after copying corresponding bytes. Keep external URLs unchanged and identify broken or private references. Public routes stream only two approved namespaces; restrict MIME and path traversal, safe cache headers and nosniff. Private manual listings remain behind authorised admin with separate service IAM/data role; no raw manual URL accessible without authorization. RAG private reads require admin and query embedding validation.
5. Cloud Run configuration uses server-only runtime settings with ADC or IAM database auth; browser-visible Firebase config is non-secret, built for the correct environment. Remove legacy provider environment variables, Supabase SDK/storage URL dependencies, Vercel Analytics and host-specific preview gate only after all native routes are migrated and tested. Keep public app guest-first; account data not cached in service worker or public CDN.

## 4. Data migration, validation and cutover (required, in order)

- Secure access: use authenticated GCP CLI in owner-approved project; Cloud Console gave HTTP 403 in Fred's browser, so no GCP change is possible there. Verify active account/project/billing without showing any credentials. Identify an approved dedicated migration operator and a source Postgres connection using least-privilege temporary credentials; store secrets in secure password mechanism/Secret Manager, never chat/source. Approve expected recurring costs and budget alert before creating anything.
- Provision staging (no production DNS). Use approved IaC, review plan and apply only scoped project. Make staging IAM-private initially, give access to test identities. Establish project-level budget alerts and capped Cloud Run instances. Test actual backups + restore and limited roles, not just IaC syntax.
- Snapshot: read-only `pg_dump` with PostgreSQL 17 client using source schema as truth (not an old migration replay). Verify encrypted backup at rest and write integrity hashes. Export all 11 public-schema tables, including three private ingestion tables, function metadata and extension versions. Exclude managed auth/storage/vault schemas and provider grants from target restore; export Storage object bytes separately using read-only authorised access and preserve SHA-256 and MIME. Never put source DB dump or manual bytes in Git or logs. Keep private bytes private in transport and destination.
- Restore schema/data in staging with explicit compatible extensions; use reviewed restore list rather than broad `--clean`. Translate provider-specific roles and policies into least privilege target roles; never grant PUBLIC, never create placeholder service-role BYPASSRLS to make imports succeed. Confirm source/destination table IDs, row count and deterministic per-row digest before any deliberate URL transform. For URL transform record mapping and compare expected canonical rows. Validate every DB-to-object reference; compare each file SHA-256 and byte count. Preserve original IDs/trees/embeddings, constraints, vector search; compare representative result order and distances. Record inventory and discrepancies; zero unexplained differences required. No deletion/reset or synthetic recreation of missing production data.
- Real staging tests: browse exact/model-general guides, search and fault-code/recall/glossary endpoints, circuit explorer, printable references, offline guest and install, admin manual inventory (anonymous access denied), representative RAG private query. Create two authorised test accounts, Google and email/password verification/reset, Apple if configured, owner isolation, physical bike CRUD, notes/photos, device A→B case sync, stale-write conflict, logout/back, deletion, inaccessible offline, ownership constraints. Verify 360/390/430px mobile view and keyboard. Run current full tests, integration against real Cloud SQL, container smoke and IAM/storage negative tests. No production signup in these tests.
- Final freeze: inventory updates and any new source users/objects; pause source writes/admin ingest for a short maintenance window, repeat export/integrity checks and final delta. Don't make irreversible data edits. Test production Cloud Run on run.app private endpoint with final config, verify SSL cert and health; ensure account callback domains correct. Only then approve traffic cutover and enable real signup. Keep old site/database intact and read-only during rollback retention.
- Rollback: until new account writes begin, restore DNS to verified previous records and revision if health checks fail. Once new accounts/jobs exist, reverting to old backend without preserving those writes would lose records: freeze writes, reconcile/migrate new records before switching. Keep old backups and source with no automatic shutdown; explicitly retire Vercel/Supabase only after accepted parity, days of stability, billing checks, and user approval.

## 5. Acceptance checklist

- [ ] Approved GCP project/region, price estimate and resource cap
- [ ] Terraform or equivalent reproducible configuration reviewed, pinned and applied to staging
- [ ] Native app repositories, native auth and native storage fully implemented
- [ ] Separate staging and prod service accounts, scoped DB and bucket IAM, Secrets Manager
- [ ] Source snapshot and restore validated; object hashes and canonical data match
- [ ] Database isolation, role grants, CAS and integrity tests; live OAuth & email tests
- [ ] CI, container and mobile user-flow smoke tests
- [ ] Backup restore drill and monitoring/billing alert checked
- [ ] Final freeze/delta, valid TLS, environment-specific callback URLs, DNS approval
- [ ] Production smoke, old stack retained for rollback then approved decommission

## 6. Implemented preflight and target database access

- `scripts/cloud-migration/source-inventory.sql` queries source counts and bucket metadata only.
- `scripts/cloud-migration/snapshot-db.mjs` generates table-level canonical PostgreSQL 17 digests in a read-only repeatable-read transaction. Requires a secure approved DB connection and writes a new 0600 manifest, never row contents; it has not been run against the live database (no direct credential configured).
- `scripts/cloud-migration/verify-manifest.mjs` compares complete source/target manifests including all 11 table digests, exact object bytes/digests/MIME/access, and zero pre-launch identities. Eight tests cover mismatches, private classification, missing/extra records and path traversal. A manifest is a verification artifact, not a backup.
- `scripts/cloud-migration/sql/01-native-access.sql` and `02-native-workspace.sql` are candidate target-only migrations. Require explicit session guard, reject managed auth/storage schemas and old policies; provision non-owner/no-login group roles with FORCE RLS, private admin-only vector RPC, and Identity Platform subject-to-UUID map with transaction-scoped identity. Preserve original physical-bike/synced-case constraints and trigger. No provider credentials or DB passwords in SQL. App roles must be deliberately granted to distinct runtime principals in target.
- `scripts/cloud-migration/test-native-access.mjs` passed on isolated PostgreSQL-in-WASM using PGlite 0.6.4. Tests new-target guard, least privilege and private vector-function permission (signature-compatible test fixture only, not real vector results), owner identity, transaction-local context, cross-owner denial, path and model scope, CAS, protected deletion and account-delete cascade. Before launch, repeat on actual Cloud SQL and actual pgvector with role-specific service connections.

No hosted SQL changes, GCP resources, billable infrastructure, data transfer, or DNS changes are made by this branch. Native app/SDK conversion, storage copier with content verification, reproducible deployment config, provider registration and hosted QA remain outstanding.

## 7. Native workload foundation (candidate code)

- Native Identity Platform session endpoint and SDK helpers: server verifies recently-issued verified-email ID token and revocation, exact origin and CSRF token, issues HTTPS-only HttpOnly session cookie, rejects anonymous/unknown provider; Google/Apple redirect helpers require same-origin authDomain, not a cross-site workaround. Email/password, registration, recovery and logout helpers included. The current account screen and workspace actions are not yet wired to these helpers; both provider and infrastructure flags default OFF. Do not enable until native account UI and repository integration is complete and live redirect/recovery/confirmation tested. Service worker/private route handling explicitly excludes native session and reserved Firebase auth paths.
- Native Cloud SQL connector uses ADC and private IP with IAM DB authentication, bounded pool, static role per transaction and parameterized verified subject scoped with set_config(..., true). Internal UUID owner is resolved in the same transaction. Transaction failure rolls back; rollback failure discards connection. Public and private admin roles separated; public workload cannot use private admin function. Existing app routes still need porting.
- Native Storage copier compares all bytes via SHA-256, verifies bucket's approved project number, region, uniform access and public access prevention before fetching private data for copy mode; no overwrites, content mismatches fail. Source and target manifests can be independently generated and combined with DB manifest. New reference-only media route validates namespace, key and MIME, denies private namespace and executable types, sandbox CSP for SVG. No copy or actual destination access yet.
- Terraform candidate in infra/gcp pins google provider 7.32.0 and requires explicit billable approval, project, tier, availability, frontend origin; creates private network, PostgreSQL 17 IAM DB users, separately private buckets, minimum-scope session role, separate public/admin workload service accounts; Cloud Run containers/traffic/signup gated off by default. Local Terraform fmt and signed provider initialization succeeded; schema validate failed at sandbox plugin handshake, so repeat validation in authorized workstation. No plan/apply and no budget charge.
- Tests: full existing + identity/transaction suite 1,181 tests passed; additional media path suite 3/3; TypeScript clean and lint 0 errors. Native route provider and hosted storage copy have not been tested end-to-end. Native public catalogue/API repositories, account UI/workspace integration, private admin and ingestion paths, image build and actual staging remain necessary.

## 24 December — native runtime and staging preparation

David approved a separate, temporary staging environment, €10 spending target (budget notifications are not a cap). A dedicated project has been created and linked to approved billing, with a staging-only €10 budget alert, and required APIs enabled. No Cloud SQL instance, Cloud Run service, storage copy or production change has been made. Validate the IaC plan on the authorized workstation before creating resources. Production requires its own cost and cutover decisions.

- Native Cloud SQL catalogue and workspace repositories are wired into the application; native hosting fails closed instead of silently querying Supabase. Native account form, cookie sessions, verified identity, job revision checks and the separate private admin reader are wired. Same-origin OAuth helper mount routes through a constrained internal rewrite; provider configuration and real redirects still require hosted verification. Next 16.5.2 security update, standalone Google container build, staging noindex, no Vercel Analytics on Google builds.
- Actual in-process PostgreSQL tests cover owner isolation, row policy, idempotency, compare-and-set, protected delete and public search. Full test suite 1,191/161, type check, lint and standalone build passed. Local disabled-auth smoke: liveness 200, readiness 503 (no database), reserved helper 503 (off), admin 404, robots disallow. This is not a hosted migration result.
- Source URL inventory: 18 motorcycle image references, 15 unique source bucket keys, all 18 match source objects; other catalogue URLs are bundled `/images`, `/illustrations`, `/diagrams`, `/docs`, `/manuals` or null. Private `document_sources.file_path` is provenance (173 non-URL strings; 39 external URLs), not an instruction to expose private files. After exact raw row/object digest parity, run `rewrite-reference-urls.mjs check` and `apply` only on approved target with a verified object manifest. Expected 18 rewrites as of source inventory; external/bundled references and private provenance unchanged. Recheck source immediately before transfer; fail on unknown/missing objects. Record pre/post checks separately. Eleven manifest/URL tests passed.
- Remaining migration gates: direct source database and private storage read credentials supplied securely by owner/operator, real target schema and byte restore; hosted account/OAuth/email/owner-isolation QA; native ingestion/operator routines to replace legacy Supabase maintenance scripts; staging deployment, restore exercise, monitoring, budget verification and production cutover. No live data or identity configuration activated yet.

## Temporary staging rehearsal and transfer checkpoint

On 24 December the isolated staging project was provisioned via the validated Terraform plan, after David approved temporary spending with a €10 project-specific budget alert. The project is distinct from the original production GCP project. Cloud SQL PostgreSQL 17 (private network, encryption, zonal shared-core test tier, backup/PITR) is running. The two storage buckets are private with uniform access, public access prevention and versioning. The 47 objects (113,857,912 bytes; 33 reference, 14 private manuals) were downloaded from the authorized source, independently read back from target, and matched by SHA-256, size and MIME. No production data was modified. A separate private transfer bucket held the guarded restore; its temporary Cloud SQL storage grants are to be removed after validation. The app IAM identities and Identity Platform configuration were provisioned with signup disabled. No public Cloud Run service or production DNS cutover yet.

The source export used the authenticated Supabase CLI in an isolated local container runtime: explicit source project, schema `public` and `--data-only --use-copy`. The original SQL dump is preserved privately, not committed. `prepare-raw-restore.py SCHEMA.sql DATA.sql SOURCE-DB.json OUTPUT.sql` produces a separate transaction for this **reviewed** dump; source manifest is an array of table name/count/SHA entries plus `auth.users` count (zero). The script removes source grants, ownership/policies and trigger bypass, retains the actual schema and constraints and checks all 11 table digests inside the restore transaction. Rehearsal passed on real PostgreSQL 17.12 with 1,932 source rows. The actual Cloud SQL import finished without an operation error; independent count/digest export was started, but its final verification is still pending. Do not equate transport completion with migration parity.

Once independent raw database export and both storage manifests match, build a second target-only transaction using `MIGRATION_SOURCE_URL`, `MIGRATION_GCP_PROJECT_ID`, `MIGRATION_TARGET_CLASS=gcp-staging`, and `MIGRATION_EXPECTED_REFERENCE_COUNT` with `node scripts/cloud-migration/prepare-target-access.mjs COMBINED-SOURCE.json COMBINED-TARGET.json OUTPUT.sql`. It rechecks source row digests on the target, maps only verified public asset keys (18 source image references on the current snapshot), installs the new native policies and workspace tables, and grants the two existing IAM database principals only the intended SET ROLE memberships. The private document key and content never become public. Review and rehearse the transaction before applying; actual runtime role/auth tests remain mandatory. 14 standalone manifest/URL/gate tests pass. No production credentials, dumps, private keys or manifests belong in Git.

Staging recovery: on a transport interruption, first inspect Cloud SQL operations and remote Terraform state. Only remove the exact stale state lock after verifying the prior apply has stopped; import the already-created resource rather than recreating it. Re-plan and verify no replacements/deletions. Identity Toolkit uses the approved project for API quota (`billing_project` and `user_project_override`). Do not change unrelated local gcloud configurations. Once staging is idle, stop billable SQL compute and remove temporary transfer grants; preserve source and production unchanged.

### Native curated catalogue and media operator

Reference changes use the separate `crankdoc-reference` Cloud Run job and
the `crankdoc_reference_operator` PostgreSQL group. It has no access to rider
workspaces or private service manuals, no delete privilege and no ability to
overwrite reference assets. The old Supabase seed and media scripts are only
for legacy recovery; do not run them against the native environment.

- Enable the separate identity and private reviewed-content input bucket with
  `reference_identity_enabled`; apply `05-native-reference-operator.sql` as
  the native database owner with the exact migration target guard.
  Grant the group only to the reference job IAM database login, with
  `WITH INHERIT FALSE, SET TRUE`.
- Deploy an independently built, immutable `Dockerfile.reference` image
  with `deploy_reference_job` and `reference_image`.
  Default command `verify` reports public catalogue counts only.
- `inspect --table <table> --id <uuid>` returns a row fingerprint.
  Prepare a version-1 JSON manifest of typed, reviewed row changes with
  expected prior hashes (null only for a new ID), based on the source
  schema and tests in `scripts/native-reference/patch.ts`.
- Upload reviewed content to the private input bucket under `reviewed/`.
  Pin the exact object generation and SHA-256. Run
  `patch --object <key> --generation <generation> --sha <sha256>` first;
  this is a read-only dry run. The same command with
  `--apply yes --approved-content yes` commits the checked changes in one
  transaction, refusing stale fingerprints. Review and approve content before
  applying. No automatic scraping or batch deletion.
- For authorized public reference media, use
  `asset --object <key> --generation <generation> --sha <sha256> --destination <key>`.
  Dry run verifies the format; explicit approved apply adds only a new object
  or accepts an identical existing one. Upload media before a referencing
  catalogue patch. Private/manual assets belong solely in the maintenance flow.
- The private input bucket expires reviewed inputs after seven days;
  preserve approved manifests and checksums in the release record separately.
  Production provisioning requires separate approval and a native target guard.


### Reproducible staging-only container submission

`scripts/cloud-migration/submit-native-stage-build.py` submits a reviewed exact
Git tree/commit to the existing native Cloud Build identity, using explicit
project/account, file allowlists, an immutable artifact tag and exact private
source generation. It never deploys or changes IAM. Production builds additionally
require the exact reviewed production project using `--production-project-approved` and, for the web image, the reviewed `--approved-production-origin` matching the public browser config. Invoke with `--project crankdoc-staging-... --account
<approved-user> --tree <40-character-sha> --kind crankdoc|maintenance|reference`.
For the web build only, provide a temporary JSON via `--public-config` with
`SITE_URL`, `FIREBASE_API_KEY`, `FIREBASE_AUTH_DOMAIN`, and `FIREBASE_APP_ID`
(the non-secret Firebase browser config, not an admin or provider secret).
Use the reported build ID to verify SUCCESS and obtain the image digest;
review a Terraform plan before applying the immutable digest. Operator builds
take no browser configuration. Source uploads have a one-day lifecycle.
GitHub Actions remains the source/PR test gate. Future CI federation and
production deployment require separately scoped, approved identities.

### Preserve browser-local guest work before changing origins

The production app currently responds at `https://crankdoc.vercel.app`.
Browser-local guest garage, diagnosis history, notes and photos are scoped to
that origin and are not part of Cloud SQL or storage migration. The new
`/guest-transfer` route provides an explicit, browser-local JSON backup and
previewed restore. It exports only recognized guest keys, excludes account
credentials, never uploads or clears the old origin, and leaves conflicting
records unchanged. Imported diagnostic paths still pass the original
guide-revision and path guard when opened; an incompatible guide is not silently
resumed.

Before switching or retiring the old hostname, release the compatible
guest-transfer route on the old origin, and prove a fictional previously saved
guest case and photo can be exported there and restored on the new origin.
Leave the old export route available during the transition. Do not silently
redirect away from the only origin where existing records can be recovered.
A real public domain cutover and old-origin retirement require owner approval.

### Production front door and recurring cost gate

The native infrastructure includes a disabled-by-default production-only
global external Application Load Balancer. Certificate preparation is separated
from traffic activation: set `production_certificate_preparation_enabled=true`
only in a separately approved production project; review and add its precise DNS
authorization CNAME without changing the existing website A/AAAA/CNAME records.
Wait for the Google-managed certificate to become ACTIVE. Only with explicit
cutover approval set `production_frontend_enabled=true` and
`allow_public_invocation=true`; Cloud Run public-workload ingress then accepts
only internal and load-balancer traffic. The private admin remains IAM-only and
is never in the load balancer. The HTTPS frontend uses TLS 1.2+, no shared CDN
caching of private responses, and a separate canonical HTTPS redirect on port 80.
Smoke-test the real certificate, origin and app via the reserved IPv4 before
updating traffic DNS. Preserve existing DNS records and their TTL for rollback.
The three mock-provider Terraform tests validate the staging-off, certificate-only,
and approved production routing plans; no production resource has been created.

Indicative Belgium regional pricing, 24 Dec 2026, 730 hours/month, USD list
prices, before tax, currency conversion, old-stack overlap or usage:
- Cloud SQL Enterprise single-zone 1 vCPU ($30.149/month) + 3.75 GiB RAM
  ($5.11/GiB-month) + 10 GiB SSD ($0.17/GiB-month) = about $51/month.
- Two global external forwarding rules (HTTPS and HTTP redirect) at
  $0.025/hour each = about $36.50/month.
- Certificate Manager's first 100 certificates per project are free.
- Fixed database plus frontend baseline about $87.50/month; backups, Cloud Run,
  data processing/egress, image storage, logging, identity activity and AI calls
  are usage-dependent, so budget about $90–$110/month for low traffic, not a cap.
  A regional HA database would increase cost materially. No minimum Cloud Run
  instances, no committed-use contract and no external AI calls by default.
- Shared-core staging is unsuitable as a production SLA baseline.
  Google labels direct Cloud Run custom-domain mapping preview/not recommended
  for production. Firebase Hosting typically strips cookies other than
  `__session`; the existing secure session and CSRF cookie design depends on
  passing multiple cookies, so do not adopt it silently as a cheap shortcut.

Sources: [Cloud SQL prices](https://cloud.google.com/sql/pricing),
[Load balancer prices](https://cloud.google.com/load-balancing/pricing),
[Certificate Manager prices](https://cloud.google.com/certificate-manager/pricing),
[Cloud Run custom domains](https://docs.cloud.google.com/run/docs/mapping-custom-domains),
[Firebase Hosting cookie handling](https://firebase.google.com/docs/hosting/manage-cache).
Confirm the exact approved project billing currency and budget before provisioning.


### Approved production preparation

On 24 December the owner approved the estimated €85–€105/month low-traffic
production budget. Create a separate production project, use the same authorized
billing account with a project-specific €105 actual/forecast budget alert,
and retain a private versioned regional Terraform backend. Provision the
dedicated single-zone database, restricted runtime/operator/build identities and
private storage with public signups and the public frontend disabled. The
budget is an alert, not a hard cap. No source DNS or production traffic changes
without the final cutover review.

Recheck live source table digests, source auth count and storage inventory
before importing the exact verified snapshot; repeat the final source check
before cutover. Use the existing native release builder with
`--production-project-approved <exact-project-id>`; for the web image add
`--approved-production-origin <reviewed-origin>`. This validates the production
project and same-origin public browser config, uploads only selected reviewed Git
tree source, pins the object generation, uses the dedicated build account,
and never deploys. Never pass admin credentials or provider secrets into builds.
