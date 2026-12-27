# Global backend policy, Cloud Armor Standard. No organization policy change.
resource "google_compute_security_policy" "production" {
  count   = local.production_frontend && var.production_edge_guard_enabled ? 1 : 0
  project = var.project_id
  name    = "crankdoc-production-edge"
  type    = "CLOUD_ARMOR"
  advanced_options_config {
    json_parsing                 = "STANDARD"
    request_body_inspection_size = "64KB"
    log_level                    = "NORMAL"
  }
  # The canonical host is mandatory. The default Cloud Run URI is disabled.
  rule {
    priority = 100
    action   = "deny(403)"
    match {
      expr {
        expression = "!has(request.headers['host']) || request.headers['host'].lower() != '${local.host}'"
      }
    }
    description = "Require the canonical site host"
  }
  # In information mode deny every method and route outside the exact public set,
  # before the request can reach the independent serverless backend.
  dynamic "rule" {
    for_each = local.production_information ? [1] : []
    content {
      priority = 110
      action   = "deny(404)"
      match {
        expr {
          expression = "!(request.method == 'GET' || request.method == 'HEAD') || !(request.path == '/' || request.path == '/privacy' || request.path == '/terms' || request.path == '/site.css' || request.path == '/icon.svg' || request.path == '/workshop-hero.webp' || request.path == '/robots.txt' || request.path == '/sitemap.xml' || request.path == '/healthz')"
        }
      }
      description = "Information-only routes and read methods"
    }
  }
  # Initial WAF tuning rules use preview, with no claims of enforcement.
  rule {
    priority = 200
    action   = "deny(403)"
    preview  = true
    match {
      expr {
        expression = "evaluatePreconfiguredWaf('sqli-v422-stable', {'sensitivity': 1})"
      }
    }
    description = "SQL injection detection, preview during QA"
  }
  rule {
    priority = 210
    action   = "deny(403)"
    preview  = true
    match {
      expr {
        expression = "evaluatePreconfiguredWaf('xss-v422-stable', {'sensitivity': 1})"
      }
    }
    description = "Cross-site scripting detection, preview during QA"
  }
  rule {
    priority = 300
    action   = "throttle"
    match {
      expr {
        expression = "request.path.startsWith('/api/gcp/session') || request.path.startsWith('/api/gcp/erasure') || request.path.startsWith('/__/auth/') || (request.path == '/account' && request.method == 'POST')"
      }
    }
    rate_limit_options {
      conform_action = "allow"
      exceed_action  = "deny(429)"
      enforce_on_key = "IP"
      rate_limit_threshold {
        count        = 40
        interval_sec = 60
      }
    }
    description = "Authentication request limit per client IP"
  }
  rule {
    priority = 400
    action   = "throttle"
    match {
      expr {
        expression = "request.path.startsWith('/api/') || request.method == 'POST'"
      }
    }
    rate_limit_options {
      conform_action = "allow"
      exceed_action  = "deny(429)"
      enforce_on_key = "IP"
      rate_limit_threshold {
        count        = 180
        interval_sec = 60
      }
    }
    description = "API and mutation request limit per client IP"
  }
  rule {
    priority = 2147483647
    action   = "allow"
    match {
      versioned_expr = "SRC_IPS_V1"
      config {
        src_ip_ranges = ["*"]
      }
    }
    description = "Default allow for website requests"
  }
}
