terraform {
  required_version = ">= 1.12.2, < 2.0.0"
  required_providers {
    google = {
      source  = "hashicorp/google"
      version = "7.32.0"
    }
    google-beta = {
      source  = "hashicorp/google-beta"
      version = "7.32.0"
    }
  }
}

provider "google" {
  project               = var.project_id
  region                = "europe-west1"
  billing_project       = var.project_id
  user_project_override = true
}

variable "project_id" {
  description = "Approved dedicated GCP project. Use separate projects for staging and production."
  type        = string
  validation {
    condition     = can(regex("^[a-z][a-z0-9-]{4,28}[a-z0-9]$", var.project_id))
    error_message = "Supply the reviewed GCP project ID."
  }
}
variable "environment" {
  type = string
  validation {
    condition     = contains(["staging", "production"], var.environment)
    error_message = "Use an isolated staging or production project."
  }
}
variable "billable_resources_approved" {
  description = "Set true only after owner has reviewed the project-specific estimate."
  type        = bool
  default     = false
  validation {
    condition     = var.billable_resources_approved
    error_message = "Billable infrastructure requires a reviewed estimate and authorization."
  }
}
variable "database_tier" {
  description = "Explicitly chosen Cloud SQL tier, accounting for Belgium pricing and SLA."
  type        = string
  validation {
    condition     = can(regex("^db-", var.database_tier))
    error_message = "Supply the approved database machine tier."
  }
}
variable "database_availability" {
  type = string
  validation {
    condition     = contains(["ZONAL", "REGIONAL"], var.database_availability)
    error_message = "Explicitly choose single-zone or regional HA."
  }
}
variable "approved_frontend_origin" {
  description = "Fixed HTTPS site origin. Configure DNS/managed TLS separately after health checks."
  type        = string
  validation {
    condition     = can(regex("^https://[a-z0-9.-]+$", var.approved_frontend_origin))
    error_message = "Use one exact HTTPS origin without path."
  }
}
variable "approved_qa_or_admin_members" {
  description = "IAM member strings allowed to invoke staging and private admin services."
  type        = set(string)
  default     = []
}
variable "deploy_application" {
  type    = bool
  default = false
}
variable "app_image" {
  description = "Immutable reviewed image digest; required once native app parity is verified."
  type        = string
  default     = ""
}
variable "allow_public_invocation" {
  description = "Production traffic gate; do not enable before hosted parity and cutover approval."
  type        = bool
  default     = false
}
variable "native_accounts_enabled" {
  description = "Enable verified sessions for pre-provisioned QA identities; independent of public signup."
  type        = bool
  default     = false
}


variable "native_registration_enabled" {
  description = "Allow self-service account signup only after hosted tests and release approval."
  type        = bool
  default     = false
}
variable "native_google_enabled" {
  description = "Expose Google sign-in only after verified provider configuration."
  type        = bool
  default     = false
}
variable "native_apple_enabled" {
  description = "Reserved for later reviewed rollout. Must remain false for Google-only launch."
  type        = bool
  default     = false
}
variable "native_oauth_helper_enabled" {
  type    = bool
  default = false
}
variable "native_admin_iam_verified" {
  description = "Enable private admin UI only after access and workload isolation checks."
  type        = bool
  default     = false
}

locals {
  region    = "europe-west1"
  name      = "${var.project_id}-cd"
  host      = trimprefix(var.approved_frontend_origin, "https://")
  workloads = { public = "crankdoc-web", private-admin = "crankdoc-admin" }
  apis = toset([
    "compute.googleapis.com", "servicenetworking.googleapis.com", "sqladmin.googleapis.com",
    "run.googleapis.com", "artifactregistry.googleapis.com", "storage.googleapis.com",
    "iam.googleapis.com", "identitytoolkit.googleapis.com", "secretmanager.googleapis.com",
    "firebase.googleapis.com", "apikeys.googleapis.com",
    "cloudbuild.googleapis.com", "logging.googleapis.com", "iap.googleapis.com",
  ])
}

