# Optional login ONLY for one existing approved named admin. Cloud SQL Studio
# can use IAM database authentication; no Studio or project IAM grant here.
# The separate queue-reader membership must be reviewed and verified in SQL.
variable "production_erasure_queue_login_enabled" {
  type    = bool
  default = false
}
variable "production_erasure_queue_operator_member" {
  description = "Exact existing named approved operator (user:email); no IAM grants are created."
  type        = string
  default     = ""
}
variable "production_erasure_queue_access_reviewed" {
  description = "Verified existing operator IAM access, protected response handling, and queue SQL migration."
  type        = bool
  default     = false
}
locals {
  prod_erasure_queue_login = local.prod_erasure_worker_context && var.production_erasure_queue_access_reviewed && var.production_erasure_queue_login_enabled && can(regex("^user:[^@[:space:]]+@[^@[:space:]]+$", var.production_erasure_queue_operator_member)) && contains(var.approved_qa_or_admin_members, var.production_erasure_queue_operator_member)
}
resource "terraform_data" "prod_erasure_queue_gate" {
  count = var.production_erasure_queue_login_enabled ? 1 : 0
  lifecycle {
    precondition {
      condition     = local.prod_erasure_queue_login
      error_message = "Queue login must be an existing named approved operator after private access and queue schema review."
    }
  }
}
resource "google_sql_user" "prod_erasure_queue_operator" {
  count      = local.prod_erasure_queue_login ? 1 : 0
  project    = var.project_id
  name       = trimprefix(var.production_erasure_queue_operator_member, "user:")
  instance   = google_sql_database_instance.postgres.name
  type       = "CLOUD_IAM_USER"
  depends_on = [terraform_data.prod_erasure_queue_gate]
}
