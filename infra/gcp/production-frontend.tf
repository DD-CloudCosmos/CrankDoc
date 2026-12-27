# Production-only: certificate preparation is separate from traffic activation.
# Never add DNS records here. The owner approves the exact domain and costs,
# then verifies DNS authorizations and TLS before moving the public hostname.
variable "production_certificate_preparation_enabled" {
  type    = bool
  default = false
}
variable "production_www_redirect_enabled" {
  description = "Prepare a second TLS hostname and redirect www to the canonical production origin."
  type        = bool
  default     = false
}
variable "production_frontend_enabled" {
  type    = bool
  default = false
}
variable "production_web_access_enabled" {
  description = "Activate unauthenticated web access only after the edge guard is attached and verified."
  type        = bool
  default     = false
}
variable "production_edge_guard_enabled" {
  description = "Enable approved production-only Cloud Armor Standard protection before public web access."
  type        = bool
  default     = false
}
locals {
  production_certificate = var.environment == "production" && var.production_certificate_preparation_enabled
  production_frontend    = local.production_certificate && var.production_frontend_enabled
  production_www         = local.production_frontend && var.production_www_redirect_enabled
}
resource "google_project_service" "certificate_manager" {
  count              = local.production_certificate ? 1 : 0
  project            = var.project_id
  service            = "certificatemanager.googleapis.com"
  disable_on_destroy = false
}
resource "google_certificate_manager_dns_authorization" "production" {
  count      = local.production_certificate ? 1 : 0
  project    = var.project_id
  name       = "crankdoc-production-dns"
  location   = "global"
  domain     = local.host
  type       = "PER_PROJECT_RECORD"
  depends_on = [google_project_service.certificate_manager]
  lifecycle {
    precondition {
      condition     = var.billable_resources_approved && !endswith(local.host, ".run.app") && !endswith(local.host, ".vercel.app") && !strcontains(var.project_id, "staging")
      error_message = "Prepare only an explicitly approved production custom domain in a separate project."
    }
  }
}
resource "google_certificate_manager_certificate" "production" {
  count    = local.production_certificate ? 1 : 0
  project  = var.project_id
  name     = "crankdoc-production"
  location = "global"
  managed {
    domains            = [local.host]
    dns_authorizations = [google_certificate_manager_dns_authorization.production[0].id]
  }
}
resource "google_certificate_manager_certificate_map" "production" {
  count   = local.production_frontend ? 1 : 0
  project = var.project_id
  name    = "crankdoc-production"
}
resource "google_certificate_manager_certificate_map_entry" "production" {
  count        = local.production_frontend ? 1 : 0
  project      = var.project_id
  name         = "crankdoc-production"
  map          = google_certificate_manager_certificate_map.production[0].name
  hostname     = local.host
  certificates = [google_certificate_manager_certificate.production[0].id]
}
# Separate www certificate, preserving the original canonical certificate and DNS authorization.
resource "google_certificate_manager_dns_authorization" "production_www" {
  count      = local.production_www ? 1 : 0
  project    = var.project_id
  name       = "crankdoc-production-www-dns"
  location   = "global"
  domain     = "www.${local.host}"
  type       = "PER_PROJECT_RECORD"
  depends_on = [google_project_service.certificate_manager]
}
resource "google_certificate_manager_certificate" "production_www" {
  count    = local.production_www ? 1 : 0
  project  = var.project_id
  name     = "crankdoc-production-www"
  location = "global"
  managed {
    domains            = ["www.${local.host}"]
    dns_authorizations = [google_certificate_manager_dns_authorization.production_www[0].id]
  }
}
resource "google_certificate_manager_certificate_map_entry" "production_www" {
  count        = local.production_www ? 1 : 0
  project      = var.project_id
  name         = "crankdoc-production-www"
  map          = google_certificate_manager_certificate_map.production[0].name
  hostname     = "www.${local.host}"
  certificates = [google_certificate_manager_certificate.production_www[0].id]
}
output "production_www_certificate_dns_record" {
  description = "Separate www DNS authorization only, no traffic switch."
  value       = local.production_www ? google_certificate_manager_dns_authorization.production_www[0].dns_resource_record : []
}
resource "google_compute_global_address" "production" {
  count        = local.production_frontend ? 1 : 0
  project      = var.project_id
  name         = "crankdoc-production"
  address_type = "EXTERNAL"
  ip_version   = "IPV4"
  depends_on   = [google_project_service.required]
}
resource "google_compute_region_network_endpoint_group" "production" {
  count                 = local.production_frontend ? 1 : 0
  project               = var.project_id
  name                  = "crankdoc-production-web"
  region                = local.region
  network_endpoint_type = "SERVERLESS"
  cloud_run {
    service = google_cloud_run_v2_service.app["public"].name
  }
  lifecycle {
    precondition {
      condition     = var.deploy_application && var.allow_public_invocation && var.billable_resources_approved
      error_message = "Activate a production frontend only after separate cutover authorization and deployed native app."
    }
  }
}
resource "google_compute_backend_service" "production" {
  count                 = local.production_frontend ? 1 : 0
  project               = var.project_id
  name                  = "crankdoc-production-web"
  load_balancing_scheme = "EXTERNAL_MANAGED"
  protocol              = "HTTP"
  enable_cdn            = false
  security_policy       = var.production_edge_guard_enabled ? google_compute_security_policy.production[0].id : null
  backend {
    group = local.production_information ? google_compute_region_network_endpoint_group.information[0].id : google_compute_region_network_endpoint_group.production[0].id
  }
  log_config {
    enable = false
  }
}
resource "google_compute_url_map" "production_https" {
  count           = local.production_frontend ? 1 : 0
  project         = var.project_id
  name            = "crankdoc-production-https"
  default_service = google_compute_backend_service.production[0].id
  dynamic "host_rule" {
    for_each = local.production_www ? [1] : []
    content {
      hosts        = ["www.${local.host}"]
      path_matcher = "canonical-www-redirect"
    }
  }
  dynamic "path_matcher" {
    for_each = local.production_www ? [1] : []
    content {
      name = "canonical-www-redirect"
      default_url_redirect {
        host_redirect          = local.host
        redirect_response_code = "MOVED_PERMANENTLY_DEFAULT"
        strip_query            = true
      }
    }
  }
}
resource "google_compute_ssl_policy" "production" {
  count           = local.production_frontend ? 1 : 0
  project         = var.project_id
  name            = "crankdoc-production-modern"
  profile         = "MODERN"
  min_tls_version = "TLS_1_2"
}
resource "google_compute_target_https_proxy" "production" {
  count           = local.production_frontend ? 1 : 0
  project         = var.project_id
  name            = "crankdoc-production-https"
  url_map         = google_compute_url_map.production_https[0].id
  ssl_policy      = google_compute_ssl_policy.production[0].id
  certificate_map = "//certificatemanager.googleapis.com/${google_certificate_manager_certificate_map.production[0].id}"
  depends_on      = [google_certificate_manager_certificate_map_entry.production]
}
resource "google_compute_global_forwarding_rule" "production_https" {
  count                 = local.production_frontend ? 1 : 0
  project               = var.project_id
  name                  = "crankdoc-production-https"
  load_balancing_scheme = "EXTERNAL_MANAGED"
  network_tier          = "PREMIUM"
  ip_address            = google_compute_global_address.production[0].id
  target                = google_compute_target_https_proxy.production[0].id
  port_range            = "443"
}
resource "google_compute_url_map" "production_http" {
  count   = local.production_frontend ? 1 : 0
  project = var.project_id
  name    = "crankdoc-production-http-redirect"
  default_url_redirect {
    https_redirect         = true
    host_redirect          = local.host
    redirect_response_code = "MOVED_PERMANENTLY_DEFAULT"
    strip_query            = false
  }
}
resource "google_compute_target_http_proxy" "production" {
  count   = local.production_frontend ? 1 : 0
  project = var.project_id
  name    = "crankdoc-production-http-redirect"
  url_map = google_compute_url_map.production_http[0].id
}
resource "google_compute_global_forwarding_rule" "production_http" {
  count                 = local.production_frontend ? 1 : 0
  project               = var.project_id
  name                  = "crankdoc-production-http"
  load_balancing_scheme = "EXTERNAL_MANAGED"
  network_tier          = "PREMIUM"
  ip_address            = google_compute_global_address.production[0].id
  target                = google_compute_target_http_proxy.production[0].id
  port_range            = "80"
}
output "production_certificate_dns_record" {
  description = "Review and separately approve this validation CNAME; it does not change traffic."
  value       = local.production_certificate ? google_certificate_manager_dns_authorization.production[0].dns_resource_record : []
}
output "production_frontend_ipv4" {
  description = "Only change public DNS after certificate ACTIVE and verified pre-cutover tests."
  value       = local.production_frontend ? google_compute_global_address.production[0].address : null
}
