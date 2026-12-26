# Synthetic mock-provider plans only. Never apply these test variables to GCP.
mock_provider "google" {
  override_during = plan
  mock_data "google_project" {
    defaults = { number = "123456789012" }
  }
  mock_resource "google_service_account" {
    defaults = { unique_id = "123456789012345678901" }
  }
}
mock_provider "google-beta" {}

variables {
  project_id                   = "crankdoc-staging-20261224"
  environment                  = "staging"
  billable_resources_approved  = true
  database_tier                = "db-f1-micro"
  database_availability        = "ZONAL"
  approved_frontend_origin     = "https://crankdoc-staging.example.test"
  approved_qa_or_admin_members = ["user:qa@example.test"]
  deploy_application           = true
  app_image                    = "europe-west1-docker.pkg.dev/crankdoc-staging-20261224/crankdoc/crankdoc@sha256:aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"
}

run "default_off" {
  command = plan
  assert {
    condition     = length(google_storage_bucket.erasure_ledger) == 0 && length(google_service_account.erasure_receipt) == 0 && length(google_project_iam_member.erasure_receipt_sql) == 0 && length(google_storage_bucket_iam_member.erasure_receipt_objects) == 0 && length(google_sql_user.erasure_receipt) == 0 && length(google_cloud_run_v2_service.erasure_receipt) == 0 && length(google_cloud_run_v2_service_iam_member.erasure_receipt_caller) == 0
    error_message = "Default plans must create no erasure workloads, ledger, login or grants."
  }
}
run "resources_without_permissions_or_service" {
  command = plan
  variables {
    staging_erasure_receipt_resources_enabled = true
    staging_erasure_ledger_retention_reviewed = true
    staging_erasure_ledger_retention_seconds  = 2592000 # synthetic test only, not a retention recommendation
  }
  assert {
    condition     = length(google_storage_bucket.erasure_ledger) == 1 && google_storage_bucket.erasure_ledger[0].uniform_bucket_level_access && google_storage_bucket.erasure_ledger[0].public_access_prevention == "enforced" && !google_storage_bucket.erasure_ledger[0].force_destroy && length(google_storage_bucket.erasure_ledger[0].lifecycle_rule) == 0
    error_message = "Ledger is private and has no implicit lifecycle purge."
  }
  assert {
    condition     = length(google_service_account.erasure_receipt) == 1 && length(google_project_iam_member.erasure_receipt_sql) == 0 && length(google_storage_bucket_iam_member.erasure_receipt_objects) == 0 && length(google_sql_user.erasure_receipt) == 0 && length(google_cloud_run_v2_service.erasure_receipt) == 0 && length(google_cloud_run_v2_service_iam_member.erasure_receipt_caller) == 0
    error_message = "Resource provisioning must not grant permissions, create login or deploy a service."
  }
}
run "permissions_exact_scope_no_activation" {
  command = plan
  variables {
    staging_erasure_receipt_resources_enabled   = true
    staging_erasure_ledger_retention_reviewed   = true
    staging_erasure_ledger_retention_seconds    = 2592000
    staging_erasure_receipt_permissions_enabled = true
  }
  assert {
    condition     = toset(google_project_iam_custom_role.erasure_receipt_objects[0].permissions) == toset(["storage.objects.create", "storage.objects.get"]) && toset(google_project_iam_custom_role.erasure_receipt_sql[0].permissions) == toset(["cloudsql.instances.get", "cloudsql.instances.connect", "cloudsql.instances.login"])
    error_message = "Receipt writer gets only immutable ledger create/get and exact Cloud SQL connection/login permissions."
  }
  assert {
    condition     = google_project_iam_member.erasure_receipt_sql[0].condition[0].expression == "resource.name == 'projects/crankdoc-staging-20261224/instances/crankdoc-postgres' && resource.service == 'sqladmin.googleapis.com'" && google_storage_bucket_iam_member.erasure_receipt_objects[0].condition[0].expression == "resource.name.startsWith('projects/_/buckets/crankdoc-staging-20261224-erasure-ledger/objects/requests/')"
    error_message = "Cloud SQL and object permissions must be explicitly scoped."
  }
  assert {
    condition     = length(google_sql_user.erasure_receipt) == 1 && google_sql_user.erasure_receipt[0].type == "CLOUD_IAM_SERVICE_ACCOUNT" && length(google_cloud_run_v2_service.erasure_receipt) == 0 && length(google_cloud_run_v2_service_iam_member.erasure_receipt_caller) == 0
    error_message = "Only the dedicated IAM login is provisioned; no service or invoker yet."
  }
}
run "private_service_without_invoker" {
  command = plan
  variables {
    staging_erasure_receipt_resources_enabled   = true
    staging_erasure_ledger_retention_reviewed   = true
    staging_erasure_ledger_retention_seconds    = 2592000
    staging_erasure_receipt_permissions_enabled = true
    staging_erasure_receipt_service_enabled     = true
    staging_erasure_receipt_activation_verified = true
    staging_erasure_receipt_image               = "europe-west1-docker.pkg.dev/crankdoc-staging-20261224/crankdoc/erasure-receipt@sha256:aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"
  }
  assert {
    condition     = length(google_cloud_run_v2_service.erasure_receipt) == 1 && !google_cloud_run_v2_service.erasure_receipt[0].invoker_iam_disabled && !google_cloud_run_v2_service.erasure_receipt[0].iap_enabled && length(google_cloud_run_v2_service_iam_member.erasure_receipt_caller) == 0
    error_message = "Receipt service requires IAM without browser IAP and has no caller grant until reviewed."
  }
  assert {
    condition     = alltrue([for e in google_cloud_run_v2_service.app["public"].template[0].containers[0].env : !contains(["CRANKDOC_GCP_ERASURE_REQUESTS_ENABLED", "CRANKDOC_ERASURE_INTAKE_VERIFIED"], e.name)])
    error_message = "Receipt service IaC must not activate the requester."
  }
}
run "one_web_service_invoker" {
  command = plan
  variables {
    staging_erasure_receipt_resources_enabled   = true
    staging_erasure_ledger_retention_reviewed   = true
    staging_erasure_ledger_retention_seconds    = 2592000
    staging_erasure_receipt_permissions_enabled = true
    staging_erasure_receipt_service_enabled     = true
    staging_erasure_receipt_activation_verified = true
    staging_erasure_receipt_image               = "europe-west1-docker.pkg.dev/crankdoc-staging-20261224/crankdoc/erasure-receipt@sha256:aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"
    staging_erasure_receipt_invoker_enabled     = true
  }
  assert {
    condition     = length(google_cloud_run_v2_service_iam_member.erasure_receipt_caller) == 1 && google_cloud_run_v2_service_iam_member.erasure_receipt_caller[0].role == "roles/run.invoker" && google_cloud_run_v2_service_iam_member.erasure_receipt_caller[0].member == "serviceAccount:crankdoc-web@crankdoc-staging-20261224.iam.gserviceaccount.com"
    error_message = "The staging web identity is the only explicit service invoker."
  }
}
run "reject_production_even_if_opted_in" {
  command = plan
  variables {
    project_id                                = "crankdoc-production-test"
    environment                               = "production"
    database_tier                             = "db-custom-1-3840"
    staging_erasure_receipt_resources_enabled = true
    staging_erasure_ledger_retention_reviewed = true
    staging_erasure_ledger_retention_seconds  = 2592000
  }
  expect_failures = [terraform_data.erasure_receipt_gate[0]]
}
run "reject_permissions_without_resources" {
  command = plan
  variables {
    staging_erasure_receipt_permissions_enabled = true
  }
  expect_failures = [terraform_data.erasure_receipt_gate[0]]
}
run "reject_unreviewed_retention" {
  command = plan
  variables {
    staging_erasure_receipt_resources_enabled = true
  }
  expect_failures = [terraform_data.erasure_receipt_gate[0]]
}
run "reject_invoker_without_service" {
  command = plan
  variables {
    staging_erasure_receipt_invoker_enabled = true
  }
  expect_failures = [terraform_data.erasure_receipt_gate[0]]
}
run "reject_other_staging_project" {
  command = plan
  variables {
    project_id                                = "crankdoc-staging-local"
    staging_erasure_receipt_resources_enabled = true
    staging_erasure_ledger_retention_reviewed = true
    staging_erasure_ledger_retention_seconds  = 2592000
  }
  expect_failures = [terraform_data.erasure_receipt_gate[0]]
}
run "reject_wrong_image_even_if_verified" {
  command = plan
  variables {
    staging_erasure_receipt_resources_enabled   = true
    staging_erasure_ledger_retention_reviewed   = true
    staging_erasure_ledger_retention_seconds    = 2592000
    staging_erasure_receipt_permissions_enabled = true
    staging_erasure_receipt_service_enabled     = true
    staging_erasure_receipt_activation_verified = true
    staging_erasure_receipt_image               = "europe-west1-docker.pkg.dev/crankdoc-staging-20261224/crankdoc/erasure-worker@sha256:aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"
  }
  expect_failures = [terraform_data.erasure_receipt_gate[0]]
}
run "reject_service_without_verification" {
  command = plan
  variables {
    staging_erasure_receipt_resources_enabled   = true
    staging_erasure_ledger_retention_reviewed   = true
    staging_erasure_ledger_retention_seconds    = 2592000
    staging_erasure_receipt_permissions_enabled = true
    staging_erasure_receipt_service_enabled     = true
    staging_erasure_receipt_image               = "europe-west1-docker.pkg.dev/crankdoc-staging-20261224/crankdoc/erasure-receipt@sha256:aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"
  }
  expect_failures = [terraform_data.erasure_receipt_gate[0]]
}
run "reject_signup_relaxation" {
  command = plan
  variables {
    native_accounts_enabled                   = true
    native_registration_enabled               = true
    native_google_enabled                     = true
    native_oauth_helper_enabled               = true
    legal_notice_enabled                      = true
    legal_notice_reviewed                     = true
    account_privacy_verified                  = true
    legal_registered_office                   = "QA Address 1, 1000 Test City, Belgium"
    staging_erasure_receipt_resources_enabled = true
    staging_erasure_ledger_retention_reviewed = true
    staging_erasure_ledger_retention_seconds  = 2592000
  }
  expect_failures = [terraform_data.erasure_receipt_gate[0]]
}
