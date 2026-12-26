# The maintenance process is a manually executed Cloud Run Job, never served
# through the public application or the private admin web workload.
variable "maintenance_identity_enabled" {
  type    = bool
  default = false
}
variable "deploy_maintenance_job" {
  type    = bool
  default = false
}
variable "maintenance_image" {
  description = "Immutable digest of the independently reviewed maintenance container."
  type        = string
  default     = ""
}

resource "google_service_account" "maintenance" {
  count        = var.maintenance_identity_enabled ? 1 : 0
  account_id   = "crankdoc-maintenance"
  display_name = "CrankDoc document ingestion job"
  depends_on   = [google_project_service.required]
}
resource "google_project_iam_member" "maintenance_sql_client" {
  count   = var.maintenance_identity_enabled ? 1 : 0
  project = var.project_id
  role    = "roles/cloudsql.client"
  member  = google_service_account.maintenance[0].member
}
resource "google_project_iam_member" "maintenance_sql_login" {
  count   = var.maintenance_identity_enabled ? 1 : 0
  project = var.project_id
  role    = "roles/cloudsql.instanceUser"
  member  = google_service_account.maintenance[0].member
}
resource "google_sql_user" "maintenance" {
  count    = var.maintenance_identity_enabled ? 1 : 0
  name     = trimsuffix(google_service_account.maintenance[0].email, ".gserviceaccount.com")
  instance = google_sql_database_instance.postgres.name
  type     = "CLOUD_IAM_SERVICE_ACCOUNT"
}
resource "google_storage_bucket_iam_member" "maintenance_manual_reader" {
  count  = var.maintenance_identity_enabled ? 1 : 0
  bucket = google_storage_bucket.objects["private-manuals"].name
  role   = "roles/storage.objectViewer"
  member = google_service_account.maintenance[0].member
}
resource "google_cloud_run_v2_job" "maintenance" {
  count               = var.deploy_maintenance_job && var.maintenance_identity_enabled ? 1 : 0
  project             = var.project_id
  name                = "crankdoc-maintenance"
  location            = local.region
  deletion_protection = true
  template {
    task_count  = 1
    parallelism = 1
    template {
      service_account       = google_service_account.maintenance[0].email
      execution_environment = "EXECUTION_ENVIRONMENT_GEN2"
      max_retries           = 0
      timeout               = "600s"
      vpc_access {
        egress = "PRIVATE_RANGES_ONLY"
        network_interfaces {
          network    = google_compute_network.app.name
          subnetwork = google_compute_subnetwork.app.name
        }
      }
      containers {
        image = var.maintenance_image
        args  = ["verify"]
        resources {
          limits = { cpu = "1", memory = "1Gi" }
        }
        dynamic "env" {
          for_each = {
            CRANKDOC_MAINTENANCE_ENABLED     = "true"
            CRANKDOC_MAINTENANCE_ENVIRONMENT = var.environment == "staging" ? "staging" : "production-approved"
            CRANKDOC_GCP_PROJECT_ID          = var.project_id
            CRANKDOC_CLOUD_SQL_INSTANCE      = google_sql_database_instance.postgres.connection_name
            CRANKDOC_CLOUD_SQL_DATABASE      = google_sql_database.app.name
            CRANKDOC_CLOUD_SQL_IAM_USER      = google_sql_user.maintenance[0].name
            CRANKDOC_PRIVATE_MANUAL_BUCKET   = google_storage_bucket.objects["private-manuals"].name
          }
          content {
            name  = env.key
            value = env.value
          }
        }
      }
    }
  }
  lifecycle {
    precondition {
      condition     = can(regex("@sha256:[a-f0-9]{64}$", var.maintenance_image)) && length(var.approved_qa_or_admin_members) > 0
      error_message = "Supply reviewed immutable job image digest and explicit operators."
    }
  }
}
resource "google_cloud_run_v2_job_iam_member" "maintenance_operator" {
  for_each = var.deploy_maintenance_job && var.maintenance_identity_enabled ? var.approved_qa_or_admin_members : toset([])
  project  = var.project_id
  location = local.region
  name     = google_cloud_run_v2_job.maintenance[0].name
  role     = "roles/run.invoker"
  member   = each.value
}
