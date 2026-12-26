# Production erasure candidate and controlled rollout

**Source only.** A passing source build or an isolated restore rehearsal does
not authorize production access or a migration. The separate production guard
requires exact CloudCosmos production project ID/number, the canonical
crankdoc.com origin, approved support contact, exact receipt audience and
verified web service-account numeric identity, explicit
CRANKDOC_ERASURE_PRODUCTION_RELEASE_APPROVED=true, and all pre-existing
individual verification gates. The separate default-off production receipt-only Terraform candidate can set its own private service flags only after explicit staged approvals; public intake and worker flags are not provisioned. The Identity Platform production signup gate remains hard closed even if review flags are supplied. Staging behavior remains unchanged. A replaced service-account identity
requires review and code/config update rather than automatic trust.

## Database chronology

Verify primary/clone project, instance and role and compare migration history
before any SQL write. Never replay prior applied migrations. Run genuinely
missing 06 on the approved primary only, then use the production siblings of
07 and 08, with migration_target=gcp-production-erasure-approved and
production_erasure_release=yes, in the exact verified migration session.
Sibling tests prove identical role/ACL/RLS bodies to the unchanged staging
migrations; only the explicit target guard differs. The session flag is an
operator assertion, not a substitute for checking actual Cloud SQL identity.
Do not enable runtime role memberships yet. Production sibling 09 belongs only
on the isolated restored clone under gcp-production-restore-cleanup-approved,
never on primary, and requires the separate approval assertion. Verify ACL,
forced RLS, expected schema and role membership after each step.

## Retention and support decisions