resource "google_project_service" "required" {
  for_each           = local.apis
  project            = var.project_id
  service            = each.key
  disable_on_destroy = false
}
resource "google_compute_network" "app" {
  name                    = "crankdoc-vpc"
  auto_create_subnetworks = false
  depends_on              = [google_project_service.required]
}
resource "google_compute_subnetwork" "app" {
  name          = "crankdoc-run"
  region        = local.region
  network       = google_compute_network.app.id
  ip_cidr_range = "10.76.0.0/24"
}
resource "google_compute_global_address" "sql" {
  name          = "crankdoc-db-peering"
  purpose       = "VPC_PEERING"
  address_type  = "INTERNAL"
  prefix_length = 20
  network       = google_compute_network.app.id
}
resource "google_service_networking_connection" "sql" {
  network                 = google_compute_network.app.id
  service                 = "servicenetworking.googleapis.com"
  reserved_peering_ranges = [google_compute_global_address.sql.name]
}
resource "google_sql_database_instance" "postgres" {
  name                = "crankdoc-postgres"
  region              = local.region
  database_version    = "POSTGRES_17"
  deletion_protection = true
  depends_on          = [google_service_networking_connection.sql]
  settings {
    edition                     = "ENTERPRISE"
    tier                        = var.database_tier
    availability_type           = var.database_availability
    disk_size                   = 10
    disk_type                   = "PD_SSD"
    disk_autoresize             = true
    disk_autoresize_limit       = 20
    deletion_protection_enabled = true
    ip_configuration {
      ipv4_enabled    = false
      private_network = google_compute_network.app.id
      ssl_mode        = "ENCRYPTED_ONLY"
    }
    database_flags {
      name  = "cloudsql.iam_authentication"
      value = "on"
    }
    backup_configuration {
      enabled                        = true
      point_in_time_recovery_enabled = true
      transaction_log_retention_days = 7
      start_time                     = "03:00"
      backup_retention_settings {
        retained_backups = 7
        retention_unit   = "COUNT"
      }
    }
  }
  lifecycle {
    precondition {
      condition     = var.environment != "production" || !contains(["db-f1-micro", "db-g1-small"], var.database_tier)
      error_message = "Production requires a reviewed dedicated tier, not shared core without SLA."
    }
    prevent_destroy = true
  }
}
resource "google_sql_database" "app" {
  name     = "crankdoc"
  instance = google_sql_database_instance.postgres.name
}
resource "google_storage_bucket" "objects" {
  for_each                    = toset(["reference", "private-manuals"])
  name                        = "${var.project_id}-${each.key}"
  location                    = local.region
  uniform_bucket_level_access = true
  public_access_prevention    = "enforced"
  force_destroy               = false
  versioning {
    enabled = true
  }
  depends_on = [google_project_service.required]
  lifecycle {
    prevent_destroy = true
  }
}
resource "google_artifact_registry_repository" "app" {
  location      = local.region
  repository_id = "crankdoc"
  format        = "DOCKER"
  description   = "Immutable CrankDoc candidate and release images"
  depends_on    = [google_project_service.required]
  docker_config {
    immutable_tags = true
  }
}
resource "google_service_account" "runtime" {
  for_each     = local.workloads
  account_id   = each.value
  display_name = "CrankDoc ${each.key} workload"
  depends_on   = [google_project_service.required]
}
resource "google_project_iam_member" "sql_client" {
  for_each = google_service_account.runtime
  project  = var.project_id
  role     = "roles/cloudsql.client"
  member   = "serviceAccount:${each.value.email}"
}
resource "google_project_iam_member" "sql_login" {
  for_each = google_service_account.runtime
  project  = var.project_id
  role     = "roles/cloudsql.instanceUser"
  member   = "serviceAccount:${each.value.email}"
}
resource "google_sql_user" "runtime" {
  for_each = google_service_account.runtime
  name     = trimsuffix(each.value.email, ".gserviceaccount.com")
  instance = google_sql_database_instance.postgres.name
  type     = "CLOUD_IAM_SERVICE_ACCOUNT"
}
resource "google_storage_bucket_iam_member" "reference_reader" {
  bucket = google_storage_bucket.objects["reference"].name
  role   = "roles/storage.objectViewer"
  member = "serviceAccount:${google_service_account.runtime["public"].email}"
}
resource "google_storage_bucket_iam_member" "private_reader" {
  bucket = google_storage_bucket.objects["private-manuals"].name
  role   = "roles/storage.objectViewer"
  member = "serviceAccount:${google_service_account.runtime["private-admin"].email}"
}
# Google's Identity Platform IAM API permission reference: session issuance
# and account lookup for revocation/disabled checks; no user admin/editor rights.
resource "google_project_iam_custom_role" "session" {
  project     = var.project_id
  role_id     = "crankdocSessionIssuer"
  title       = "CrankDoc verified session issuer"
  permissions = ["firebaseauth.users.createSession", "firebaseauth.users.get"]
}
resource "google_project_iam_member" "identity_verify" {
  project = var.project_id
  role    = google_project_iam_custom_role.session.name
  member  = "serviceAccount:${google_service_account.runtime["public"].email}"
}
resource "google_identity_platform_config" "identity" {
  project            = var.project_id
  authorized_domains = [local.host, "${var.project_id}.firebaseapp.com"]
  sign_in {
    allow_duplicate_emails = false
    anonymous {
      enabled = false
    }
    email {
      enabled           = false
      password_required = false
    }
    phone_number {
      enabled = false
    }
  }
  client {
    permissions {
      disabled_user_signup = !var.native_registration_enabled
      # Prevent identity-only client deletion leaving a private SQL workspace orphaned.
      # Public registration remains gated until coordinated erasure is complete.
      disabled_user_deletion = true
    }
  }
  depends_on = [google_project_service.required]
  lifecycle {
    prevent_destroy = true
    precondition {
      condition     = var.environment != "production" || !var.native_registration_enabled
      error_message = "Production signup remains closed until the receipt, erasure, support and recovery activation workflow is reviewed and implemented."
    }
  }
}
resource "google_cloud_run_v2_service" "app" {
  for_each            = var.deploy_application ? local.workloads : {}
  name                = each.value
  location            = local.region
  deletion_protection = true
  ingress             = each.key == "public" && local.production_frontend ? "INGRESS_TRAFFIC_INTERNAL_LOAD_BALANCER" : "INGRESS_TRAFFIC_ALL"
  iap_enabled         = var.environment == "staging" && each.key == "public" && var.staging_browser_qa_enabled
  # Domain-restricted sharing stays intact. Only the approved public web
  # service may accept unauthenticated requests behind the protected LB.
  invoker_iam_disabled = each.key == "public" && local.production_frontend && var.allow_public_invocation && var.production_edge_guard_enabled && var.production_web_access_enabled
  default_uri_disabled = each.key == "public" && local.production_frontend && var.allow_public_invocation && var.production_edge_guard_enabled && var.production_web_access_enabled
  template {
    service_account                  = google_service_account.runtime[each.key].email
    execution_environment            = "EXECUTION_ENVIRONMENT_GEN2"
    timeout                          = "60s"
    max_instance_request_concurrency = 20
    scaling {
      min_instance_count = 0
      max_instance_count = each.key == "public" ? 3 : 1
    }
    vpc_access {
      egress = "PRIVATE_RANGES_ONLY"
      network_interfaces {
        network    = google_compute_network.app.name
        subnetwork = google_compute_subnetwork.app.name
      }
    }
    containers {
      image = var.app_image
      ports {
        container_port = 8080
      }
      resources {
        limits            = { cpu = "1", memory = "1Gi" }
        cpu_idle          = true
        startup_cpu_boost = true
      }
      dynamic "env" {
        for_each = {
          CRANKDOC_GCP_WORKLOAD             = each.key
          CRANKDOC_GCP_PROJECT_ID           = var.project_id
          CRANKDOC_GCP_DATABASE_ENABLED     = "true"
          CRANKDOC_GCP_STORAGE_ENABLED      = "true"
          CRANKDOC_CLOUD_SQL_INSTANCE       = google_sql_database_instance.postgres.connection_name
          CRANKDOC_CLOUD_SQL_DATABASE       = google_sql_database.app.name
          CRANKDOC_CLOUD_SQL_IAM_USER       = google_sql_user.runtime[each.key].name
          CRANKDOC_GCP_AUTH_ENABLED         = each.key == "public" && var.native_accounts_enabled ? "true" : "false"
          CRANKDOC_GCP_REGISTRATION_ENABLED = each.key == "public" && var.native_registration_enabled ? "true" : "false"
          CRANKDOC_GCP_OAUTH_HELPER_ENABLED = each.key == "public" && var.native_oauth_helper_enabled ? "true" : "false"
          CRANKDOC_GCP_GOOGLE_ENABLED       = each.key == "public" && var.native_google_enabled ? "true" : "false"
          CRANKDOC_GCP_APPLE_ENABLED        = "false"
          CRANKDOC_GCP_ADMIN_IAM_VERIFIED   = each.key == "private-admin" && var.native_admin_iam_verified ? "true" : "false"
          CRANKDOC_GCP_SITE_URL             = var.approved_frontend_origin
          CRANKDOC_LEGAL_NOTICE_ENABLED     = each.key == "public" && var.legal_notice_enabled ? "true" : "false"
          CRANKDOC_NHTSA_LOOKUP_ENABLED     = each.key == "public" && var.nhtsa_lookup_enabled ? "true" : "false"
        }
        content {
          name  = env.key
          value = env.value
        }
      }
      dynamic "env" {
        for_each = each.key == "public" && var.legal_notice_enabled ? [1] : []
        content {
          name  = "CRANKDOC_LEGAL_REGISTERED_OFFICE"
          value = var.legal_registered_office
        }
      }
      dynamic "env" {
        for_each = each.key == "public" && var.terms_enabled ? {
          CRANKDOC_TERMS_ENABLED        = "true"
          CRANKDOC_TERMS_REVIEWED       = var.terms_reviewed ? "true" : "false"
          CRANKDOC_TERMS_EFFECTIVE_DATE = var.terms_effective_date
        } : {}
        content {
          name  = env.key
          value = env.value
        }
      }
      # Independent status-only completion route; no erasure request or
      # registration activation, no plaintext secret in any Terraform input.
      dynamic "env" {
        for_each = each.key == "public" && local.completion_runtime ? {
          CRANKDOC_GCP_PROJECT_NUMBER                     = local.completion_prod ? "595097064602" : "422326180444"
          CRANKDOC_ERASURE_PRODUCTION_RELEASE_APPROVED    = local.completion_prod ? "true" : "false"
          CRANKDOC_ERASURE_COMPLETION_ENABLED             = "true"
          CRANKDOC_ERASURE_COMPLETION_VERIFIED            = "true"
          CRANKDOC_ERASURE_COMPLETION_RATE_LIMIT_VERIFIED = "true"
          CRANKDOC_ERASURE_COMPLETION_TTL_DAYS            = tostring(var.erasure_completion_ttl_days)
          CRANKDOC_ERASURE_SUPPORT_EMAIL                  = var.erasure_completion_support_email
        } : {}
        content {
          name  = env.key
          value = env.value
        }
      }
      dynamic "env" {
        for_each = each.key == "public" && local.completion_runtime ? [1] : []
        content {
          name = "CRANKDOC_ERASURE_COMPLETION_KEY"
          value_source {
            secret_key_ref {
              secret  = google_secret_manager_secret.erasure_completion[0].secret_id
              version = var.erasure_completion_secret_version
            }
          }
        }
      }
      env {
        name  = each.key == "public" ? "CRANKDOC_REFERENCE_BUCKET" : "CRANKDOC_PRIVATE_MANUAL_BUCKET"
        value = each.key == "public" ? google_storage_bucket.objects["reference"].name : google_storage_bucket.objects["private-manuals"].name
      }
    }
  }
  depends_on = [google_secret_manager_secret_iam_member.erasure_completion_web]
  lifecycle {
    precondition {
      condition     = can(regex("@sha256:[a-f0-9]{64}$", var.app_image)) && length(var.approved_qa_or_admin_members) > 0
      error_message = "Supply reviewed immutable container digest and authorized QA/admin invokers."
    }
    precondition {
      condition     = !var.allow_public_invocation || (local.production_frontend && var.environment == "production" && var.production_edge_guard_enabled)
      error_message = "Public invocation requires the approved production frontend and its edge guard."
    }
    precondition {
      condition     = !var.production_web_access_enabled || (local.production_frontend && var.environment == "production" && var.allow_public_invocation && var.production_edge_guard_enabled)
      error_message = "Public web access requires the verified production front door and edge guard."
    }
    precondition {
      condition     = !var.production_web_access_enabled || (var.legal_notice_enabled && var.legal_notice_reviewed && length(trimspace(var.legal_registered_office)) >= 20)
      error_message = "Public access requires a reviewed, accessible legal notice and verified company address."
    }
    precondition {
      condition     = !(var.terms_enabled || var.production_web_access_enabled) || (var.terms_enabled && var.terms_reviewed && var.legal_notice_enabled && var.legal_notice_reviewed && can(regex("^[0-9]{4}-[0-9]{2}-[0-9]{2}$", var.terms_effective_date)) && try(formatdate("YYYY-MM-DD", "${var.terms_effective_date}T00:00:00Z") == var.terms_effective_date && timecmp("${var.terms_effective_date}T00:00:00Z", plantimestamp()) <= 0, false))
      error_message = "Public access requires reviewed service terms and a valid effective date alongside the legal notice."
    }
    precondition {
      condition     = !var.native_registration_enabled || (var.legal_notice_enabled && var.legal_notice_reviewed && var.account_privacy_verified)
      error_message = "Registration requires the reviewed legal notice and verified account privacy/erasure workflow."
    }
    precondition {
      condition     = !var.nhtsa_lookup_enabled || var.nhtsa_transfer_reviewed
      error_message = "External VIN lookup requires reviewed transfer safeguards."
    }
    precondition {
      condition     = !var.native_apple_enabled && (!var.native_registration_enabled || (var.native_accounts_enabled && var.native_google_enabled)) && (!var.native_oauth_helper_enabled || var.native_accounts_enabled) && (!var.native_google_enabled || var.native_oauth_helper_enabled)
      error_message = "Google-only signup and OAuth require native sessions and a same-origin helper; Apple is not enabled."
    }
  }
}
resource "google_cloud_run_v2_service_iam_member" "approved_invokers" {
  for_each = var.deploy_application ? {
    for pair in setproduct(keys(local.workloads), var.approved_qa_or_admin_members) :
    "${pair[0]}:${pair[1]}" => { workload = pair[0], member = pair[1] }
  } : {}
  project  = var.project_id
  location = local.region
  name     = google_cloud_run_v2_service.app[each.value.workload].name
  role     = "roles/run.invoker"
  member   = each.value.member
}
output "cloud_sql_instance_connection_name" {
  value = google_sql_database_instance.postgres.connection_name
}
output "buckets" {
  value = { for key, bucket in google_storage_bucket.objects : key => bucket.name }
}
output "runtime_database_principals" {
  value = { for key, user in google_sql_user.runtime : key => user.name }
}
output "runtime_service_accounts" {
  value = { for key, sa in google_service_account.runtime : key => sa.email }
}
output "service_urls" {
  value = { for key, svc in google_cloud_run_v2_service.app : key => svc.uri }
}
