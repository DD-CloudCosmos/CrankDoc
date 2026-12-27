# Restored data cleanup — source-only, isolated clone

The 25 December disposable rehearsal proved durable receipt creation, real
provider deletion, live SQL cascade, backup restoration and suppression replay.
An operator performed the restored-owner cleanup manually on the fabricated
identity. This successor generalizes that last step. It does **not** make a
production deletion or public registration ready, and it has no deployed IAM.

## Separate restoration roles

1. Close traffic and freeze intake, receipt writing and deletion work before
   obtaining the independent ledger inventory. Preserve the active database,
   independently retained receipts and audit evidence. Restore only into an
   isolated Cloud SQL clone; do not attach the public app or production jobs.
2. Establish receipt completeness across all recoverable backups/exports,
   independently reconcile writer audit records and retained object generations,
   then approve the expected manifest count and SHA-256. The digest covers
   lexically sorted JSON tuples of request UUID, UID, requestedAt, generation
   and receipt byte SHA-256. It is not a signature or proof of completeness.
   Do not generate the approval merely from the cleanup job's own listing.
   Restrict the inventory because UID is personal data.
3. Apply only genuinely missing 06–08 schema on the isolated clone under the
   reviewed migration role, then 09 with explicit gcp-staging-restore-cleanup
   migration guard. Verify exact instance and role, forced RLS, expected FK
   inventory, no extra runtime role membership, no other account data location.
   Never apply 09 to a live/primary database. No broad grants, no role grants
   to the replay principal or request/status/worker/public principals.
4. Replay the independent receipts with the separate restore role. Confirm
   all markers; if a marker conflicts, stop. The replay role cannot erase.
5. The separate restore-cleanup job uses its own ADC identity
   crankdoc-restore-cleanup, an isolated clone SQL IAM login with only
   crankdoc_erasure_restore_cleanup, and object get/list only on the receipt
   bucket. No Firebase permissions, no receipt writes, no original database
   connection. It takes no UID or arbitrary request ID. Exact approved clone
   and traffic-closed assertions from the restore config are required, plus
   CRANKDOC_ERASURE_RESTORE_CLEANUP_ENABLED=true, private-erasure-restore-cleanup
   workload, the exact Cloud Run job name crankdoc-erasure-restore-cleanup,
   and independently reviewed CRANKDOC_ERASURE_APPROVED_MANIFEST_COUNT and
   CRANKDOC_ERASURE_APPROVED_MANIFEST_SHA256.
   Entry point: restore-cli.ts cleanup --apply yes.
6. The job validates the entire bounded (10,000 receipts maximum) pinned
   generation inventory first. It verifies every marker before any cascade.
   Within each short SQL transaction it rechecks the exact immutable marker
   under the UID lock, physically removes only the scoped restored owner,
   and verifies owner absence. Database FK cascades remove associated bikes
   and diagnostics. The migration rejects unknown direct owner FKs or missing
   expected cascade constraints. Retest the exact schema and enabled triggers
   on the frozen clone; no schema or privilege changes during cleanup.
   An interruption may leave partial cleanup; rerun the same manifest and
   keep traffic closed. The separate role cannot create or change markers,
   change worker phases, query rider content, or contact the identity provider.
7. A successful result states trafficMayReopen:false. Independently inspect
   the actual restored database and compare control rows/counts; reconcile
   pending/completed marker progress against durable receipt and live
   identity state with a separately approved operator. No CLI/SQL phase
   advancement to work around an outage. Do not reconnect traffic until
   suppression, physical cleanup, identity state, roles, and latest receipt
   evidence are all verified. If an independently reconciled manifest cannot
   be obtained, remain closed; build a reviewed enumeration/checkpoint
   workflow rather than truncating or relying on a best-effort listing.

## Production gates still required

- Inventory retention for all recoverable SQL backups/PITR, manual exports,
  recovery copies, audit logs, original legacy provider backups, and support
  records. Agree a retention period for independent receipt evidence that
  covers the longest recoverable source and review access/expiry. No permanent
  retention lock without controller approval.
- Decide support identity verification after the original Firebase account is
  disabled/deleted; the existing fresh proof path helps only while the
  identity is active. Do not treat an opaque reference or email alone as
  sufficient verification; never collect a password or ID token by email.
- Review production-specific environment gates, migrations/ACLs, exact
  private receipt and worker IAM, fail-closed deployment, operational
  monitoring, and current legal notice before exposing owner deletion.
- Run a separately authorized hosted synthetic cleanup job on a new isolated
  clone from a pre-request backup. Demonstrate marker replay, missing/altered
  manifest refusal before deleting, ACL separation, exact physical cascade,
  repeat and interrupted resume, unrelated account preservation, private
  role/instance checks and default-off container smoke. The prior manual
  synthetic proof does not verify this new automation on Cloud Run.
- Public guest-only cutover and production account registration are separate
  release decisions. Keep existing access restrictions, no org policy change,
  no DNS change or real-account deletion based on these source changes.
