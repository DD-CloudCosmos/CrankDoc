provider "google-beta" {
  project               = var.project_id
  region                = local.region
  billing_project       = var.project_id
  user_project_override = true
}
resource "google_firebase_project" "app" {
  provider   = google-beta
  project    = var.project_id
  depends_on = [google_project_service.required]
  lifecycle { prevent_destroy = true }
}
resource "google_apikeys_key" "firebase_web" {
  name         = "crankdoc-browser-auth"
  display_name = "CrankDoc restricted browser authentication"
  project      = var.project_id
  restrictions {
    browser_key_restrictions { allowed_referrers = ["${var.approved_frontend_origin}/*", "https://${var.project_id}.firebaseapp.com/*"] }
    api_targets { service = "identitytoolkit.googleapis.com" }
    api_targets { service = "securetoken.googleapis.com" }
  }
  depends_on = [google_project_service.required, google_firebase_project.app]
}
resource "google_firebase_web_app" "web" {
  provider     = google-beta
  project      = var.project_id
  display_name = "CrankDoc ${var.environment}"
  api_key_id   = google_apikeys_key.firebase_web.uid
  depends_on   = [google_firebase_project.app]
  lifecycle { prevent_destroy = true }
}
data "google_firebase_web_app_config" "web" {
  provider   = google-beta
  project    = var.project_id
  web_app_id = google_firebase_web_app.web.app_id
}
output "firebase_web_app_id" { value = google_firebase_web_app.web.app_id }
output "firebase_web_api_key" {
  value     = data.google_firebase_web_app_config.web.api_key
  sensitive = true
}
