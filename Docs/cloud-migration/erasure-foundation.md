# Native account-erasure safety foundation (not a deletion release)

> Superseding staging-only source candidate: see [receipt-only durable intake](erasure-receipt-intake.md). It adds migration 08, a separate receipt writer and status role, and a default-off owner route/UI. Only the receipt writer creates/records receipt evidence; the deletion worker verifies it read-only and refuses phase0. Earlier descriptions of unexposed foundation and combined worker receipt writing describe the prior stage. No runtime membership or deployment is approved.

This change does **not** implement account deletion, revoke Firebase identities,
provide a user-facing request form, publish a privacy notice, or acknowledge
receipt to a user. Keep signup disabled; no public user data has been touched.
The internal request module is deliberately unreferenced by any route, client
component, or server action. The environment gate is absent from infrastructure
and off unless explicitly set, and no existing runtime login is granted the
new request role. The draft infrastructure also disables client-only Firebase
identity deletion to prevent an orphaned SQL workspace; do not enable signup
before a complete, verified coordinated deletion process is available.

## Migration order and transaction boundary

Apply **only** the new guarded `06-native-erasure-foundation.sql` to an isolated
native staging database after the earlier native migrations have been applied.
Do not replay 01–05. Review guard, ACL/RLS, role membership, current target and
backup first. Do not deploy the new application revision until 06 is present:
missing/unreadable suppression data intentionally fails closed for native
workspace access and new sessions. Public catalogue reads and logout are not
suppression-gated. Production rollout requires separate approval and tested
staging parity; no runtime login receives `crankdoc_erasure_request` membership.

The immutable request table holds only an opaque request ID, exact verified UID
and creation timestamp. Presence is a suppression marker, not a deletion or
completion status. Workspace can read only its own UID column and cannot write
markers; the NOLOGIN request role can insert only its own verified UID and read
its own request. Neither role receives owner-deletion permissions. Existing
owner mapping SELECT/INSERT policies are **replaced**, so the invoker owner lookup
returns no private owner when suppressed. A marker can exist without a workspace
and is not cascaded away when an owner is eventually removed by an independently
reviewed worker.

Every UID-scoped transaction uses explicit READ COMMITTED, a parameterized
transaction-local UID, and the same transaction advisory lock key (hash of UID,
seed 20261225). The marker INSERT trigger also takes that lock. The workspace
and session admission paths check suppression after the lock, before mapping
creation, private queries or issuing a session cookie. READ COMMITTED ensures
that a check after a wait sees a marker committed while waiting. A colliding lock
hash can serialize unrelated requests but does not transfer identity or access.
Lock timeout is three seconds and idle-in-transaction timeout fifteen seconds;
failed lock/check/commit returns no application success. Session issuance holds
the lock across the Firebase cookie mint call so a slow provider call can occupy
a pool slot; verify timing/error handling in hosted staging before signup.
A previously authorized read may already have handed data to a browser; no
server-side gate can erase already-rendered, downloaded, or device-local copies.

The internal request operation requires enabled public workload, exact Origin,
POST, bounded JSON, constant-time CSRF, explicit confirmation and a freshly
verified (revocation-checked, verified email and recent auth_time) session
cookie. It deliberately accepts no UID, owner ID or email target. The restricted
SQL role's unique UID key makes pending-marker retries deterministic. An internal
SQL receipt is **not** a durable user acknowledgement or successful deletion.

## Gates still required

- Dedicated authenticated private worker and least-privilege IAM: it alone may
  disable/revoke the exact queued Firebase UID, transactionally cascade-delete
  its owner row, then delete the Firebase identity; monotonic states/retries and
  explicit user-not-found handling. No arbitrary UID endpoint or content reads.
- Independent, private durable receipt/suppression ledger outside the SQL restore
  boundary. Do not activate intake before this exists. Restore/PITR replay of
  pending and completed markers with traffic closed; no reactivation or UID
  reuse. Confirm the longest recoverable backup/export lifetime before expiry.
- User confirmation/re-auth UX, receipt and verified support channel, realistic
  processing response commitment, controlled guest-local clear/export option;
  never claim remote deletion of user downloads or other devices' browser data.
- Accurate privacy notice reviewed by controller/legal adviser. Internal review
  inventory: live database region europe-west1; backup location EU multi-region;
  seven automated backups by COUNT and seven transaction-log days; an on-demand
  pre-account backup exists (expiry not established). Cloud Logging _Default is
  global, 30 days; _Required is global, locked, 400 days. Reverify configuration
  and all migration/export/support/provider copies before publication. These are
  not guarantees of a seven-day purge or exclusively Belgian processing.
- Actual two-connection PostgreSQL staging concurrency tests are still required:
  synthetic A workspace transaction holds lock, A request waits and commits,
  stale second A session/save checks after lock and is denied; reverse ordering
  and lock timeout/failure also fail safely. B accesses only B's records, a
  never-mapped UID cannot create mapping after request, repeated request has same
  ID. Verify cookie issuance/DB idle timeout and rollback behavior under real
  provider latency. PGlite verifies real SQL RLS/constraints and advisory lock
  syntax on one connection; mocked tests verify call order and failure handling,
  neither establishes multi-session timing behavior.
- Synthetic staging account restore rehearsal, no realm/provider deletion by the
  public browser, no exposed request without the completed gate, and full hosted
  sign-in, session renewal, logout and normal workspace behavior. Only then
  review opening public registration; this foundation is not release approval.
