resource "google_service_account" "build" {
  account_id   = "crankdoc-build"
  display_name = "CrankDoc isolated container build"
  depends_on   = [google_project_service.required]
}
resource "google_storage_bucket" "build_source" {
  name                        = "${var.project_id}-build-input"
  project                     = var.project_id
  location                    = local.region
  uniform_bucket_level_access = true
  public_access_prevention    = "enforced"
  force_destroy               = false
  lifecycle_rule {
    condition { age = 1 }
    action { type = "Delete" }
  }
  depends_on = [google_project_service.required]
}
resource "google_storage_bucket_iam_member" "build_source_reader" {
  bucket = google_storage_bucket.build_source.name
  role   = "roles/storage.objectViewer"
  member = "serviceAccount:${google_service_account.build.email}"
}
resource "google_artifact_registry_repository_iam_member" "build_writer" {
  project    = var.project_id
  location   = local.region
  repository = google_artifact_registry_repository.app.repository_id
  role       = "roles/artifactregistry.writer"
  member     = "serviceAccount:${google_service_account.build.email}"
}
resource "google_project_iam_member" "build_logger" {
  project = var.project_id
  role    = "roles/logging.logWriter"
  member  = "serviceAccount:${google_service_account.build.email}"
}
output "build_service_account" { value = google_service_account.build.email }
output "build_source_bucket" { value = google_storage_bucket.build_source.name }
