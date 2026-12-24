# The curated reference operator is a manually executed Cloud Run Job, never served
# through the public application or the private admin web workload.
variable "reference_identity_enabled" {
  type    = bool
  default = false
}
variable "deploy_reference_job" {
  type    = bool
  default = false
}
variable "reference_image" {
  description = "Immutable digest of the independently reviewed reference container."
  type        = string
  default     = ""
}

resource "google_service_account" "reference" {
  count        = var.reference_identity_enabled ? 1 : 0
  account_id   = "crankdoc-reference"
  display_name = "CrankDoc reviewed catalogue operator job"
  depends_on   = [google_project_service.required]
}
resource "google_project_iam_member" "reference_sql_client" {
  count   = var.reference_identity_enabled ? 1 : 0
  project = var.project_id
  role    = "roles/cloudsql.client"
  member  = google_service_account.reference[0].member
}
resource "google_project_iam_member" "reference_sql_login" {
  count   = var.reference_identity_enabled ? 1 : 0
  project = var.project_id
  role    = "roles/cloudsql.instanceUser"
  member  = google_service_account.reference[0].member
}
resource "google_sql_user" "reference" {
  count    = var.reference_identity_enabled ? 1 : 0
  name     = trimsuffix(google_service_account.reference[0].email, ".gserviceaccount.com")
  instance = google_sql_database_instance.postgres.name
  type     = "CLOUD_IAM_SERVICE_ACCOUNT"
}
resource "google_storage_bucket_iam_member" "reference_asset_reader" {
  count  = var.reference_identity_enabled ? 1 : 0
  bucket = google_storage_bucket.objects["reference"].name
  role   = "roles/storage.objectViewer"
  member = google_service_account.reference[0].member
}
resource "google_storage_bucket" "content_input" {
  count                       = var.reference_identity_enabled ? 1 : 0
  name                        = "${var.project_id}-content-input"
  location                    = local.region
  uniform_bucket_level_access = true
  public_access_prevention    = "enforced"
  force_destroy               = false
  versioning {
    enabled = true
  }
  lifecycle_rule {
    condition { age = 7 }
    action { type = "Delete" }
  }
  lifecycle {
    prevent_destroy = true
  }
  depends_on = [google_project_service.required]
}
resource "google_storage_bucket_iam_member" "reference_input_reader" {
  count  = var.reference_identity_enabled ? 1 : 0
  bucket = google_storage_bucket.content_input[0].name
  role   = "roles/storage.objectViewer"
  member = google_service_account.reference[0].member
}
resource "google_storage_bucket_iam_member" "reference_asset_creator" {
  count  = var.reference_identity_enabled ? 1 : 0
  bucket = google_storage_bucket.objects["reference"].name
  role   = "roles/storage.objectCreator"
  member = google_service_account.reference[0].member
}
resource "google_cloud_run_v2_job" "reference" {
  count               = var.deploy_reference_job && var.reference_identity_enabled ? 1 : 0
  project             = var.project_id
  name                = "crankdoc-reference"
  location            = local.region
  deletion_protection = true
  template {
    task_count  = 1
    parallelism = 1
    template {
      service_account       = google_service_account.reference[0].email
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
        image = var.reference_image
        args  = ["verify"]
        resources {
          limits = { cpu = "1", memory = "1Gi" }
        }
        dynamic "env" {
          for_each = {
            CRANKDOC_REFERENCE_OPERATOR_ENABLED     = "true"
            CRANKDOC_REFERENCE_OPERATOR_ENVIRONMENT = var.environment == "staging" ? "staging" : "production-approved"
            CRANKDOC_GCP_PROJECT_ID                 = var.project_id
            CRANKDOC_CLOUD_SQL_INSTANCE             = google_sql_database_instance.postgres.connection_name
            CRANKDOC_CLOUD_SQL_DATABASE             = google_sql_database.app.name
            CRANKDOC_CLOUD_SQL_IAM_USER             = google_sql_user.reference[0].name
            CRANKDOC_CONTENT_INPUT_BUCKET           = google_storage_bucket.content_input[0].name
            CRANKDOC_REFERENCE_BUCKET               = google_storage_bucket.objects["reference"].name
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
      condition     = can(regex("@sha256:[a-f0-9]{64}$", var.reference_image)) && length(var.approved_qa_or_admin_members) > 0
      error_message = "Supply reviewed immutable job image digest and explicit operators."
    }
  }
}
resource "google_cloud_run_v2_job_iam_member" "reference_operator" {
  for_each = var.deploy_reference_job && var.reference_identity_enabled ? var.approved_qa_or_admin_members : toset([])
  project  = var.project_id
  location = local.region
  name     = google_cloud_run_v2_job.reference[0].name
  role     = "roles/run.invoker"
  member   = each.value
}
