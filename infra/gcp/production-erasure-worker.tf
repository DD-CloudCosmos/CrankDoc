# Source-only production worker candidate. Default-off, no scheduler or
# invocation grants. No request-id or role membership in persistent config.
variable "production_erasure_worker_release_approved" {
  description = "Explicit reviewed worker rollout (not permission to execute a deletion)."
  type        = bool
  default     = false
}
variable "production_erasure_worker_resources_enabled" {
  type    = bool
  default = false
}
variable "production_erasure_worker_permissions_enabled" {
  description = "Reviewed dedicated IAM and database login; SQL membership remains separately managed."
  type        = bool
  default     = false
}
variable "production_erasure_worker_provider_reviewed" {
  description = "Operator attestation that the exact project-wide Firebase user permission risk was reviewed."
  type        = bool
  default     = false
}
variable "production_erasure_worker_job_enabled" {
  type    = bool
  default = false
}
variable "production_erasure_worker_activation_verified" {
  description = "Actual scoped IAM, SQL membership, receipt proof, operator workflow and image review completed."
  type        = bool
  default     = false
}
variable "production_erasure_worker_image" {
  description = "Separately reviewed and scanned immutable worker image."
  type        = string
  default     = ""
}

locals {
  prod_erasure_worker_requested   = var.production_erasure_worker_resources_enabled || var.production_erasure_worker_permissions_enabled || var.production_erasure_worker_job_enabled
  prod_erasure_worker_context     = local.prod_erasure_receipt_context && local.prod_erasure_receipt_invoker && var.production_erasure_worker_release_approved
  prod_erasure_worker_resources   = local.prod_erasure_worker_context && var.production_erasure_worker_resources_enabled
  prod_erasure_worker_permissions = local.prod_erasure_worker_resources && var.production_erasure_worker_permissions_enabled && var.production_erasure_worker_provider_reviewed
  prod_erasure_worker_valid_image = can(regex("^europe-west1-docker\\.pkg\\.dev/crankdoc-production-20261224/crankdoc/erasure-worker@sha256:[a-f0-9]{64}$", var.production_erasure_worker_image))
  prod_erasure_worker_job         = local.prod_erasure_worker_permissions && var.production_erasure_worker_job_enabled && var.production_erasure_worker_activation_verified && local.prod_erasure_worker_valid_image
  prod_erasure_worker_email       = "crankdoc-erasure-worker@${var.project_id}.iam.gserviceaccount.com"
}

resource "terraform_data" "prod_erasure_worker_gate" {
  count = local.prod_erasure_worker_requested ? 1 : 0
  lifecycle {
    precondition {
      condition     = local.prod_erasure_worker_context
      error_message = "Worker requires exact separately reviewed production and an operational private receipt path."
    }
    precondition {
      condition     = !var.production_erasure_worker_permissions_enabled || local.prod_erasure_worker_permissions
      error_message = "Worker grants require separate resource and project-wide provider-risk review."
    }
    precondition {
      condition     = !var.production_erasure_worker_job_enabled || local.prod_erasure_worker_job
      error_message = "Worker job requires verified scope, operational review and scanned immutable worker image."
    }
  }
}

# Define custom roles without granting them in phase 1.
resource "google_service_account" "prod_erasure_worker" {
  count        = local.prod_erasure_worker_resources ? 1 : 0
  project      = var.project_id
  account_id   = "crankdoc-erasure-worker"
  display_name = "CrankDoc private erasure worker"
  depends_on   = [terraform_data.prod_erasure_worker_gate, google_project_service.required]
}
resource "google_project_iam_custom_role" "prod_erasure_worker_sql" {
  count       = local.prod_erasure_worker_resources ? 1 : 0
  project     = var.project_id
  role_id     = "crankdocErasureWorkerSql"
  title       = "CrankDoc worker primary SQL connector and login"
  permissions = ["cloudsql.instances.get", "cloudsql.instances.connect", "cloudsql.instances.login"]
}
resource "google_project_iam_custom_role" "prod_erasure_worker_ledger" {
  count       = local.prod_erasure_worker_resources ? 1 : 0
  project     = var.project_id
  role_id     = "crankdocErasureWorkerLedger"
  title       = "CrankDoc worker immutable receipt reader"
  permissions = ["storage.objects.get"]
}
resource "google_project_iam_custom_role" "prod_erasure_worker_provider" {
  count       = local.prod_erasure_worker_resources ? 1 : 0
  project     = var.project_id
  role_id     = "crankdocErasureWorkerProvider"
  title       = "CrankDoc worker identity deletion operations"
  permissions = ["firebaseauth.users.get", "firebaseauth.users.update", "firebaseauth.users.delete"]
}

