# Direct IAP makes the browser QA URL available only to approved organization
# identities without exposing the Cloud Run application to anonymous traffic.
variable "staging_browser_qa_enabled" {
  description = "Enable owner-only browser access with Google-managed IAP in staging."
  type        = bool
  default     = false
}
locals {
  staging_browser_qa = var.deploy_application && var.environment == "staging" && var.staging_browser_qa_enabled
}
resource "google_project_service_identity" "iap" {
  count      = local.staging_browser_qa ? 1 : 0
  provider   = google-beta
  project    = var.project_id
  service    = "iap.googleapis.com"
  depends_on = [google_project_service.required]
}
resource "google_cloud_run_v2_service_iam_member" "staging_iap_invoker" {
  count    = local.staging_browser_qa ? 1 : 0
  project  = var.project_id
  location = local.region
  name     = google_cloud_run_v2_service.app["public"].name
  role     = "roles/run.invoker"
  member   = google_project_service_identity.iap[0].member
}
resource "google_iap_web_cloud_run_service_iam_member" "staging_qa_user" {
  for_each               = local.staging_browser_qa ? var.approved_qa_or_admin_members : toset([])
  project                = var.project_id
  location               = local.region
  cloud_run_service_name = google_cloud_run_v2_service.app["public"].name
  role                   = "roles/iap.httpsResourceAccessor"
  member                 = each.value
  depends_on             = [google_cloud_run_v2_service_iam_member.staging_iap_invoker]
}
