mock_provider "google" {}
mock_provider "google-beta" {}

variables {
  project_id                   = "crankdoc-staging-local"
  environment                  = "staging"
  billable_resources_approved  = true
  database_tier                = "db-f1-micro"
  database_availability        = "ZONAL"
  approved_frontend_origin     = "https://crankdoc-staging.example.test"
  approved_qa_or_admin_members = ["user:qa@example.test"]
  deploy_application           = true
  app_image                    = "europe-west1-docker.pkg.dev/crankdoc-staging-local/crankdoc/crankdoc@sha256:aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"
}
run "staging_has_no_public_frontend" {
  command = plan
  assert {
    condition     = length(google_compute_global_forwarding_rule.production_https) == 0 && length(google_certificate_manager_dns_authorization.production) == 0 && !google_cloud_run_v2_service.app["public"].invoker_iam_disabled && !google_cloud_run_v2_service.app["public"].default_uri_disabled && length(google_compute_security_policy.production) == 0
    error_message = "Staging must not provision the public frontend or expose its service."
  }
}
run "prepare_certificate_without_traffic" {
  command = plan
  variables {
    project_id                                 = "crankdoc-production-test"
    environment                                = "production"
    approved_frontend_origin                   = "https://crankdoc.example.test"
    database_tier                              = "db-custom-1-3840"
    production_certificate_preparation_enabled = true
  }
  assert {
    condition     = length(google_certificate_manager_dns_authorization.production) == 1 && length(google_compute_global_forwarding_rule.production_https) == 0 && !google_cloud_run_v2_service.app["public"].invoker_iam_disabled && !google_cloud_run_v2_service.app["public"].default_uri_disabled && length(google_compute_security_policy.production) == 0
    error_message = "Certificate preparation must not create public traffic resources."
  }
}
run "approved_frontend_routes_only_public_workload" {
  command = plan
  variables {
    project_id                                 = "crankdoc-production-test"
    environment                                = "production"
    approved_frontend_origin                   = "https://crankdoc.example.test"
    database_tier                              = "db-custom-1-3840"
    production_certificate_preparation_enabled = true
    production_frontend_enabled                = true
    allow_public_invocation                    = true
    production_edge_guard_enabled              = true
    production_web_access_enabled              = true
    legal_notice_enabled                       = true
    legal_notice_reviewed                      = true
    legal_registered_office                    = "QA Address 1, 1000 Test City, Belgium"
    terms_enabled                              = true
    terms_reviewed                             = true
    terms_effective_date                       = "2026-01-01"
  }
  assert {
    condition     = length(google_compute_region_network_endpoint_group.production) == 1 && google_cloud_run_v2_service.app["public"].ingress == "INGRESS_TRAFFIC_INTERNAL_LOAD_BALANCER" && google_cloud_run_v2_service.app["private-admin"].ingress == "INGRESS_TRAFFIC_ALL" && google_cloud_run_v2_service.app["public"].invoker_iam_disabled && google_cloud_run_v2_service.app["public"].default_uri_disabled && !google_cloud_run_v2_service.app["private-admin"].invoker_iam_disabled && !google_cloud_run_v2_service.app["private-admin"].default_uri_disabled && length(google_compute_security_policy.production) == 1
    error_message = "Only the public workload can be reached by the production load balancer."
  }
  assert {
    condition     = length(google_compute_global_forwarding_rule.production_https) == 1 && length(google_compute_global_forwarding_rule.production_http) == 1 && google_compute_backend_service.production[0].enable_cdn == false
    error_message = "Production requires TLS and HTTP redirect without shared private response caching."
  }
}

