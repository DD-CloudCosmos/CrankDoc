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
    condition     = length(google_compute_global_forwarding_rule.production_https) == 0 && length(google_certificate_manager_dns_authorization.production) == 0 && length(google_cloud_run_v2_service_iam_member.public) == 0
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
    condition     = length(google_certificate_manager_dns_authorization.production) == 1 && length(google_compute_global_forwarding_rule.production_https) == 0 && length(google_cloud_run_v2_service_iam_member.public) == 0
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
  }
  assert {
    condition     = length(google_compute_region_network_endpoint_group.production) == 1 && google_cloud_run_v2_service.app["public"].ingress == "INGRESS_TRAFFIC_INTERNAL_LOAD_BALANCER" && google_cloud_run_v2_service.app["private-admin"].ingress == "INGRESS_TRAFFIC_ALL"
    error_message = "Only the public workload can be reached by the production load balancer."
  }
  assert {
    condition     = length(google_compute_global_forwarding_rule.production_https) == 1 && length(google_compute_global_forwarding_rule.production_http) == 1 && google_compute_backend_service.production[0].enable_cdn == false
    error_message = "Production requires TLS and HTTP redirect without shared private response caching."
  }
}
