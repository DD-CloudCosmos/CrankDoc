# Default-off private completion proof. The signing key value is generated
# out-of-band directly into a Secret Manager version; never held in Terraform
# variables/state, source, build args, client config, or a terminal transcript.
variable "erasure_completion_release_approved" {
  type    = bool
  default = false
}
variable "erasure_completion_resources_enabled" {
  type    = bool
  default = false
}
variable "erasure_completion_secret_access_enabled" {
  type    = bool
  default = false
}
variable "erasure_completion_runtime_enabled" {
  description = "Activate status-only verification independently from new erasure intake or registration."
  type        = bool
  default     = false
}
variable "erasure_completion_activation_verified" {
  description = "Attestation that the exact secret version, scoped SQL membership, prepared queue and private status path were reviewed."
  type        = bool
  default     = false
}
variable "erasure_completion_rate_limit_verified" {
  type    = bool
  default = false
}
variable "erasure_completion_secret_version" {
  description = "Exact numeric existing Secret Manager version; never latest, never key material."
  type        = string
  default     = ""
}
variable "erasure_completion_ttl_days" {
  description = "Explicit reviewed proof lifetime (30–120 days). No automatic rotation or expiry of receipt data."
  type        = number
  default     = 0
}
variable "erasure_completion_support_email" {
  type    = string
  default = ""
}

locals {
  completion_requested = var.erasure_completion_resources_enabled || var.erasure_completion_secret_access_enabled || var.erasure_completion_runtime_enabled
  completion_stage     = var.environment == "staging" && var.project_id == "crankdoc-staging-20261224" && var.approved_frontend_origin == "https://crankdoc-web-422326180444.europe-west1.run.app"
  completion_prod      = var.environment == "production" && var.project_id == "crankdoc-production-20261224" && var.approved_frontend_origin == "https://crankdoc.com" && var.billable_resources_approved
  completion_context   = var.erasure_completion_release_approved && var.billable_resources_approved && (local.completion_stage || local.completion_prod)
  completion_resources = local.completion_context && var.erasure_completion_resources_enabled
  completion_access    = local.completion_resources && var.erasure_completion_secret_access_enabled
  completion_support   = local.completion_prod ? var.erasure_completion_support_email == "support@crankdoc.com" : can(regex("^[A-Za-z0-9._+-]+@[A-Za-z0-9.-]+\\.[A-Za-z]{2,}$", var.erasure_completion_support_email))
  completion_runtime   = local.completion_access && var.erasure_completion_runtime_enabled && var.erasure_completion_activation_verified && var.erasure_completion_rate_limit_verified && var.deploy_application && can(regex("^[1-9][0-9]*$", var.erasure_completion_secret_version)) && var.erasure_completion_ttl_days >= 30 && var.erasure_completion_ttl_days <= 120 && floor(var.erasure_completion_ttl_days) == var.erasure_completion_ttl_days && local.completion_support && (local.completion_stage ? var.staging_browser_qa_enabled : (local.production_frontend && var.production_edge_guard_enabled))
}

resource "terraform_data" "erasure_completion_gate" {
  count = local.completion_requested ? 1 : 0
  lifecycle {
    precondition {
      condition     = local.completion_context
      error_message = "Completion proof setup requires the exact separately reviewed staging or production context."
    }
    precondition {
      condition     = !var.erasure_completion_secret_access_enabled || local.completion_resources
      error_message = "Secret access requires the separately reviewed completion resources."
    }
    precondition {
      condition     = !var.erasure_completion_runtime_enabled || local.completion_runtime
      error_message = "Status-only runtime requires verified specific key version, SQL membership, privacy support and rate protection."
    }
  }
}

resource "google_secret_manager_secret" "erasure_completion" {
  count     = local.completion_resources ? 1 : 0
  project   = var.project_id
  secret_id = "crankdoc-erasure-completion-signing"
  replication {
    user_managed {
      replicas {
        location = local.region
      }
    }
  }
  lifecycle {
    prevent_destroy = true
  }
  depends_on = [terraform_data.erasure_completion_gate, google_project_service.required]
}

resource "google_secret_manager_secret_iam_member" "erasure_completion_web" {
  count     = local.completion_access ? 1 : 0
  project   = var.project_id
  secret_id = google_secret_manager_secret.erasure_completion[0].secret_id
  role      = "roles/secretmanager.secretAccessor"
  member    = "serviceAccount:${google_service_account.runtime["public"].email}"
}
