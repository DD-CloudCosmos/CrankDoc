# Durable receipt-only intake candidate — staging source, default off

This supersedes the earlier unexposed intake foundation's activation design and
worker's phase-0 receipt creation. **Do not enable public signup, production
intake, worker execution or new IAM grants based on this code.** There is no
Cloud Run receipt service/job, ledger bucket, new role membership, endpoint
configuration, or feature activation in IaC. All new code explicitly accepts
staging only. The controller/privacy-contact, retention and legal review are
still outstanding. No actual provider/account deletion has occurred.

## What the candidate does

The owner-only `POST /api/gcp/erasure` and `/account/erasure` page return not found
unless all exact staging feature and private-service verification gates are
explicitly set, including an approved support address. Links are absent by
default. The explicit `DELETE MY ACCOUNT` confirmation is bound to the exact
session displayed on the page (HMAC using the protected session cookie;
no raw cookie, UID, email target or client owner ID is submitted), preventing an
account switch in another tab from changing the target. Fresh verified Firebase
session cookie/auth_time ≤5min, revocation check, exact Origin, constant-time
CSRF, POST, bounded UTF-8 JSON and exact schema are required to create a marker.
No legal compliance claims or promised deletion date. If sign-in is stale,
explicit sign-out/sign-in to the same account and reconfirmation are required.
The UI checks for an existing pending marker **before** offering sign-out;
a stale but still verified cookie can retry an existing own marker via the
separate SELECT-only `crankdoc_erasure_status` role/read-only transaction. It
cannot create a marker, submit a target UID, or consult provider state.

