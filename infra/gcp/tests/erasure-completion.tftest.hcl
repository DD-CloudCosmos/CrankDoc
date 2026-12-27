# Synthetic mock plans only, no live key or state.
mock_provider "google" {
  override_during = plan
}
mock_provider "google-beta" {}
variables {
  project_id                   = "crankdoc-production-20261224"
  environment                  = "production"
  billable_resources_approved  = true
  database_tier                = "db-custom-1-3840"
  database_availability        = "ZONAL"
  approved_frontend_origin     = "https://crankdoc.com"
  approved_qa_or_admin_members = ["user:qa@example.test"]
  deploy_application           = true
  app_image                    = "europe-west1-docker.pkg.dev/crankdoc-production-20261224/crankdoc/crankdoc@sha256:aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"
}
run "default_off" {
  command = plan
  assert {
    condition     = length(google_secret_manager_secret.erasure_completion) == 0 && length(google_secret_manager_secret_iam_member.erasure_completion_web) == 0 && alltrue([for e in google_cloud_run_v2_service.app["public"].template[0].containers[0].env : !startswith(e.name, "CRANKDOC_ERASURE_COMPLETION")])
    error_message = "No secret, access or runtime flag by default."
  }
}
run "unbound_regional_secret_only" {
  command = plan
  variables {
    erasure_completion_release_approved  = true
    erasure_completion_resources_enabled = true
  }
  assert {
    condition     = length(google_secret_manager_secret.erasure_completion) == 1 && google_secret_manager_secret.erasure_completion[0].secret_id == "crankdoc-erasure-completion-signing" && google_secret_manager_secret.erasure_completion[0].replication[0].user_managed[0].replicas[0].location == "europe-west1" && length(google_secret_manager_secret_iam_member.erasure_completion_web) == 0
    error_message = "Secret definition is region-restricted and not granted yet."
  }
}
run "reject_unapproved_secret" {
  command = plan
  variables {
    erasure_completion_resources_enabled = true
  }
  expect_failures = [terraform_data.erasure_completion_gate[0]]
}
run "exact_secret_access_only" {
  command = plan
  variables {
    erasure_completion_release_approved      = true
    erasure_completion_resources_enabled     = true
    erasure_completion_secret_access_enabled = true
  }
  assert {
    condition     = length(google_secret_manager_secret_iam_member.erasure_completion_web) == 1 && google_secret_manager_secret_iam_member.erasure_completion_web[0].role == "roles/secretmanager.secretAccessor" && google_secret_manager_secret_iam_member.erasure_completion_web[0].secret_id == "crankdoc-erasure-completion-signing" && alltrue([for e in google_cloud_run_v2_service.app["public"].template[0].containers[0].env : !startswith(e.name, "CRANKDOC_ERASURE_COMPLETION")])
    error_message = "Only secret-specific grant, no key runtime use yet."
  }
}
run "reject_unverified_runtime" {
  command = plan
  variables {
    erasure_completion_release_approved      = true
    erasure_completion_resources_enabled     = true
    erasure_completion_secret_access_enabled = true
    erasure_completion_runtime_enabled       = true
  }
  expect_failures = [terraform_data.erasure_completion_gate[0]]
}
run "reject_latest_alias" {
  command = plan
  variables {
    erasure_completion_release_approved      = true
    erasure_completion_resources_enabled     = true
    erasure_completion_secret_access_enabled = true
    erasure_completion_runtime_enabled       = true
    erasure_completion_activation_verified   = true
    erasure_completion_rate_limit_verified   = true
    erasure_completion_support_email         = "support@crankdoc.com"
    erasure_completion_ttl_days              = 90
    erasure_completion_secret_version        = "latest"
    production_edge_guard_enabled            = true
  }
  expect_failures = [terraform_data.erasure_completion_gate[0]]
}
run "runtime_only_public_pinned_secret_reference" {
  command = plan
  variables {
    erasure_completion_release_approved        = true
    erasure_completion_resources_enabled       = true
    erasure_completion_secret_access_enabled   = true
    erasure_completion_runtime_enabled         = true
    erasure_completion_activation_verified     = true
    erasure_completion_rate_limit_verified     = true
    erasure_completion_support_email           = "support@crankdoc.com"
    erasure_completion_ttl_days                = 90
    erasure_completion_secret_version          = "1"
    production_edge_guard_enabled              = true
    production_certificate_preparation_enabled = true
    production_frontend_enabled                = true
    allow_public_invocation                    = true
  }
  assert {
    condition     = length([for e in google_cloud_run_v2_service.app["public"].template[0].containers[0].env : e if e.name == "CRANKDOC_ERASURE_COMPLETION_KEY" && e.value_source[0].secret_key_ref[0].secret == "crankdoc-erasure-completion-signing" && e.value_source[0].secret_key_ref[0].version == "1"]) == 1
    error_message = "The key is only a pinned Secret Manager reference, never a plaintext Terraform input."
  }
  assert {
    condition     = alltrue([for e in google_cloud_run_v2_service.app["private-admin"].template[0].containers[0].env : !startswith(e.name, "CRANKDOC_ERASURE_COMPLETION")]) && alltrue([for e in google_cloud_run_v2_service.app["public"].template[0].containers[0].env : e.name != "CRANKDOC_GCP_ERASURE_REQUESTS_ENABLED"]) && google_identity_platform_config.identity.client[0].permissions[0].disabled_user_signup
    error_message = "Admin receives no key or flags; public intake and signup remain closed."
  }
}

run "reject_runtime_without_production_frontdoor" {
  command = plan
  variables {
    erasure_completion_release_approved      = true
    erasure_completion_resources_enabled     = true
    erasure_completion_secret_access_enabled = true
    erasure_completion_runtime_enabled       = true
    erasure_completion_activation_verified   = true
    erasure_completion_rate_limit_verified   = true
    erasure_completion_support_email         = "support@crankdoc.com"
    erasure_completion_ttl_days              = 90
    erasure_completion_secret_version        = "1"
    production_edge_guard_enabled            = true
  }
  expect_failures = [terraform_data.erasure_completion_gate[0]]
}

run "private_staging_runtime_only" {
  command = plan
  variables {
    project_id                               = "crankdoc-staging-20261224"
    environment                              = "staging"
    approved_frontend_origin                 = "https://crankdoc-web-422326180444.europe-west1.run.app"
    app_image                                = "europe-west1-docker.pkg.dev/crankdoc-staging-20261224/crankdoc/crankdoc@sha256:aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"
    staging_browser_qa_enabled               = true
    erasure_completion_release_approved      = true
    erasure_completion_resources_enabled     = true
    erasure_completion_secret_access_enabled = true
    erasure_completion_runtime_enabled       = true
    erasure_completion_activation_verified   = true
    erasure_completion_rate_limit_verified   = true
    erasure_completion_support_email         = "support@crankdoc.com"
    erasure_completion_ttl_days              = 90
    erasure_completion_secret_version        = "1"
  }
  assert {
    condition     = google_cloud_run_v2_service.app["public"].iap_enabled && !google_cloud_run_v2_service.app["public"].invoker_iam_disabled && google_identity_platform_config.identity.client[0].permissions[0].disabled_user_signup && length([for e in google_cloud_run_v2_service.app["public"].template[0].containers[0].env : e if e.name == "CRANKDOC_ERASURE_COMPLETION_KEY"]) == 1
    error_message = "Stage status proof is private IAP-only; no anonymous invocation or signup."
  }
}