# Phase 2. IAM cannot restrict Identity Platform user mutations by UID. Only the
# dedicated manually operated worker receives these permissions. Its immutable
# code validates the queued opaque request, chronology and durable ledger first.
resource "google_project_iam_member" "prod_erasure_worker_sql" {
  count      = local.prod_erasure_worker_permissions ? 1 : 0
  project    = var.project_id
  role       = google_project_iam_custom_role.prod_erasure_worker_sql[0].name
  member     = "serviceAccount:${local.prod_erasure_worker_email}"
  depends_on = [google_service_account.prod_erasure_worker]
  condition {
    title      = "OnlyProductionCrankDocPostgres"
    expression = "resource.name == 'projects/${var.project_id}/instances/crankdoc-postgres' && resource.service == 'sqladmin.googleapis.com'"
  }
}
resource "google_storage_bucket_iam_member" "prod_erasure_worker_ledger" {
  count      = local.prod_erasure_worker_permissions ? 1 : 0
  bucket     = google_storage_bucket.prod_erasure_ledger[0].name
  role       = google_project_iam_custom_role.prod_erasure_worker_ledger[0].name
  member     = "serviceAccount:${local.prod_erasure_worker_email}"
  depends_on = [google_service_account.prod_erasure_worker]
  condition {
    title      = "OnlyReceiptObjects"
    expression = "resource.name.startsWith('projects/_/buckets/${local.prod_erasure_ledger_name}/objects/requests/')"
  }
}
resource "google_project_iam_member" "prod_erasure_worker_provider" {
  count      = local.prod_erasure_worker_permissions ? 1 : 0
  project    = var.project_id
  role       = google_project_iam_custom_role.prod_erasure_worker_provider[0].name
  member     = "serviceAccount:${local.prod_erasure_worker_email}"
  depends_on = [google_service_account.prod_erasure_worker]
}
resource "google_sql_user" "prod_erasure_worker" {
  count      = local.prod_erasure_worker_permissions ? 1 : 0
  project    = var.project_id
  name       = trimsuffix(local.prod_erasure_worker_email, ".gserviceaccount.com")
  instance   = google_sql_database_instance.postgres.name
  type       = "CLOUD_IAM_SERVICE_ACCOUNT"
  depends_on = [google_project_iam_member.prod_erasure_worker_sql]
}

# Phase 3. Default command has no request ID and fails closed before connecting.
# No runtime job invoker or scheduler is provisioned. Execution overrides are
# reserved for the existing verified named project operator, audited separately.
resource "google_cloud_run_v2_job" "prod_erasure_worker" {
  count               = local.prod_erasure_worker_job ? 1 : 0
  project             = var.project_id
  name                = "crankdoc-erasure"
  location            = local.region
  deletion_protection = true
  template {
    task_count  = 1
    parallelism = 1
    template {
      service_account       = local.prod_erasure_worker_email
      execution_environment = "EXECUTION_ENVIRONMENT_GEN2"
      max_retries           = 0
      timeout               = "300s"
      vpc_access {
        egress = "PRIVATE_RANGES_ONLY"
        network_interfaces {
          network    = google_compute_network.app.name
          subnetwork = google_compute_subnetwork.app.name
        }
      }
      containers {
        image = var.production_erasure_worker_image
        args  = []
        resources {
          limits = { cpu = "1", memory = "512Mi" }
        }
        dynamic "env" {
          for_each = {
            CRANKDOC_ERASURE_ENVIRONMENT                 = "production-approved"
            CRANKDOC_ERASURE_PRODUCTION_RELEASE_APPROVED = "true"
            CRANKDOC_GCP_PROJECT_ID                      = var.project_id
            CRANKDOC_GCP_PROJECT_NUMBER                  = "595097064602"
            CRANKDOC_GCP_WORKLOAD                        = "private-erasure-worker"
            CRANKDOC_ERASURE_WORKER_ENABLED              = "true"
            CRANKDOC_CLOUD_SQL_INSTANCE                  = google_sql_database_instance.postgres.connection_name
            CRANKDOC_CLOUD_SQL_DATABASE                  = google_sql_database.app.name
            CRANKDOC_CLOUD_SQL_IAM_USER                  = google_sql_user.prod_erasure_worker[0].name
            CRANKDOC_ERASURE_LEDGER_BUCKET               = google_storage_bucket.prod_erasure_ledger[0].name
          }
          content {
            name  = env.key
            value = env.value
          }
        }
      }
    }
  }
  depends_on = [google_project_iam_member.prod_erasure_worker_provider, google_storage_bucket_iam_member.prod_erasure_worker_ledger]
}