As observed on 26 December 2026, the production Cloud SQL standard backup
configuration retains seven automated backups and seven days of point-in-time
logs, with deletion protection. Actual current backups are in EU; there is
also a manual pre-launch backup. Standard on-demand backups are retained
until removed ([Cloud SQL documentation](https://docs.cloud.google.com/sql/docs/postgres/backup-recovery/backup-options)).
Do not delete that baseline or promise seven-day account erasure from every
copy. The migration transfer bucket has seven-day deletion and seven-day
soft deletion; build input one-day deletion and seven-day soft deletion;
content input seven-day deletion, versioning and seven-day soft deletion;
Terraform state versioning and seven-day soft deletion. Verify object inventory
and whether these contain account data before deciding policy; keep original
legacy exports and provider backups in the scope review. Current global
logging buckets retain operational records 30 days and required audit records
400 days. Do not copy identity tokens, raw email, notes, photos or private
content into logs.

Recommendation: preserve the independent minimal receipt through the longest
recoverable copy of the deleted account, with an initially 30-day minimum
and **no automatic expiry or retention lock** until the controller reviews
backup/export lifetime and approving removal. A rolling review should retire
manual snapshots that contain account data only after separate operator
approval and assurance that availability/recovery obligations remain met.
Do not create permanent retention of personal or pseudonymous data by default.

Use the existing verified support mailbox, support@crankdoc.com. An owner
with a still-active Google identity can use the separate fresh proof route.
If the identity is disabled/deleted, that route fails closed. For an
authenticated request, recommend offering the verified contact for a minimal
completion notification: explicitly disclose the purpose and keep only a
restricted temporary contact artifact separate from app data and immutable
receipt evidence. Verify contact via an active Google sign-in before accepting
it; never accept an arbitrary email supplied after deletion. Disclose only
generic status/completion and the opaque reference, no diagnostic content.
Retire the temporary contact on verified delivery and defined retention review.
This is a proposed controller decision and implementation task, not a working
mail notification feature; do not collect contact data or send mail until
approved. If a person loses both active identity and receipt/reference,
support must establish a proportionate independent identity proof before
confirming account-specific information; never request passwords, ID/session
tokens or sign-in codes by email. Never reject a request solely because the
user doesn't know an internal UID. Keep a restricted rights-request queue;
document status, owner, dates and response deadline. GDPR Articles 12 and 17
require timely handling and appropriate verification; no compliance
certification is implied ([GDPR text](https://eur-lex.europa.eu/eli/reg/2016/679/oj/eng/)).

## Exact rollout sequence and release separation

1. Confirm isolated recovery candidate result, independent manifest audit
   procedure, retention/notice/support decision, and verify no open critical
   vulnerabilities. Review the current source, build and scan only required
   immutable images under an agreed cost scope.
2. Keep signup false and domain closed. The separate production-erasure-receipt.tf candidate mirrors staging role scoping without changing any staging resource address. Create only explicitly approved
   production independent receipt resources with private IAM, minimal
   create/get writer plus separate worker get-only and restore get/list-only.
   Review exact plan, including costs, and retain administrator/ledger
   permissions narrowly; no general project editor. First deploy and verify
   receipt service's private identity and exact audience before granting
   its sole web invoker. No public receipt endpoint. No user deletion or
   public intake merely because configuration is available.
3. Separately prepare worker dedicated job identity and exact conditional
   invocation. Do not allow arbitrary target UID or public job invocation.
   Decide monitored queue, least-privilege operator and completion path.
   Test private app readiness, guest and same-origin OAuth on production-like
   host; before opening signup, verify actual production privacy role and
   receipt path without real account destruction. Do not create real
   accounts just for testing.
4. Production frontend: existing Cloud Armor host/rate policy attached;
   WAF SQLi/XSS currently preview, backend request logging disabled. Review
   privacy-safe bounded sample rate/retention for WAF tuning and costs before
   enabling logs; don't advertise preview as enforcement. Verify HTTPS,
   no direct run.app bypass, admin/receipt private, public auth endpoints
   bounded, no public manual paths, VIN disabled, Google OAuth redirect
   exact and password disabled. Google's supported public Cloud Run
   configuration disables only the public web service's invoker check
   while restricted ingress/default URL denial and Cloud Armor protect
   the edge ([public access](https://docs.cloud.google.com/run/docs/authenticating/public),
   [ingress](https://docs.cloud.google.com/run/docs/securing/ingress)).
   No org-wide policy change. If organization explicitly requires invoker
   checking, stop rather than override it. Check exact Terraform diff.
5. The public domain switch is separate from signup activation. Use an
   explicitly approved DNS change after legal page and public guest
   validation; preserve existing legacy app as fallback and guest backup
   import/export. Keep accounts closed until the complete verified privacy
   workflow. A public guest-only release must make unavailable syncing
   clear, not show broken sign-in or imply that accounts are live.
6. Verify real mobile flow on canonical domain (landing, guest entry,
   diagnose, save/resume, garage, sign-in when enabled), responsive viewport,
   browser back/refresh and error handling. Track metrics without collecting
   unrelated rider information. Roll back by restoring previous version
   and DNS, not by deleting the native database or deploying stale schema.

## Private worker and operator queue candidate (26 December)

The independent receipt service is deployed privately; the production worker
and queue in this change are **source-only**. The production primary already
has 06–08 and the independent receipt writer's dedicated membership. Do not
repeat those migrations. Never apply 09 to the primary: it is reserved for an
isolated restored clone. Migration 10 adds only a no-login metadata reader
after exact primary verification; it is not an intake or worker migration.

### Activation checklist

1. Reconcile production inventory from the actual project and current
   Terraform state; preserve the private receipt service and ledger.
   Worker source `production-erasure-worker.tf` is default-off. First
   review an identity and three unbound custom role definitions; no grant
   or login in that phase. Review actual inherited IAM before binding:
   the ledger gets receipt-prefix read only, SQL connector/login is
   conditional on the exact production primary. Firebase Admin
   `firebaseauth.users.get/update/delete` is project-wide (IAM cannot
   enforce the queued UID). Do not grant the role to the web, admin,
   receipt, support, or any general job identity. A dedicated service
   account, immutable code, exact queued request approval, no credentials
   file, no publicly callable job, and audited named operator are required.
   No IAM key, scheduler, or new operator/override grant is provisioned.
2. Build only the exact reviewed tree via the worker-specific build gate
   against the exact production project; the final Linux/amd64 image must
   pass the mandatory network-disabled container smoke before publication.
   Scan the exact immutable digest. No image tag or receipt/restore image
   may be deployed as worker. Never use QA fixture IDs in production.
3. Separately apply the guarded operator SQL membership script
   (`production/operator/grant-erasure-worker.sql`) only after checking
   actual instance, database, IAM login and role state. It grants the
   existing NOLOGIN database role with INHERIT FALSE, SET TRUE, ADMIN FALSE;
   no login can directly read the owner tables. The worker's forced RLS
   limits access to the exact queued request and phase; no direct bike/job
   grants, no receipt evidence mutation. Independently validate the
   effective privileges and preserve attached receipt read-only scope.
4. Only after these checks may the job be provisioned. One task, zero
   automatic retries, no persisted request ID and no default arguments.
   Default execution fails closed before database/provider access.
   Job readiness does not mean deletion intake is on. Confirm the
   exact service identity, job revision/digest, actual operator and
   project/organization inherited job permissions before any operation.
   Do not grant service-account impersonation merely to test it.
5. The operator queue, migration 10, is a separate no-login role with
   column-only SELECT access to opaque request UUID, request timestamp,
   phase and updated timestamp. It cannot see raw UID, receipt proof,
   provider state or user workspace. No memberships or readout transport
   are deployed by this change. For the initial low-volume workflow, use
   [Cloud SQL Studio with IAM database authentication](https://docs.cloud.google.com/sql/docs/postgres/manage-data-using-studio)
   rather than creating a second network-facing service or opening a public
   database address. The existing named project operator needs the documented
   Studio permissions already available to them, including query execution
   and IAM login; the source-only queue Terraform option creates only the
   separately reviewed named IAM SQL login, never extra project permissions.
   Verify the exact account and actual primary first, then use the guarded
   `production/operator/grant-erasure-queue-reader.sql` with that exact
   verified login setting to grant only the queue reader role (INHERIT FALSE,
   SET TRUE, ADMIN FALSE). No prior workspace, general reader or provider
   permissions are allowed on that login. Studio uses fresh sessions per
   query execution; run the whole bounded transaction together. The provider
   documents possible intermediate routing of SQL and results, so handle
   opaque request references as pseudonymous personal data and review that
   path before opening signup. Live Studio readout remains to be verified
   without widening IAM or public network access. Do not expose a list API
   to riders, public workload, shared dashboards, support logs or ordinary
   application logs. Run this read-only query in the verified database:

   ```sql
   BEGIN READ ONLY;
   SET LOCAL ROLE crankdoc_erasure_queue_read;
   SET LOCAL statement_timeout = '5s';
   SELECT q.request_id, q.requested_at, COALESCE(p.phase,0) AS phase,
          p.updated_at
   FROM public.account_erasure_requests q
   LEFT JOIN public.account_erasure_progress p USING (request_id)
   WHERE COALESCE(p.phase,0) < 5
   ORDER BY q.requested_at, q.request_id
   LIMIT 100;
   ROLLBACK;
   ```

   Review oldest requests first. If more exist, use bounded pagination,
   not an unbounded export. Keep the opaque reference in the restricted
   rights-request record; do not attach raw identity or garage information.
   Missing phase means not yet durably receipted. Phase 1 means receipt
   confirmed; phases 2–4 mean processing, and only phase 5 means verified
   complete. Review request chronology, exact scope and independent
   receipt proof before authorizing an individual execution.
   A request ID is not a bearer credential or permission to delete
   an arbitrary account. The worker revalidates all state, receipt
   digest/generation and chronology before provider/workspace mutations.
   Explicit approval per queued request is still required: use the same
   UUID as approved request environment override and `process --request-id
   <opaque-uuid> --apply yes` argument only after checking the actual
   reviewed job and selected request; do not change unrelated job config.
   Never invoke with an arbitrary UID, email, a newly invented request,
   or a guessed UUID. On failure keep access suppressed, investigate the
   exact phase/ledger, and retry the same verified request only; never
   mark completed simply because an execution returned.
6. Support: use the existing private support mailbox, restrict access
   to the controller's designated operator, and receive requests through
   the authenticated intake/recovery workflow after release. For support
   contact, do not request password, ID token, private diagnostic content,
   or Google sign-in code. Receipt reference alone is not identity proof.
   Accept a previously verified contact only under the disclosed
   controller workflow; if identity is already deleted, verify ownership
   proportionately before confirming status or sending completion.
   Record deadline, request reference, operator, verification result and
   generic completion date, not unnecessary personal details. Do not
   promise automated completion contact; its separate limited retention,
   access and delivery procedure still needs implementation/verification.
   Respond promptly and record the actual verified status, escalating
   exceptions rather than claiming success.
7. Recovery: use only an independently restored isolated clone, reviewed
   exact backup and independent receipt manifest. Replay suppression
   before any restored workspace connection; confirm exact UID marker
   and then run separately scoped physical cleanup on the clone after
   independent manifest/proof checks. Verify unaffected data and no
   restored stale owner recreation. Do not reopen public traffic simply
   because markers replayed or a cleanup job passed. The ledger has
   minimum retention but no automatic expiry until recoverable copies
   and controller policy have been independently audited. Preserve the
   no-public-traffic rollback and do not replay previous live Terraform
   plans or migrations.

## Installed-mobile cutover smoke (separate from account erasure)

Manifest identity is pinned to the original same-origin root ID and the
start URL is the public landing, not the private workspace. A self-contained
static offline page is pre-cached even if the native root response is
private/no-store. Public diagnostics are cached only when response headers
allow; private workspace, garage, account and auth remain network-only.
Use the isolated `node scripts/cloud-migration/test-offline-launch.mjs`
browser fixture (set `CHROME_PATH` to an existing Chrome executable if
Playwright's browser is not installed) for a real Chromium offline routing
check with no real account or data. This does not establish full app
hydration or an installed Android cold launch.

Before public cutover, open the candidate on Android, install it, load a
public diagnosis while online, fully close it, switch to airplane mode, and
reopen from its icon. Verify the offline message and any available loaded
diagnosis, then reconnect and check normal guest/sign-in/workspace flow.
Never cache a signed-in workspace to make the cold launch pass. For existing
Vercel installs, export guest records at the old origin and import at the
new domain before replacing the old icon; a same-origin manifest ID cannot
transfer the installed origin or browser-local guest records. See
[Chrome manifest identity](https://developer.chrome.com/docs/capabilities/pwa-manifest-id)
and [PWA origin migration](https://developer.chrome.com/blog/seamless-pwa-origin-migration).

## Completion proof after provider erasure (source-only)

For the initial rollout, avoid creating a second email/contact database.
After a freshly verified own request or an authenticated recovery receives
its independently confirmed durable receipt, the server can issue a private
completion code (`cd1`, opaque UUID, expiry and full HMAC-SHA256 signature).
The code is a separate read-only bearer proof, not the opaque reference
alone. It discloses only generic processing/verified-complete status; no
UID, email, receipt proof, provider details, bikes or diagnostic content.
No code record, new per-rider contact field, or plaintext secret is stored
in the database. It cannot initiate deletion, authenticate a session, or
recreate an account. Final status is phase 5 only; missing/invalid state
fails closed. A verified phase 5 refers to account/active data deletion,
not deletion of user downloads, guest data, or every backup on that date.

- Verify production/staging exact target and separately reviewed rate limit
  and role before enabling. The existing Cloud Armor rule for
  `/api/gcp/erasure*` throttles by source IP (40/minute); before public
  activation verify it actually applies at the sole public ingress and
  cannot be bypassed via direct service URL. Token entropy is provided by
  a dedicated random 32-byte server-only signing key in Secret Manager,
  never a browser variable or a Firebase/session credential; no key is
  generated or deployed by this source change. Separate environment keys
  and signed project/origin prevent cross-environment replay. Keep key
  access solely to the authorized public runtime; don't expose the key
  to build args, Terraform output, source, logs, or operational chat.
- Set an explicitly reviewed validity period from 30 to 120 days
  (recommend 90 initially), consistent across the active proof window.
  The code's expiry is signed; it isn't tied to the Google identity,
  and completion checking can remain on independently of new intake.
  Do not rotate or shorten the active key/validity period casually during
  this window. For scheduled rotation, maintain verified old-key
  validation until issued codes expire or deploy a reviewed key-version
  design. If compromise is suspected, disable proof immediately,
  rotate, and use the proportionate manual support workflow; don't
  disclose status to a caller solely on a reference. This is a bearer
  secret: users should copy it privately, never email it. UI holds code in
  memory only, never URL, analytics, local/session storage or logs.
- Migration 11 creates only a no-login metadata role: column SELECT of
  request_id/phase on progress, forced RLS scoped to the verified opaque
  request UUID. The separate operator membership script is exact production
  web IAM login only, INHERIT FALSE / SET TRUE / ADMIN FALSE; no provider,
  queue-wide, receipt writer, owner or arbitrary UID privileges. Verify
  actual primary, schema, role and membership before enabling flags.
  Status-only POST is bounded (256 bytes), exact Origin, no query-string
  tokens, no cookie/session, no redirect, no mutations, no-store.
  Invalid/expired/bad scope/missing state produces generic unavailable;
  DB failure is sanitized. The code is verified before a database
  connection is acquired, and only the single request phase is selected.
- Initial controller procedure: authenticated receipt acknowledgment
  with request reference and optional private completion code; user can
  reach the status page without sign-in after the provider identity is gone.
  This proof supplements, and is not by itself a promise of proactive
  controller response or GDPR compliance. Provide a proportionate reliable
  support route via the existing verified mailbox for lost/expired code
  and exceptional requests. Use an existing verified support contact only
  when voluntarily provided and independently verified before deletion;
  keep any temporary contact in the restricted rights-request workflow,
  purpose-limited and retired after verified notice. No actual contact
  collection, mail automation or duplicate email store is activated here.
  Review pending queue daily in the restricted Studio login, record
  receipt/completion/deadline and notify through the available verified
  channel as required. Escalate a lost response/reference/failed receipt
  rather than blaming the caller or recreating a Google identity.
- Before enabling production account registration, verify secret and
  flag wiring, status route access with exact proof, expiry/tamper rejection,
  no provider/session calls, no leakage to caches/logs, no public worker
  invocation, actual exact synthetic end-to-end status after identity
  removal, and the support/retention procedure. Do not execute real
  deletion just to verify the production route.

Signing-key configuration is also source-only and split into phases in
`infra/gcp/erasure-completion.tf`: first a user-managed replicated Secret
Manager secret definition in Belgium, then secret-level access solely to the
existing public runtime, and only then a separately verified runtime flag
with exact numeric existing version. Never add a Terraform secret-version
resource or key variable. An authorized operator can generate a random
32-byte base64url key directly into the Secret Manager import stream using
the exact verified target project; never print it, use a command argument,
or save it in the local checkout. Inspect version metadata and scope, not
secret contents. The runtime references that version only (not "latest").
The production runtime gate requires the real front-door edge policy,
existing protected staging IAP is allowed for private QA only. Neither
secret access nor completion verification authorizes incoming deletion
requests, worker execution, production registration or public cutover.

## Production Google branding and public terms gate (verified console)

26 December: production Google Auth Platform is External / In production,
with zero users under the displayed cap and no configured sensitive or
restricted scopes; the Verification centre says data-access verification is
not required but branding is not being shown. Branding name CrankDoc and
support@crankdoc.com are present, crankdoc.com is an authorized domain,
but homepage/privacy/terms URLs are blank and branding verification is not
submitted. This is separate from stage sign-in and the hard-closed Identity
Platform production signup. The Search Console work-account welcome page did
not show an existing verified domain; verify ownership under a project
owner/editor before submitting. Per [Google's authentication policy](https://developers.google.com/identity/verification/authentication-policy-compliance)
a public canonical homepage, privacy/terms links and domain verification
are needed for brand verification; [the published review workflow](https://developers.google.com/identity/verification/authentication-verification)
describes the separate review. Do not request extra scopes, switch audience
or submit an incomplete brand verification. Set actual canonical links
after the public pages are reachable; never enter a parked or private URL
as if it were the public production homepage.

The draft free-service terms page and discreet footer link are source-only
and gated by separate controller review and effective date. Terms do not
waive mandatory consumer rights or claim a paid subscription exists.
Review legal/operator/contact fields before publishing: the Belgian FPS
Economy [company website identification guidance](https://economie.fgov.be/nl/themas/online/elektronische-handel/verkoop-internet/bedrijfswebsite-en-accounts-op)
says online sales/service providers need appropriate identification and
contact details, including a telephone number where applicable. Existing
support email and company contact form are approved; check which business
contact telephone is required for the actual free service scope before
public cutover and never publish a personal telephone without approval.
[EU digital service protections](https://eur-lex.europa.eu/eli/dir/2019/770/oj)
and Belgian consumer rules may apply depending on service/processing.
Any later paid offer requires separately reviewed purchase information,
clear pre-contract terms/acceptance, cancellation and applicable rights.
This draft is not legal certification or a binding agreement accepted
on the operator's behalf.

For Android mobile QA, use the actual shared canonical link in the normal
browser. An embedded viewer may fail Google's [supported sign-in guidance](https://developers.google.com/identity/siwg/best-practices);
never weaken authentication to accommodate an embedded browser. Guest-only
public cutover can be separate from public registration while branding
and account erasure readiness are still under review.
