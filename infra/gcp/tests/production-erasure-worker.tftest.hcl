# Mock tests only. Never apply the synthetic digest, flags or operators.
mock_provider "google" {
  override_during = plan
  mock_data "google_project" {
    defaults = { number = "595097064602" }
  }
  mock_resource "google_service_account" {
    defaults = { unique_id = "104396924259521537767" }
  }
}
mock_provider "google-beta" {}

variables {
  project_id                                     = "crankdoc-production-20261224"
  environment                                    = "production"
  billable_resources_approved                    = true
  database_tier                                  = "db-custom-1-3840"
  database_availability                          = "ZONAL"
  approved_frontend_origin                       = "https://crankdoc.com"
  approved_qa_or_admin_members                   = ["user:qa@example.test"]
  deploy_application                             = true
  app_image                                      = "europe-west1-docker.pkg.dev/crankdoc-production-20261224/crankdoc/crankdoc@sha256:aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"
  production_erasure_receipt_release_approved    = true
  production_erasure_receipt_resources_enabled   = true
  production_erasure_ledger_retention_reviewed   = true
  production_erasure_ledger_retention_seconds    = 2592000
  production_erasure_receipt_permissions_enabled = true
  production_erasure_receipt_service_enabled     = true
  production_erasure_receipt_activation_verified = true
  production_erasure_receipt_image               = "europe-west1-docker.pkg.dev/crankdoc-production-20261224/crankdoc/erasure-receipt@sha256:bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb"
  production_erasure_receipt_invoker_enabled     = true
}
run "default_off" {
  command = plan
  assert {
    condition     = length(google_service_account.prod_erasure_worker) == 0 && length(google_project_iam_custom_role.prod_erasure_worker_provider) == 0 && length(google_project_iam_member.prod_erasure_worker_provider) == 0 && length(google_cloud_run_v2_job.prod_erasure_worker) == 0
    error_message = "Worker must be entirely off by default."
  }
}
run "only_unbound_roles" {
  command = plan
  variables {
    production_erasure_worker_release_approved  = true
    production_erasure_worker_resources_enabled = true
  }
  assert {
    condition     = length(google_service_account.prod_erasure_worker) == 1 && length(google_project_iam_custom_role.prod_erasure_worker_provider) == 1 && length(google_project_iam_member.prod_erasure_worker_provider) == 0 && length(google_storage_bucket_iam_member.prod_erasure_worker_ledger) == 0 && length(google_sql_user.prod_erasure_worker) == 0 && length(google_cloud_run_v2_job.prod_erasure_worker) == 0
    error_message = "Identity and unbound role definitions are not runtime permissions."
  }
}
run "reject_grant_without_explicit_provider_review" {
  command = plan
  variables {
    production_erasure_worker_release_approved    = true
    production_erasure_worker_resources_enabled   = true
    production_erasure_worker_permissions_enabled = true
  }
  expect_failures = [terraform_data.prod_erasure_worker_gate[0]]
}
run "reject_unapproved_worker" {
  command = plan
  variables {
    production_erasure_worker_resources_enabled = true
  }
  expect_failures = [terraform_data.prod_erasure_worker_gate[0]]
}
run "reject_without_private_receipt_path" {
  command = plan
  variables {
    production_erasure_receipt_invoker_enabled  = false
    production_erasure_worker_release_approved  = true
    production_erasure_worker_resources_enabled = true
  }
  expect_failures = [terraform_data.prod_erasure_worker_gate[0]]
}
run "exact_permissions_no_job" {
  command = plan
  variables {
    production_erasure_worker_release_approved    = true
    production_erasure_worker_resources_enabled   = true
    production_erasure_worker_permissions_enabled = true
    production_erasure_worker_provider_reviewed   = true
  }
  assert {
    condition     = toset(google_project_iam_custom_role.prod_erasure_worker_sql[0].permissions) == toset(["cloudsql.instances.get", "cloudsql.instances.connect", "cloudsql.instances.login"]) && toset(google_project_iam_custom_role.prod_erasure_worker_ledger[0].permissions) == toset(["storage.objects.get"]) && toset(google_project_iam_custom_role.prod_erasure_worker_provider[0].permissions) == toset(["firebaseauth.users.get", "firebaseauth.users.update", "firebaseauth.users.delete"])
    error_message = "Exact three narrowly defined permission sets required."
  }
  assert {
    condition     = google_project_iam_member.prod_erasure_worker_sql[0].condition[0].expression == "resource.name == 'projects/crankdoc-production-20261224/instances/crankdoc-postgres' && resource.service == 'sqladmin.googleapis.com'" && google_storage_bucket_iam_member.prod_erasure_worker_ledger[0].condition[0].expression == "resource.name.startsWith('projects/_/buckets/crankdoc-production-20261224-erasure-ledger/objects/requests/')"
    error_message = "SQL primary and ledger receipt prefix have exact scope."
  }
  assert {
    condition     = google_project_iam_member.prod_erasure_worker_provider[0].member == "serviceAccount:crankdoc-erasure-worker@crankdoc-production-20261224.iam.gserviceaccount.com" && google_sql_user.prod_erasure_worker[0].type == "CLOUD_IAM_SERVICE_ACCOUNT" && length(google_cloud_run_v2_job.prod_erasure_worker) == 0
    error_message = "Only dedicated worker gets provider access and IAM SQL login."
  }
}
run "reject_unverified_job" {
  command = plan
  variables {
    production_erasure_worker_release_approved    = true
    production_erasure_worker_resources_enabled   = true
    production_erasure_worker_permissions_enabled = true
    production_erasure_worker_provider_reviewed   = true
    production_erasure_worker_job_enabled         = true
    production_erasure_worker_image               = "europe-west1-docker.pkg.dev/crankdoc-production-20261224/crankdoc/erasure-worker@sha256:cccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccc"
  }
  expect_failures = [terraform_data.prod_erasure_worker_gate[0]]
}
run "reject_wrong_image" {
  command = plan
  variables {
    production_erasure_worker_release_approved    = true
    production_erasure_worker_resources_enabled   = true
    production_erasure_worker_permissions_enabled = true
    production_erasure_worker_provider_reviewed   = true
    production_erasure_worker_job_enabled         = true
    production_erasure_worker_activation_verified = true
    production_erasure_worker_image               = "europe-west1-docker.pkg.dev/crankdoc-production-20261224/crankdoc/erasure-receipt@sha256:cccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccc"
  }
  expect_failures = [terraform_data.prod_erasure_worker_gate[0]]
}
run "job_has_no_default_request_or_automatic_retries" {
  command = plan
  variables {
    production_erasure_worker_release_approved    = true
    production_erasure_worker_resources_enabled   = true
    production_erasure_worker_permissions_enabled = true
    production_erasure_worker_provider_reviewed   = true
    production_erasure_worker_job_enabled         = true
    production_erasure_worker_activation_verified = true
    production_erasure_worker_image               = "europe-west1-docker.pkg.dev/crankdoc-production-20261224/crankdoc/erasure-worker@sha256:cccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccc"
  }
  assert {
    condition     = length(google_cloud_run_v2_job.prod_erasure_worker) == 1 && google_cloud_run_v2_job.prod_erasure_worker[0].template[0].task_count == 1 && google_cloud_run_v2_job.prod_erasure_worker[0].template[0].parallelism == 1 && google_cloud_run_v2_job.prod_erasure_worker[0].template[0].template[0].max_retries == 0 && length(google_cloud_run_v2_job.prod_erasure_worker[0].template[0].template[0].containers[0].args) == 0
    error_message = "Default invocation cannot delete anything; one task and no retries."
  }
  assert {
    condition     = alltrue([for e in google_cloud_run_v2_job.prod_erasure_worker[0].template[0].template[0].containers[0].env : !contains(["CRANKDOC_ERASURE_APPROVED_REQUEST_ID", "GOOGLE_APPLICATION_CREDENTIALS"], e.name)])
    error_message = "Never persist a request ID or credential in worker configuration."
  }
  assert {
    condition     = alltrue([for e in google_cloud_run_v2_service.app["public"].template[0].containers[0].env : !contains(["CRANKDOC_GCP_ERASURE_REQUESTS_ENABLED", "CRANKDOC_ERASURE_INTAKE_VERIFIED", "CRANKDOC_ERASURE_WORKER_ENABLED"], e.name)])
    error_message = "Worker preparation shall not activate public intake."
  }
}

