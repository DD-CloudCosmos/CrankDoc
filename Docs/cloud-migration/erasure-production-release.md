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