The confirmed owner create path commits the unique suppression marker first.
Private workspace access and new normal sessions are then blocked by the shared
UID lock and forced RLS, not by UI alone. The route calls the exact configured
private receipt service URL, passing only opaque request UUID. The service is
separately IAM-protected and independently verifies Google-signed ID token
signature, exact audience + fixed verified web service account email and numeric
subject (see [Cloud Run service authentication](https://docs.cloud.google.com/run/docs/authenticating/service-to-service)).
Web sends the same ADC-signed ID token via X-Serverless-Authorization for Cloud
Run IAM and intact Authorization for independent verification; no browser cookies,
Firebase token, owner UID or content forwarded. Fixed URL derived from the exact
verified staging project number and service name; HTTPS only, no redirects,
bounded request/response, no raw errors/tokens logged. Receipt service reads only
the queued request under its own scoped SQL role and shared request/UID locks.
It performs only phase0→1 via the independent create-only ledger, checks exact
current generation, hash and canonical bytes again (including retries), then
returns only matching opaque request UUID and `durable:true`. A missing/conflicting
record or unavailable ledger is never acknowledgment. No provider Admin SDK in
its minimal runtime dependency lock and no SQL owner/content rights.

Only after exact service success does web return **202 durably received**, not
completed deletion. Any failed call/invalid response returns **503 pending durable
confirmation** and the stable reference, not accepted durable receipt. If SQL
commit itself is uncertain, return generic unavailable; user checks existing
marker instead of assuming no request. The still-verified original cookie is
retained to recover interrupted/pending receipt responses; workspace suppression
still applies. UI clears other same-origin private views via existing non-private
session notification on pending/durable result, never claims to erase cached or
downloaded copies and never auto-signs-out on pending. Once durable receipt is
saved, explicit sign-out is available. If pending/durable response is lost, retry
with existing verified cookie checks own marker and re-verifies independent
receipt, and never creates new marker on stale session. If no marker exists,
retry returns not-requested; a new request again requires fresh confirmation.

After phase1 the separately approved private deletion worker may inspect and
verify the existing independent receipt using get-only ledger access; migration
08 revokes its receipt INSERT/proof metadata update rights and processErasure
refuses phase0. No automatic work is invoked by the public route or receipt
service. Subsequent provider disable/revoke, SQL cascade, deletion and absence
verification remain separately authorized staged worker operations.

## Exact future staging roles / service IAM (no resources applied)

- Apply only chronological 06, 07, 08 if genuinely missing on exact isolated
  staging target under migration operator, session guard `gcp-staging`, and
  review ACL/RLS after each transaction; never replay prior migration. 08 is
  staging-only and adds NOLOGIN status and receipt-writer roles. Verify no runtime
  login or public workspace membership of any erasure role. Verify role creation
  grants only expected migration operator administrative access, no superuser,
  bypass RLS, password login, role create, or broad SQL access. No feature env
  appears in existing IaC. Foundation app requires 06 before deploying native
  account path; 07 and 08 required before staged intake can even be considered.
- Future web login membership of request role only after intake approval
  (fresh verified UID insert/read own marker), and independent status role only
  (own request_id/UID SELECT, no INSERT/UPDATE/DELETE/progress access; read-only
  transaction). Never grant public login worker, receipt-writer or restore role,
  provider users.update/delete or storage ledger access, nor worker invocation.
  Existing web service account only `roles/run.invoker` on the single private
  receipt service, separate from deletion worker. No public receipt invocation.
- `crankdoc-erasure-receipt` Cloud Run service, dedicated receipt service account
  ADC (no key), verified ingress and IAM on (only exact staging web principal
  invoker); custom role Cloud SQL client/instanceUser + exact IAM DB login mapped
  only to `crankdoc_erasure_receipt_writer`. Scoped request UUID read and phase0→1
  proof-only update; no Firebase Admin permissions, content/owner SELECT/DELETE,
  provider snapshot fields or progress beyond phase1. No public endpoint/IAM
  bypass. Source startup requires private-workload, exact K_SERVICE/project
  number/DB/login/bucket, IAM verified flag and exact caller subject. Package
  `receipt-runtime` contains 156 locked records, no firebase-admin, no dev
  records. Build separately from the native web/worker after approval; do not
  include Firebase identity adapter or worker CLI in receipt image. The source
  entrypoint `node --import tsx scripts/native-erasure/receipt-service-cli.ts`
  fails closed without configuration; no Cloud Build registration yet.
- Independent private bucket `<project>-erasure-ledger` with uniform access,
  public access prevention and approved retention controls; receipt writer custom
  bucket object.create/get only (no list/edit/delete). Deletion worker object.get
  only and its previously reviewed provider get/update/delete role, dedicated
  private job, exact queued reference approval; no receipt/writer role. Restore
  separate get/list-only account, no Firebase rights, isolated marker replay.
  Restrict admins and review ledger retention and verifiable completeness; no
  locked retention commitment before controller/backup inventory decisions.
- Gate source config is staging only: exact `CRANKDOC_GCP_PROJECT_NUMBER`,
  project/identity origin and `https://crankdoc-erasure-receipt-<project-number>.europe-west1.run.app`
  approved URL/audience, exact caller account numeric subject verified from IAM;
  `CRANKDOC_GCP_ERASURE_REQUESTS_ENABLED`, `CRANKDOC_ERASURE_RECEIPT_IAM_VERIFIED`,
  `CRANKDOC_ERASURE_INTAKE_VERIFIED`, actual verified `CRANKDOC_ERASURE_SUPPORT_EMAIL`.
  Do not set these merely because tests pass. Production config is unsupported
  and needs a separately reviewed release successor after all gates.

## Support recovery and staging/recovery tests still required

If a user closes the browser before durable acknowledgment, while the verified
cookie remains, open the exact gated receipt page (also reachable from the account
screen) and retry status; no new marker is created. If the cookie has expired,
was cleared or the later private worker revoked/deleted it, ordinary session
issuance intentionally cannot reopen the suppressed workspace. Do not tell user
to sign out during pending confirmation. A user can contact the verified support
address with the opaque reference if saved. Support must not look up or disclose
status merely on supplied email/reference or request passwords, ID/session tokens
or one-time codes. Before release, implement a separately reviewed identity
recovery process (e.g. secure fresh Firebase ID proof for a receipt-only lookup,
never a new normal workspace cookie, while identity exists; when deleted,
controller-approved verification and minimal retained receipt proof). A trained
operator can retry exact queued receipt via receipt-only service after identity
verification, not invoke deletion worker to fix a receipt outage. **Full lost-cookie
support identity verification, SLA and controller notice remain release blockers.**

Parent's separate staging test of two existing web-role connections verified
advisory contention, different UID locks, explicit 55P03 timeout, rollback release
and cleanup with zero data fixtures. It does NOT prove committed-marker visibility.
For that test create an approved disposable isolated PostgreSQL test DB with
synthetic-only roles/identities and no real user records; apply 06–08 once, grant
the existing-equivalent web test login workspace only (plus separate status if
needed), and a distinct temporary marker-insert fixture login request role only.
No new membership for public production or actual staging web login. Fixture
writer begins transaction, sets synthetic UID, inserts marker under trigger lock;
web test connection starts READ COMMITTED, attempts same UID lock and waits.
Fixture writer commits; waiting web connection acquires and verifies own marker,
`crankdoc_current_owner()` null, no mapping/read/write or session-admission success.
Reverse order proves writer waits on an in-flight authorized workspace transaction.
Test same UID retry, unrelated B unchanged, timeout rollback, exact fresh binding,
status-only stale retry cannot create marker. Commit is required for visibility,
so destroy the disposable clone afterward (no Firebase mutations; no actual user
records, never delete marker in a live DB). Retest with real private staging receipt
service IAM, wrong/unsigned caller, missing/wrong audience/subject, disabled gates,
private URL mismatch, no web bucket access/worker invocation; create and verify
receipt, forced precondition conflict, outages before/after independent write,
response interruption, DB state commit failure and generation mismatch. Worker
phase0 must refuse, phase1 receipt verified, synthetic provider deletion later
under explicit separate approval only. Verify durable marker replay from pre-request
restore, separately approved restored-owner cascade and provider absence before
traffic is reopened; restore-only marker replay is not a completed erasure.
No claim of regulatory compliance or hosted end-to-end verification is made.

## Fresh provider proof for a lost session (separate source-only gate)

The optional `/api/gcp/erasure/recovery` POST and no-cookie recovery screen
require `CRANKDOC_ERASURE_RECOVERY_ENABLED=true` **in addition** to every
staging receipt/intake gate. A fresh Firebase ID token, exact Origin, bounded
JSON and CSRF are verified; token revocation and recent verified identity are
checked server-side. The token must originate from the same existing provider
identity; no client-supplied UID, email or request target. SQL uses only the
separate read-only status role. If no marker exists, nothing is created. If
a marker exists, the fixed private receipt service can confirm it; 503 preserves
pending without a false success claim. The browser uses in-memory persistence
and signs out of Firebase after the proof check. It never calls normal session
POST or receives a workspace session cookie. The receipt recovery path joins
the stricter auth rate-limit rule.

This partially addresses lost-cookie recovery only while the original provider
identity can still be freshly verified. It cannot verify a deleted or disabled
identity, and neither a request UUID nor a supplied email alone is an identity
proof. Before any real-account launch, define and test a controller-approved
verified support process to communicate completion, including what happens if
a response is interrupted before the user saves their reference and after the
provider account is deleted. Do not retain or transmit tokens, passwords or
codes; if minimal prior verified contact information is needed for completion
notification, document lawful purpose, restricted access, retention, and
actual workflow before collecting it. The private worker is manual and must
not be invoked until exact queued receipt and operator approval are verified.
No actual hosted provider sign-in/recovery, receipt or deletion is asserted
from these source-only tests. All features remain off.
