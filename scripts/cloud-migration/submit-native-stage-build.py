#!/usr/bin/env python3
"""Build a reviewed Git tree on isolated GCP, never deploy or modify IAM."""
import argparse
import hashlib
import json
import re
import subprocess
import tempfile
import urllib.request
from pathlib import Path

PATHS = {
    "information": ["Dockerfile.information", "Dockerfile.information.dockerignore", "information-site/server.mjs", "information-site/server.test.mjs", "information-site/site.css", "information-site/workshop-hero.webp", "information-site/icon.svg"],
    "crankdoc": ["Dockerfile.gcp", ".dockerignore", "package.json", "package-lock.json",
                 "next.config.ts", "tsconfig.json", "postcss.config.mjs", "src", "public", "data"],
    "maintenance": ["Dockerfile.maintenance", "Dockerfile.maintenance.dockerignore", "tsconfig.json", "tsconfig.maintenance.json",
                    "scripts/native-maintenance", "scripts/cloud-migration/sql/04-hosted-workspace-rollback-smoke.sql", "src/lib/rag"],
    "reference": ["Dockerfile.reference", "Dockerfile.reference.dockerignore", "tsconfig.json", "tsconfig.reference.json", "scripts/native-reference"],
    "erasure-receipt": ["Dockerfile.erasure-receipt", "Dockerfile.erasure-receipt.dockerignore",
        "scripts/native-erasure/receipt-runtime/package.json", "scripts/native-erasure/receipt-runtime/package-lock.json",
        "scripts/native-erasure/config.ts", "scripts/native-erasure/database.ts", "scripts/native-erasure/ledger.ts",
        "scripts/native-erasure/workflow.ts", "scripts/native-erasure/image-smoke.mjs", "scripts/native-erasure/receipt-config.ts",
        "scripts/native-erasure/receipt-caller.ts", "scripts/native-erasure/receipt-intake.ts", "scripts/native-erasure/receipt-service-cli.ts",
        "src/lib/gcp/request-body.ts"],
    "erasure-worker": ["Dockerfile.erasure-worker", "Dockerfile.erasure-worker.dockerignore",
        "scripts/native-erasure/runtime/package.json", "scripts/native-erasure/runtime/package-lock.json",
        "scripts/native-erasure/config.ts", "scripts/native-erasure/database.ts", "scripts/native-erasure/ledger.ts",
        "scripts/native-erasure/workflow.ts", "scripts/native-erasure/image-smoke.mjs",
        "scripts/native-erasure/cli.ts", "scripts/native-erasure/identity.ts"],
}
public_keys = ("SITE_URL", "FIREBASE_API_KEY", "FIREBASE_AUTH_DOMAIN", "FIREBASE_APP_ID")
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("--project", required=True)
parser.add_argument("--account", required=True)
parser.add_argument("--tree", required=True, help="exact reviewed 40-character Git commit or tree SHA")
parser.add_argument("--kind", choices=PATHS, required=True)
parser.add_argument("--public-config", type=Path, help="JSON with only the four public browser settings")
parser.add_argument("--production-project-approved", help="Exact reviewed production project ID; no deployment permitted")
parser.add_argument("--approve-receipt-build", choices=["staging-only","production-private"], help="Separate owner-approved exact receipt image build; no deployment")
parser.add_argument("--approve-worker-build", choices=["production-private"], help="Explicit exact private production worker image build, never invocation")
parser.add_argument("--approved-production-origin", help="Exact separately reviewed HTTPS production site origin")
args = parser.parse_args()
stage = bool(re.fullmatch(r"crankdoc-staging-[a-z0-9-]{1,14}", args.project))
production = bool(re.fullmatch(r"crankdoc-production-[a-z0-9-]{1,9}", args.project)) and args.production_project_approved == args.project
if not (stage or production) or not re.fullmatch(r"[a-f0-9]{40}", args.tree):
    parser.error("Exact isolated project and reviewed Git object required; production needs explicit project approval")
if args.kind == "erasure-receipt":
    approved_stage = stage and args.project == "crankdoc-staging-20261224" and args.approve_receipt_build == "staging-only"
    approved_production = production and args.project == "crankdoc-production-20261224" and args.approve_receipt_build == "production-private"
    if not (approved_stage or approved_production):
        parser.error("Receipt image requires separate approval for exact private staging or production build")
if args.kind != "erasure-receipt" and args.approve_receipt_build:
    parser.error("Receipt build approval cannot be reused for another workload")
if args.kind == "erasure-worker" and not (production and args.project == "crankdoc-production-20261224" and args.approve_worker_build == "production-private"):
    parser.error("Worker image requires separate approval for exact private production build")
if args.kind != "erasure-worker" and args.approve_worker_build:
    parser.error("Worker build approval cannot be reused for another workload")
if stage and (args.production_project_approved or args.approved_production_origin):
    parser.error("Production approvals cannot be applied to staging")
if production and args.kind == "crankdoc" and (not args.approved_production_origin or not re.fullmatch(r"https://(?:[a-z0-9-]+\.)?crankdoc\.(?:com|app)", args.approved_production_origin)):
    parser.error("Production web builds require a reviewed CrankDoc origin")
if args.kind != "crankdoc" and args.approved_production_origin:
    parser.error("Operator image builds never receive a site origin")
environment = "staging" if stage else "production"
if not re.fullmatch(r"[^\s@]+@[^\s@]+", args.account):
    parser.error("Specify an explicit Google account")
