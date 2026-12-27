# A private staging-only, manually executed rollback test. Uses the identical
# web workload identity (existing IAM role, no added privileges) to prove the
# hosted database's RLS and revision semantics without persisting user data.
variable "deploy_workspace_smoke_job" {
  type    = bool
  default = false
}
resource "google_cloud_run_v2_job" "workspace_smoke" {
  count               = var.environment == "staging" && var.deploy_workspace_smoke_job ? 1 : 0
  project             = var.project_id
  name                = "crankdoc-workspace-smoke"
  location            = local.region
  deletion_protection = true
  template {
    task_count  = 1
    parallelism = 1
    template {
      service_account       = google_service_account.runtime["public"].email
      execution_environment = "EXECUTION_ENVIRONMENT_GEN2"
      max_retries           = 0
      timeout               = "180s"
      vpc_access {
        egress = "PRIVATE_RANGES_ONLY"
        network_interfaces {
          network    = google_compute_network.app.name
          subnetwork = google_compute_subnetwork.app.name
        }
      }
      containers {
        image = var.maintenance_image
        args  = ["workspace-smoke"]
        resources {
          limits = { cpu = "1", memory = "1Gi" }
        }
        dynamic "env" {
          for_each = {
            CRANKDOC_WORKSPACE_SMOKE_ENABLED = "true"
            CRANKDOC_GCP_PROJECT_ID          = var.project_id
            CRANKDOC_CLOUD_SQL_INSTANCE      = google_sql_database_instance.postgres.connection_name
            CRANKDOC_CLOUD_SQL_DATABASE      = google_sql_database.app.name
            CRANKDOC_CLOUD_SQL_IAM_USER      = google_sql_user.runtime["public"].name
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
      condition     = var.deploy_application && can(regex("@sha256:[a-f0-9]{64}$", var.maintenance_image)) && length(var.approved_qa_or_admin_members) > 0
      error_message = "Workspace smoke requires deployed isolated staging, explicit operators and reviewed image."
    }
  }
}
resource "google_cloud_run_v2_job_iam_member" "workspace_smoke_operator" {
  for_each = var.environment == "staging" && var.deploy_workspace_smoke_job ? var.approved_qa_or_admin_members : toset([])
  project  = var.project_id
  location = local.region
  name     = google_cloud_run_v2_job.workspace_smoke[0].name
  role     = "roles/run.invoker"
  member   = each.value
}