run "reject_queue_login_without_review" {
  command = plan
  variables {
    production_erasure_worker_release_approved = true
    production_erasure_queue_login_enabled     = true
    production_erasure_queue_operator_member   = "user:qa@example.test"
  }
  expect_failures = [terraform_data.prod_erasure_queue_gate[0]]
}
run "reject_unapproved_queue_operator" {
  command = plan
  variables {
    production_erasure_worker_release_approved = true
    production_erasure_queue_login_enabled     = true
    production_erasure_queue_access_reviewed   = true
    production_erasure_queue_operator_member   = "user:unapproved@example.test"
  }
  expect_failures = [terraform_data.prod_erasure_queue_gate[0]]
}
run "queue_login_named_existing_operator_only" {
  command = plan
  variables {
    production_erasure_worker_release_approved = true
    production_erasure_queue_login_enabled     = true
    production_erasure_queue_access_reviewed   = true
    production_erasure_queue_operator_member   = "user:qa@example.test"
  }
  assert {
    condition     = length(google_sql_user.prod_erasure_queue_operator) == 1 && google_sql_user.prod_erasure_queue_operator[0].name == "qa@example.test" && google_sql_user.prod_erasure_queue_operator[0].type == "CLOUD_IAM_USER" && length(google_cloud_run_v2_job.prod_erasure_worker) == 0
    error_message = "Only named IAM SQL login, no worker job or new IAM access."
  }
}
