# Separate source-only production receipt resources; never enable from
# successful tests alone. Stage resource addresses remain untouched.
variable "production_erasure_receipt_release_approved" {
  description = "Separate owner approval of this exact production receipt rollout, including budget. Does not authorize public intake."
  type        = bool
  default     = false
}
# SOURCE-ONLY receipt-service candidate. Separation from the deletion worker is
# intentional: no Firebase user permissions, worker/restore jobs, scheduler,
# SQL role membership or requester flags are provisioned here. All phases off.
variable "production_erasure_receipt_resources_enabled" {
  description = "Owner-approved production-only receipt identity, independent ledger and unbound custom role definitions."
  type        = bool
  default     = false
}
variable "production_erasure_ledger_retention_reviewed" {
  description = "Separate verified production ledger retention/backup horizon approval. Controller approval required."
  type        = bool
  default     = false
}
variable "production_erasure_ledger_retention_seconds" {
  description = "Explicitly approved production ledger minimum retention; no default or automatic expiry."
  type        = number
  default     = null
  validation {
    condition     = var.production_erasure_ledger_retention_seconds == null ? true : var.production_erasure_ledger_retention_seconds > 0 && var.production_erasure_ledger_retention_seconds <= 3155760000 && floor(var.production_erasure_ledger_retention_seconds) == var.production_erasure_ledger_retention_seconds
    error_message = "Provide an explicitly reviewed whole-number positive Cloud Storage retention period, or leave null."
  }
}
variable "production_erasure_receipt_permissions_enabled" {
  description = "Separately approved IAM grants for the dedicated receipt identity and its IAM database login only. No SQL role membership."
  type        = bool
  default     = false
}
variable "production_erasure_receipt_service_enabled" {
  description = "Separately approved receipt service deployment, not activation of account erasure or any worker."
  type        = bool
  default     = false
}
variable "production_erasure_receipt_activation_verified" {
  description = "Operator attestation after schema, exact scoped IAM, inherited-policy, manually reviewed SQL role, image and production release checks."
  type        = bool
  default     = false
}
variable "production_erasure_receipt_image" {
  description = "Exactly reviewed and scanned production receipt image digest; not a tag or another workload's image."
  type        = string
  default     = ""
}
variable "production_erasure_receipt_invoker_enabled" {
  description = "Separately approved exact production web identity as receipt service invoker after private service checks. Never anonymous."
  type        = bool
  default     = false
}

locals {
  prod_erasure_receipt_requested   = var.production_erasure_receipt_resources_enabled || var.production_erasure_receipt_permissions_enabled || var.production_erasure_receipt_service_enabled || var.production_erasure_receipt_invoker_enabled
  prod_erasure_receipt_context     = var.environment == "production" && var.project_id == "crankdoc-production-20261224" && var.billable_resources_approved && var.production_erasure_receipt_release_approved
  prod_erasure_receipt_retention   = var.production_erasure_ledger_retention_reviewed && var.production_erasure_ledger_retention_seconds != null
  prod_erasure_receipt_resources   = local.prod_erasure_receipt_context && var.production_erasure_receipt_resources_enabled && local.prod_erasure_receipt_retention
  prod_erasure_receipt_permissions = local.prod_erasure_receipt_resources && var.production_erasure_receipt_permissions_enabled
  prod_erasure_receipt_valid_image = can(regex("^europe-west1-docker\\.pkg\\.dev/crankdoc-production-20261224/crankdoc/erasure-receipt@sha256:[a-f0-9]{64}$", var.production_erasure_receipt_image))
  prod_erasure_receipt_service     = local.prod_erasure_receipt_permissions && var.production_erasure_receipt_service_enabled && var.production_erasure_receipt_activation_verified && local.prod_erasure_receipt_valid_image && var.deploy_application
  prod_erasure_receipt_invoker     = local.prod_erasure_receipt_service && var.production_erasure_receipt_invoker_enabled
  prod_erasure_receipt_email       = "crankdoc-erasure-receipt@${var.project_id}.iam.gserviceaccount.com"
  prod_erasure_receipt_web_email   = "crankdoc-web@${var.project_id}.iam.gserviceaccount.com"
  prod_erasure_ledger_name         = "${var.project_id}-erasure-ledger"
}

