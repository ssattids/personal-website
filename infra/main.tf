terraform {
  required_version = ">= 1.9"

  required_providers {
    cloudflare = {
      source  = "cloudflare/cloudflare"
      version = "~> 5.30"
    }
  }
}

provider "cloudflare" {
  api_token = var.cloudflare_api_token
}

variable "cloudflare_api_token" {
  type      = string
  sensitive = true
}
variable "account_id" { type = string }
variable "domain" { type = string }
variable "worker_name" {
  type    = string
  default = "personal-website"
}

# Look up the existing zone so `terraform destroy` can never delete your domain.
data "cloudflare_zone" "site" {
  filter = { name = var.domain }
}

locals {
  zone_id = data.cloudflare_zone.site.zone_id
}

# Attach bare domain to the Worker (Cloudflare manages its DNS record and TLS cert).
resource "cloudflare_workers_custom_domain" "site" {
  account_id = var.account_id
  zone_id    = local.zone_id
  hostname   = var.domain
  service    = var.worker_name
}

# Proxied placeholder so Cloudflare receives www traffic for the redirect rule below.
resource "cloudflare_dns_record" "www" {
  zone_id = local.zone_id
  name    = "www.${var.domain}"
  type    = "A"
  content = "192.0.2.1"
  proxied = true
  ttl     = 1
  comment = "Placeholder for the www redirect (managed by Terraform)"
}

resource "cloudflare_ruleset" "redirects" {
  zone_id = local.zone_id
  name    = "Redirects"
  kind    = "zone"
  phase   = "http_request_dynamic_redirect"

  rules = [{
    ref         = "www_to_bare_domain"
    description = "Send www.${var.domain} to ${var.domain}"
    expression  = "(http.host eq \"www.${var.domain}\")"
    action      = "redirect"
    action_parameters = {
      from_value = {
        status_code           = 301
        preserve_query_string = true
        target_url = {
          expression = "concat(\"https://${var.domain}\", http.request.uri.path)"
        }
      }
    }
  }]
}

resource "cloudflare_zone_setting" "always_use_https" {
  zone_id    = local.zone_id
  setting_id = "always_use_https"
  value      = "on"
}

resource "cloudflare_zone_setting" "min_tls_version" {
  zone_id    = local.zone_id
  setting_id = "min_tls_version"
  value      = "1.2"
}