project, kind = args.project, args.kind
gcloud = ["gcloud", f"--project={project}", f"--account={args.account}", "--impersonate-service-account=", "--quiet"]
tree = subprocess.check_output(["git", "rev-parse", "--verify", args.tree + "^{tree}"], text=True).strip()
if not re.fullmatch(r"[a-f0-9]{40}", tree):
    parser.error("Invalid tree")
source = subprocess.check_output(["git", "ls-tree", "-r", "--name-only", tree, "--", *PATHS[kind]], text=True).splitlines()
if not source or any(re.search(r"(^|/)(\.env[^/]*|[^/]*\.pem|[^/]*\.key|[^/]*\.tfstate[^/]*|[^/]*credentials[^/]*\.json|[^/]*service-account[^/]*\.json)$", x, re.I) for x in source):
    parser.error("Unexpected private or credential-like file in build scope")
if kind in ("erasure-receipt", "erasure-worker") and set(source) != set(PATHS[kind]):
    parser.error("Private erasure context must contain exactly the allowlisted files")
suffix = "stage" if stage else "prod"
tag = f"europe-west1-docker.pkg.dev/{project}/crankdoc/{kind}:{tree[:12]}-{suffix}"
dockerfile = "Dockerfile.gcp" if kind == "crankdoc" else f"Dockerfile.{kind}"
docker_args = ["build", "-f", dockerfile, "-t", tag]
if kind in ("erasure-receipt", "erasure-worker", "information"):
    docker_args += ["--platform", "linux/amd64"]
if kind == "crankdoc":
    if args.public_config is None:
        parser.error("Web builds require an explicit public browser-config JSON")
    cfg = json.loads(args.public_config.read_text())
    if not isinstance(cfg, dict) or set(cfg) != set(public_keys) or any(not isinstance(v, str) or not v or len(v)>300 or "\n" in v for v in cfg.values()):
        parser.error("Only exact nonsecret public browser config keys accepted")
    if stage and not re.fullmatch(r"https://crankdoc-web-[0-9]+\.europe-west1\.run\.app", cfg["SITE_URL"]):
        parser.error("Expected staging Cloud Run origin")
    if production and cfg["SITE_URL"] != args.approved_production_origin:
        parser.error("Production browser config must match the reviewed origin")
    if cfg["FIREBASE_AUTH_DOMAIN"] != cfg["SITE_URL"].removeprefix("https://"):
        parser.error("Expected matching same-origin Firebase auth helper")
    cfg.update(FIREBASE_PROJECT_ID=project, CRANKDOC_ENVIRONMENT=environment)
    for k, v in cfg.items():
        docker_args += ["--build-arg", f"NEXT_PUBLIC_{k}={v}"]
elif args.public_config is not None:
    parser.error("Operator image builds never receive browser config")
docker_args.append(".")
# Use exact source generation in the request, private one-day input bucket.
with tempfile.TemporaryDirectory(prefix="crankdoc-native-build-") as tmp:
    archive = Path(tmp) / "source.tgz"
    with archive.open("wb") as file:
        subprocess.run(["git", "archive", "--format=tar.gz", tree, *PATHS[kind]], stdout=file, check=True)
    checksum = hashlib.sha256(archive.read_bytes()).hexdigest()
    object_name = f"source/{tree[:12]}-{kind}-{checksum[:12]}.tgz"
    object_url = f"gs://{project}-build-input/{object_name}"
    subprocess.run([*gcloud, "storage", "cp", str(archive), object_url, "--if-generation-match=0"], check=True)
    generation = subprocess.check_output([*gcloud, "storage", "objects", "describe", object_url, "--format=value(generation)"], text=True).strip()
    if not generation.isdigit():
        parser.error("Cannot pin the source generation")
    steps = [{"name": "gcr.io/cloud-builders/docker", "args": docker_args, **({"env": ["DOCKER_BUILDKIT=1"]} if kind in ("erasure-receipt", "erasure-worker") else {})}]
    if kind == "erasure-receipt":
        # The bundled frontend rejects Dockerfile RUN --network=none. Execute
        # the identical final image with Docker networking disabled instead;
        # Cloud Build publishes images only after all steps succeed.
        steps.append({"name": "gcr.io/cloud-builders/docker", "args": ["run", "--rm", "--network=none", "--entrypoint", "/usr/local/bin/node", tag, "scripts/native-erasure/image-smoke.mjs", "receipt"]})
    if kind == "erasure-worker":
        steps.append({"name": "gcr.io/cloud-builders/docker", "args": ["run", "--rm", "--network=none", "--entrypoint", "/usr/local/bin/node", tag, "scripts/native-erasure/image-smoke.mjs", "worker"]})
    body = {"source":{"storageSource":{"bucket":project+"-build-input","object":object_name,"generation":generation}},
            "steps": steps, "images": [tag],
            "serviceAccount":f"projects/{project}/serviceAccounts/crankdoc-build@{project}.iam.gserviceaccount.com",
            "options":{"logging":"CLOUD_LOGGING_ONLY"},"timeout":"1200s"}
    token = subprocess.check_output([*gcloud, "auth", "print-access-token"], text=True).strip()
    request = urllib.request.Request(f"https://cloudbuild.googleapis.com/v1/projects/{project}/locations/europe-west1/builds",
        data=json.dumps(body).encode(), headers={"Authorization":"Bearer "+token,"Content-Type":"application/json","X-Goog-User-Project":project}, method="POST")
    with urllib.request.urlopen(request) as response:
        build = json.load(response)["metadata"]["build"]
    print(json.dumps({"tree":tree,"archiveSha256":checksum,"generation":generation,"buildId":build["id"],"status":build["status"],"tag":tag}))