resource "terraform_data" "prod_erasure_receipt_gate" {
  count = local.prod_erasure_receipt_requested ? 1 : 0
  lifecycle {
    precondition {
      condition     = local.prod_erasure_receipt_context
      error_message = "This candidate is limited to the exact separately approved production project; no registration activation."
    }
    precondition {
      condition     = !var.production_erasure_receipt_resources_enabled || local.prod_erasure_receipt_retention
      error_message = "The independent ledger requires a separately approved retention/backup-horizon decision."
    }
    precondition {
      condition     = !var.production_erasure_receipt_permissions_enabled || local.prod_erasure_receipt_resources
      error_message = "Receipt IAM permissions require previously approved resources."
    }
    precondition {
      condition     = !var.production_erasure_receipt_service_enabled || local.prod_erasure_receipt_service
      error_message = "Receipt service requires scoped permissions, review/verification and a scanned immutable production receipt image."
    }
    precondition {
      condition     = !var.production_erasure_receipt_invoker_enabled || local.prod_erasure_receipt_service
      error_message = "A receipt caller cannot be granted before the independently reviewed private service is enabled."
    }
  }
}

# Phase 1: non-public dedicated ledger and identity, no grants or SQL login.
resource "google_storage_bucket" "prod_erasure_ledger" {
  count                       = local.prod_erasure_receipt_resources ? 1 : 0
  name                        = local.prod_erasure_ledger_name
  project                     = var.project_id
  location                    = local.region
  uniform_bucket_level_access = true
  public_access_prevention    = "enforced"
  force_destroy               = false
  versioning {
    enabled = true
  }
  retention_policy {
    # Deliberately do not make an irreversible retention lock without approval.
    is_locked        = false
    retention_period = var.production_erasure_ledger_retention_seconds
  }
  # No automatic expiry. Independent recovery horizon and final deletion policy
  # are separate decisions. Never destroy the ledger during restoration.
  lifecycle {
    prevent_destroy = true
  }
  depends_on = [terraform_data.prod_erasure_receipt_gate, google_project_service.required]
}
resource "google_service_account" "prod_erasure_receipt" {
  count        = local.prod_erasure_receipt_resources ? 1 : 0
  project      = var.project_id
  account_id   = "crankdoc-erasure-receipt"
  display_name = "CrankDoc production erasure receipt writer"
  depends_on   = [terraform_data.prod_erasure_receipt_gate, google_project_service.required]
}
resource "google_project_iam_custom_role" "prod_erasure_receipt_objects" {
  count       = local.prod_erasure_receipt_resources ? 1 : 0
  project     = var.project_id
  role_id     = "crankdocErasureReceiptObjects"
  title       = "CrankDoc ledger receipt object create and get"
  permissions = ["storage.objects.create", "storage.objects.get"]
  depends_on  = [terraform_data.prod_erasure_receipt_gate, google_project_service.required]
}
resource "google_project_iam_custom_role" "prod_erasure_receipt_sql" {
  count       = local.prod_erasure_receipt_resources ? 1 : 0
  project     = var.project_id
  role_id     = "crankdocErasureReceiptSql"
  title       = "CrankDoc receipt Cloud SQL connector and IAM login"
  permissions = ["cloudsql.instances.get", "cloudsql.instances.connect", "cloudsql.instances.login"]
  depends_on  = [terraform_data.prod_erasure_receipt_gate, google_project_service.required]
}

# Phase 2: additive per-principal, per-target permissions only. A Cloud SQL IAM
# login is not PostgreSQL workspace privilege. Never automatically grant SQL roles.
resource "google_storage_bucket_iam_member" "prod_erasure_receipt_objects" {
  count  = local.prod_erasure_receipt_permissions ? 1 : 0
  bucket = google_storage_bucket.prod_erasure_ledger[0].name
  role   = google_project_iam_custom_role.prod_erasure_receipt_objects[0].name
  member = "serviceAccount:${local.prod_erasure_receipt_email}"
  condition {
    title      = "OnlyReceiptObjects"
    expression = "resource.name.startsWith('projects/_/buckets/${local.prod_erasure_ledger_name}/objects/requests/')"
  }
  depends_on = [google_service_account.prod_erasure_receipt]
}
resource "google_project_iam_member" "prod_erasure_receipt_sql" {
  count   = local.prod_erasure_receipt_permissions ? 1 : 0
  project = var.project_id
  role    = google_project_iam_custom_role.prod_erasure_receipt_sql[0].name
  member  = "serviceAccount:${local.prod_erasure_receipt_email}"
  condition {
    title      = "OnlyProductionCrankDocPostgres"
    expression = "resource.name == 'projects/${var.project_id}/instances/crankdoc-postgres' && resource.service == 'sqladmin.googleapis.com'"
  }
  depends_on = [google_service_account.prod_erasure_receipt]
}
resource "google_sql_user" "prod_erasure_receipt" {
  count    = local.prod_erasure_receipt_permissions ? 1 : 0
  project  = var.project_id
  name     = trimsuffix(local.prod_erasure_receipt_email, ".gserviceaccount.com")
  instance = google_sql_database_instance.postgres.name
  type     = "CLOUD_IAM_SERVICE_ACCOUNT"
  # No database_roles or GRANT statements; separate migration-operator gate.
  depends_on = [google_project_iam_member.prod_erasure_receipt_sql]
}