run "edge_guard_attaches_before_web_access" {
  command = plan
  variables {
    project_id                                 = "crankdoc-production-test"
    environment                                = "production"
    approved_frontend_origin                   = "https://crankdoc.example.test"
    database_tier                              = "db-custom-1-3840"
    production_certificate_preparation_enabled = true
    production_frontend_enabled                = true
    allow_public_invocation                    = true
    production_edge_guard_enabled              = true
    production_web_access_enabled              = false
  }
  assert {
    condition     = length(google_compute_security_policy.production) == 1 && !google_cloud_run_v2_service.app["public"].invoker_iam_disabled && !google_cloud_run_v2_service.app["private-admin"].invoker_iam_disabled
    error_message = "The edge guard must be attached while all invocation checks are still enforced."
  }
  assert {
    condition     = google_compute_security_policy.production[0].advanced_options_config[0].json_parsing == "STANDARD" && google_compute_security_policy.production[0].advanced_options_config[0].log_level == "NORMAL" && google_compute_security_policy.production[0].advanced_options_config[0].request_body_inspection_size == "64KB"
    error_message = "Use JSON-aware request-body inspection without verbose logging."
  }
  assert {
    condition     = length([for rule in google_compute_security_policy.production[0].rule : rule if contains([200, 210], rule.priority) && rule.preview && can(regex("v422-stable", rule.match[0].expr[0].expression))]) == 2
    error_message = "Both latest stable WAF rules must remain in preview until tuned."
  }
}

run "public_web_denied_without_reviewed_legal_notice" {
  command = plan
  variables {
    project_id                                 = "crankdoc-production-test"
    environment                                = "production"
    approved_frontend_origin                   = "https://crankdoc.example.test"
    database_tier                              = "db-custom-1-3840"
    production_certificate_preparation_enabled = true
    production_frontend_enabled                = true
    allow_public_invocation                    = true
    production_edge_guard_enabled              = true
    production_web_access_enabled              = true
  }
  expect_failures = [google_cloud_run_v2_service.app["public"], google_cloud_run_v2_service.app["private-admin"]]
}

run "registration_denied_without_verified_erasure" {
  command = plan
  variables {
    native_accounts_enabled     = true
    native_registration_enabled = true
    native_google_enabled       = true
    native_oauth_helper_enabled = true
    legal_notice_enabled        = true
    legal_notice_reviewed       = true
    legal_registered_office     = "QA Address 1, 1000 Test City, Belgium"
  }
  expect_failures = [google_cloud_run_v2_service.app["public"], google_cloud_run_v2_service.app["private-admin"]]
}

run "external_vin_transfer_denied_without_review" {
  command = plan
  variables {
    nhtsa_lookup_enabled = true
  }
  expect_failures = [google_cloud_run_v2_service.app["public"], google_cloud_run_v2_service.app["private-admin"]]
}

run "google_only_provider_disables_password_at_source" {
  command = plan
  assert {
    condition     = google_identity_platform_config.identity.sign_in[0].email[0].enabled == false && google_identity_platform_config.identity.sign_in[0].email[0].password_required == false
    error_message = "Password and email-link sign-in must be disabled directly at Identity Platform."
  }
  assert {
    condition     = google_identity_platform_config.identity.sign_in[0].anonymous[0].enabled == false && google_identity_platform_config.identity.sign_in[0].phone_number[0].enabled == false
    error_message = "Guest workspace is local; anonymous and phone provider accounts remain disabled."
  }
}

run "reject_unapproved_apple_provider" {
  command = plan
  variables {
    native_accounts_enabled     = true
    native_oauth_helper_enabled = true
    native_apple_enabled        = true
  }
  expect_failures = [google_cloud_run_v2_service.app["public"], google_cloud_run_v2_service.app["private-admin"]]
}

run "public_web_denied_without_reviewed_terms" {
  command = plan
  variables {
    project_id                                 = "crankdoc-production-test"
    environment                                = "production"
    approved_frontend_origin                   = "https://crankdoc.example.test"
    database_tier                              = "db-custom-1-3840"
    production_certificate_preparation_enabled = true
    production_frontend_enabled                = true
    allow_public_invocation                    = true
    production_edge_guard_enabled              = true
    production_web_access_enabled              = true
    legal_notice_enabled                       = true
    legal_notice_reviewed                      = true
    legal_registered_office                    = "QA Address 1, 1000 Test City, Belgium"
  }
  expect_failures = [google_cloud_run_v2_service.app["public"], google_cloud_run_v2_service.app["private-admin"]]
}

run "reject_future_terms_even_if_reviewed" {
  command = plan
  variables {
    terms_enabled           = true
    terms_reviewed          = true
    terms_effective_date    = "2999-01-01"
    legal_notice_enabled    = true
    legal_notice_reviewed   = true
    legal_registered_office = "QA Address 1, 1000 Test City, Belgium"
  }
  expect_failures = [google_cloud_run_v2_service.app["public"], google_cloud_run_v2_service.app["private-admin"]]
}
