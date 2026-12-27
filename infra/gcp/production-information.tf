# The information-only launch is a separate, least-privilege Cloud Run service.
# Neither it nor its container has app data, secrets, SQL, provider access or VPC.
variable "production_information_enabled" {
  type    = bool
  default = false
}
variable "production_information_public" {
  type    = bool
  default = false
}
variable "production_information_image" {
  type    = string
  default = ""
}
variable "information_registered_office" {
  type      = string
  sensitive = true
  default   = ""
}
variable "information_contact_url" {
  type    = string
  default = ""
}
variable "information_effective_date" {
  type    = string
  default = ""
}
locals {
  production_information = local.production_frontend && var.production_information_enabled
}
resource "google_service_account" "information" {
  count        = local.production_information ? 1 : 0
  account_id   = "crankdoc-information"
  display_name = "CrankDoc informational site (no data roles)"
  depends_on   = [google_project_service.required]
}
resource "google_cloud_run_v2_service" "information" {
  count                = local.production_information ? 1 : 0
  name                 = "crankdoc-information"
  location             = local.region
  project              = var.project_id
  deletion_protection  = true
  ingress              = "INGRESS_TRAFFIC_INTERNAL_LOAD_BALANCER"
  default_uri_disabled = true
  invoker_iam_disabled = var.production_information_public
  template {
    service_account                  = google_service_account.information[0].email
    execution_environment            = "EXECUTION_ENVIRONMENT_GEN2"
    timeout                          = "15s"
    max_instance_request_concurrency = 40
    scaling {
      min_instance_count = 0
      max_instance_count = 1
    }
    containers {
      image = var.production_information_image
      ports { container_port = 8080 }
      resources {
        limits            = { cpu = "1", memory = "256Mi" }
        cpu_idle          = true
        startup_cpu_boost = false
      }
      env {
        name  = "CRANKDOC_INFO_OFFICE"
        value = var.information_registered_office
      }
      env {
        name  = "CRANKDOC_INFO_CONTACT_URL"
        value = var.information_contact_url
      }
      env {
        name  = "CRANKDOC_INFO_EFFECTIVE_DATE"
        value = var.information_effective_date
      }
    }
  }
  lifecycle {
    precondition {
      condition     = var.environment == "production" && var.billable_resources_approved && var.production_edge_guard_enabled && !var.production_web_access_enabled && !var.native_registration_enabled && can(regex("@sha256:[a-f0-9]{64}$", var.production_information_image)) && length(trimspace(var.information_registered_office)) >= 20 && can(regex("^https://docs\\.google\\.com/forms/d/e/[A-Za-z0-9_-]+/viewform$", var.information_contact_url)) && can(regex("^[0-9]{4}-[0-9]{2}-[0-9]{2}$", var.information_effective_date))
      error_message = "The information service requires the reviewed image, operator/contact details and independent private application and registration."
    }
  }
}
resource "google_compute_region_network_endpoint_group" "information" {
  count                 = local.production_information ? 1 : 0
  project               = var.project_id
  name                  = "crankdoc-production-information"
  region                = local.region
  network_endpoint_type = "SERVERLESS"
  cloud_run { service = google_cloud_run_v2_service.information[0].name }
}