# Phase 3: deploy only the independent receipt service after separate review.
# Direct-VPC PRIVATE_RANGES_ONLY web egress uses the default HTTPS service URL;
# network ingress is therefore ALL, but Cloud Run IAM is REQUIRED and source
# verifies the independent intact signed caller/audience token. It is not a
# network-isolated URL. No public IAM bypass, IAP, LB, anonymous invoker or DNS.
data "google_project" "prod_erasure_receipt" {
  count      = local.prod_erasure_receipt_service ? 1 : 0
  project_id = var.project_id
}
resource "google_cloud_run_v2_service" "prod_erasure_receipt" {
  count                = local.prod_erasure_receipt_service ? 1 : 0
  project              = var.project_id
  name                 = "crankdoc-erasure-receipt"
  location             = local.region
  deletion_protection  = true
  ingress              = "INGRESS_TRAFFIC_ALL"
  invoker_iam_disabled = false
  iap_enabled          = false
  default_uri_disabled = false
  custom_audiences     = ["https://crankdoc-erasure-receipt-${data.google_project.prod_erasure_receipt[0].number}.europe-west1.run.app"]
  template {
    service_account                  = local.prod_erasure_receipt_email
    execution_environment            = "EXECUTION_ENVIRONMENT_GEN2"
    timeout                          = "30s"
    max_instance_request_concurrency = 1
    scaling {
      min_instance_count = 0
      max_instance_count = 1
    }
    vpc_access {
      egress = "PRIVATE_RANGES_ONLY"
      network_interfaces {
        network    = google_compute_network.app.name
        subnetwork = google_compute_subnetwork.app.name
      }
    }
    containers {
      image = var.production_erasure_receipt_image
      ports {
        container_port = 8080
      }
      resources {
        limits            = { cpu = "1", memory = "512Mi" }
        cpu_idle          = true
        startup_cpu_boost = false
      }
      dynamic "env" {
        for_each = {
          CRANKDOC_ERASURE_ENVIRONMENT                 = "production-approved"
          CRANKDOC_ERASURE_PRODUCTION_RELEASE_APPROVED = "true"
          CRANKDOC_GCP_PROJECT_ID                      = var.project_id
          CRANKDOC_GCP_PROJECT_NUMBER                  = data.google_project.prod_erasure_receipt[0].number
          CRANKDOC_GCP_WORKLOAD                        = "private-erasure-receipt"
          CRANKDOC_ERASURE_RECEIPT_SERVICE_ENABLED     = "true"
          CRANKDOC_ERASURE_RECEIPT_IAM_VERIFIED        = "true"
          CRANKDOC_ERASURE_RECEIPT_SERVICE_URL         = "https://crankdoc-erasure-receipt-${data.google_project.prod_erasure_receipt[0].number}.europe-west1.run.app"
          CRANKDOC_ERASURE_RECEIPT_CALLER_SUBJECT      = google_service_account.runtime["public"].unique_id
          CRANKDOC_CLOUD_SQL_INSTANCE                  = google_sql_database_instance.postgres.connection_name
          CRANKDOC_CLOUD_SQL_DATABASE                  = google_sql_database.app.name
          CRANKDOC_CLOUD_SQL_IAM_USER                  = google_sql_user.prod_erasure_receipt[0].name
          CRANKDOC_ERASURE_LEDGER_BUCKET               = google_storage_bucket.prod_erasure_ledger[0].name
        }
        content {
          name  = env.key
          value = env.value
        }
      }
    }
  }
  depends_on = [google_storage_bucket_iam_member.prod_erasure_receipt_objects, google_sql_user.prod_erasure_receipt]
  lifecycle {
    precondition {
      condition     = data.google_project.prod_erasure_receipt[0].number == "595097064602" && google_service_account.runtime["public"].unique_id == "104396924259521537767"
      error_message = "Production receipt service requires the reviewed exact project and existing web identity."
    }
  }
}

# Phase 4: exact service-specific invocation grant only. The web service
# receives NO ledger/cloudsql/deletion role and requester flags remain absent.
resource "google_cloud_run_v2_service_iam_member" "prod_erasure_receipt_caller" {
  count    = local.prod_erasure_receipt_invoker ? 1 : 0
  project  = var.project_id
  location = local.region
  name     = google_cloud_run_v2_service.prod_erasure_receipt[0].name
  role     = "roles/run.invoker"
  member   = "serviceAccount:${local.prod_erasure_receipt_web_email}"
}
