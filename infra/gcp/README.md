# CrankDoc Google Cloud infrastructure candidate

Verified in isolated staging on 24 December 2026; no production cutover. Use a new dedicated project for each environment, with billing/account ownership verified and an explicitly approved region-specific cost estimate. This root requires project, environment, billable-resources approval, tier, availability and frontend origin. It creates private network, PostgreSQL 17 with IAM login and backups/PITR, two non-public buckets, registry, separate web/private-admin workload identities and Identity Platform. The app deployment and public signup/traffic gates default off.

Before plan: authenticate securely on the owner's authorized device. Set a remote encrypted/versioned Terraform state backend with restricted IAM in an approved project; do not commit local/remote-state credentials or .tfvars. Initialize and check pinned provider lockfile on a supported platform. Review full plan and cost estimate; no auto-apply. Budget notifications must be configured from the real billing account/currency before apply. Identity Platform state may need explicit import if already initialized; never attempt to overwrite a shared or existing project configuration.

Before creating service: complete native application refactor and snapshot verification. IAM Cloud SQL database users need explicit role grants by the migration operator: public principal can SET ROLE catalogue and workspace; private-admin principal can SET ROLE admin-read only. Neither gets ownership or administrative PG roles. Apply SQL only to the new target, validate RLS. Assign IAM user migration role only temporarily and revoke it after import. Build with correct public Firebase config and pinned image digest. Confirm actual Firebase Admin IAM permissions for session issuance/revocation in staging and use minimum service-specific role rather than granting admin/editor broadly; this candidate grants only firebaseauth.users.createSession and firebaseauth.users.get per Google’s Identity Platform IAM reference. OAuth provider secrets stay in secure project configuration, not Terraform/state.

OAuth redirects on mobile require same-origin Firebase /__/auth/ helpers (official redirect guidance: https://firebase.google.com/docs/auth/web/redirect-best-practices); configure and test a fixed same-origin helper route, not a cross-site redirect or blind app proxy. If considering Firebase Hosting rewrites, they strip all cookies except __session; this candidate's two __Host- cookies require direct Cloud Run HTTPS routing or a revised, tested single-cookie design. Cloud Run custom domain / Google-managed TLS and any load-balancer billing remain explicit deployment decisions. No DNS resources here.

Don't use this candidate to provision real resources before the full native app passes tests and the owner approves. Avoid using terraform destroy against a live environment.

Validation: Terraform 1.12.2 and pinned google/google-beta v7.32.0 providers verified. Isolated staging infrastructure was applied from reviewed plans and hosted QA is underway. Continue using remote state and explicit unchanged environment flags for subsequent plans.

### Native Firebase and controlled staging validation

The web application accepts a browser-restricted Firebase configuration, not a
server service-account key. The Firebase project, restricted browser key and web
app are managed by Terraform. OAuth providers must be enabled deliberately in the
correct isolated Firebase project with approved consent branding and exact domain;
provider secrets remain managed by Google and must never be copied into source.

Use the isolated Cloud Build identity from `build.tf` and a private build input
bucket with the `cloudbuild.gcp.yaml` template. Supply substitutions for the
immutable candidate image tag, exact HTTPS site URL/host, Firebase web app ID,
restricted browser API key and environment. The build request must use the
project-specific builder account; pin the resulting SHA-256 digest in Terraform.
Submit only reviewed application source; do not include migration exports,
Terraform state, `.env`, or credentials. The public browser key is not a server
credential and must be restricted to the two identity APIs and approved referrers.

First deploy both workloads with public invocation and native sessions disabled.
Confirm readiness and identity-scoped IAM; verify actual catalogue and reference
bytes, and refusal of private manual URLs. For private QA enable native sessions,
Google and the same-origin OAuth helper independently from self-service registration.
Only after checking that the admin service is private may its admin flag be enabled.
Do not enable Apple until its verified external provider configuration exists.
Keep `native_registration_enabled=false` until the release is approved after hosted
sign-in, isolated account records, sign-out and recovery are tested. Staging is not
production and no production DNS/traffic switches are implicit in a staging plan.

For an organization-internal browser QA link, direct Cloud Run IAP can be
explicitly enabled with `staging_browser_qa_enabled=true` on the staging web
workload, using the Google-managed IAP client and the approved QA principal list.
No external load balancer, anonymous invocation, or admin-workload public access
is needed. Perform ordinary CLI invocation tests before enabling IAP; it uses a
different identity audience. Verify Google IAP grants only approved identities and
anonymous access redirects to IAP rather than reaching the container. Continue to
require the app's separate Firebase session for private garage data.

### Native maintenance job

The private Cloud Run Job uses its own IAM database principal and private-manual
bucket reader. Its default command is read-only `verify`, with no LLM
credentials or automated schedule. It cannot be invoked through CrankDoc's web
or admin routes. Review and apply the target-only
`scripts/cloud-migration/sql/03-native-maintenance.sql` as a migration operator
after provisioning the new IAM database user; grant `crankdoc_maintenance`
only to that exact principal WITH INHERIT FALSE, SET TRUE. Never replay any of
these SQL migrations against the old provider. The maintenance role has
reference read, document source/chunk/extraction insert, and restricted status
updates; no catalogue writes, raw private workspace access, or deletes.

Build the operator image with `cloudbuild.maintenance.yaml` and pin its digest.
The default job invocation verifies actual vectors, self-similarity search,
row counts and private storage counts without publishing or logging content.
Use `catalogue-plan` to identify derived source coverage; select an exact item
via `embed --key …`. The `ingest` command requires an exact private Storage
object generation, source metadata and an explicit byte cap. `extract` requires
an exact completed source ID and extraction type, and stores structured
results for human review only. All write operations require `--apply yes`,
`--allow-external-processing yes`, explicit input byte limits, and externally
approved model processing rights and credentials. Configure any provider API
secret separately in Secret Manager, never in the app, source or plan logs.
Dry runs don't call model APIs. Do not overwrite or delete prior sources;
existing hash/source-key matches stop duplicate ingestion.
