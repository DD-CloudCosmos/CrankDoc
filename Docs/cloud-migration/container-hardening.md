# Native container release hardening

## Pinned base and minimal final runtime

Cloud Run uses Linux amd64. The official Docker Hub Node 24.24.0 trixie-slim
manifest is pinned to `sha256:b44e0a7ec392495ac86efbc9de372f1924e45c4921257ff8692af039930cd2bb`.
The official Debian trixie-slim Linux amd64 base is pinned to
`sha256:110eb7328fd5fe79e6ffe98b9049db1d444f645f6978f5b3575aefdf998d4dea`.
Both manifest digests, Node's configuration/version and the identical first
filesystem layer were independently verified against public registry metadata.
The official image's Node ELF links libraries present in the identical Debian
base, including libc, libstdc++ and libgcc_s; the confirmed package comparison
showed no extra runtime TLS/system-library packages in the official Node image.
The final images copy only that official Node executable, application files and
locked dependencies into the clean Debian base, retaining the non-root node user
and existing commands. Node's bundled certificate roots are verified at build;
actual database/TLS/provider connectivity remains a hosted staging check.
Global npm, npx, Yarn, their dependency trees and Node headers remain in build
stages, not hidden in final image layers. The final image uses an immutable base
and intentionally runs no floating `apt upgrade`. Reassess after scanning each
new image; if an OS fix is still required, use a newer verified matching base or
review reproducibly pinned package updates. Rebuild and scan the exact digest.

CI and package engines align with Node 24.24.0. The private maintenance and
reference operators retain the reviewed `tsx` entrypoints and explicit PDF
support where needed; they install their own production-only manifests/locks.
Their 174 and 156 locked dependency records (including platform optionals)
reuse the main project's exact package versions, integrity hashes and registry
sources; no new dependencies are selected. Keep the two runtime lockfiles in
sync when upgrading shared dependencies. The native integrity test detects
version/integrity drift or unexpected dev dependencies. The runtime build runs
an offline synthetic PDF parse and reference-module smoke check as non-root;
the web build exercises the traced native image-optimization module.

## Release gate before public traffic

- Rebuild all three immutable images from the exact reviewed tree using the
  approved Linux amd64 build environment. Do not treat macOS Node24 tests or
  source lock audits as proof of Linux runtime compatibility or image safety.
- Confirm the build-time runtime checks passed (version, bundled roots, no
  global npm/npx/Yarn, web native image transform and both operator smoke
  checks). Verify non-root/default command in the built images.
- Privately run the hosted web readiness/catalogue/OAuth/media checks and
  scoped operator read-only verify commands; never authorize content mutation
  or paid external processing solely for a security smoke test.
- Scan each exact final image digest for library and operating-system
  vulnerabilities. Review severity, fix availability and reachability;
  remediate release-blocking results and repeat the scan. A clean application
  dependency audit is not a substitute for this scan.
- Confirm TLS trust and all required native libraries in the actual final
  image; retain previous immutable images only for controlled rollback and
  review their own security status. Keep production signup disabled until the
  wider security, account erasure and hosted auth test gates pass.

## Minimal signed runtime

The runtime is now the pinned Google-maintained Distroless CC Debian 13
nonroot Linux amd64 image. Verify its publisher signature with Cosign
(identity `keyless@distroless.iam.gserviceaccount.com`, issuer
`https://accounts.google.com`) before changing its digest. The Node build
stage remains pinned separately; only its executable and the reviewed app
dependencies enter the runtime. No shell, Perl, OS package manager, or global
npm tooling is needed in the serving images. Every final image executes a
nonroot Node/version/TLS/trust-root and writable-temp check, and rejects
unexpected shell/package-manager executables. The existing actual Sharp,
synthetic PDF and reference module checks execute inside the final image.
Hosted readiness, account flows, private operator checks and fresh image
scan are still mandatory; do not infer safety from a minimal base alone.
