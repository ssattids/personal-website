# Deploying to Cloudflare

Deploy this static site to Cloudflare Workers with optional custom domain (Terraform) and GitHub Actions CI/CD. Do the steps in order.

> Written Dec 2026 for Wrangler 4.172, Terraform 1.17, and Cloudflare Terraform provider 5.30. Steps 1–3 have been run against a live Cloudflare account; Step 4's workflows pass `actionlint` but haven't run yet. Replace `example.com` and `<subdomain>` with your own values.

## Overview & cost

- **Prereqs:** Docker Desktop, `git`, and GitHub CLI (`gh`) for CI secrets. Docker Compose, `wrangler@4`, `front-end/wrangler.jsonc`, and `.gitignore` are already configured in this repo (see `README.md` for local dev/lint commands).
- **Credentials:** Two gitignored files hold them, never git (this repo is public). `.env` has the deploy token and Account ID: Docker Compose reads it, and `gh secret set -f .env` copies it to GitHub for CI. `infra/terraform.tfvars` has Terraform's token, which never goes to GitHub.
- **Cost:** **$0/mo** on Cloudflare's Workers Free plan (no card, hard limits—past a limit requests error until midnight UTC rather than billing you). Static file hosting has no traffic limit. The only optional cost is a domain (~$10–11/yr for a `.com` at cost via Cloudflare).
- **Stay at $0:** Decline Workers Paid and paid domain plans, don't enable R2, and leave **Workers Caching** off (otherwise static requests count as Worker invocations). **Billing → Subscriptions** should only ever list your domain.

Each tool owns one area so they never overwrite each other:

| Owns | Where |
| --- | --- |
| Built site files (`front-end/dist/`) | GitHub Actions (`wrangler deploy` in Docker) |
| Worker name, SPA fallback, headers | `front-end/wrangler.jsonc`, `front-end/public/_headers` |
| Domain, DNS, `www` redirect, HTTPS, email | Terraform (`infra/`) |
| Account, API tokens, domain purchase | Cloudflare dashboard (one-time) |

## 1. Account & domain

1. Sign up at [dash.cloudflare.com/sign-up](https://dash.cloudflare.com/sign-up), verify your email, and turn on 2FA (**My Profile → Authentication**).
2. Domain (pick one):
   - **Buy at Cloudflare:** **Domain Registration → Register Domains** (adds a card, renews yearly at cost, creates the DNS zone automatically).
   - **Bring your own:** **Add a domain** (Free plan) → set Cloudflare's nameservers at your registrar → wait for the active email → in **DNS → Records**, delete any imported `A`, `AAAA`, or `CNAME` records for the bare domain and `www`.
   - **No domain yet:** Skip this and Step 3. Your site works for free at `https://personal-website.<subdomain>.workers.dev`.

## 2. Add `_headers` & deploy once

`front-end/wrangler.jsonc` (SPA fallback, `workers_dev`, `preview_urls`) and `.gitignore` are already in the repo. Create `front-end/public/_headers` (Vite copies it into `dist/`; Cloudflare applies it as header rules):

```
/assets/*
  Cache-Control: public, max-age=31536000, immutable

/*
  X-Content-Type-Options: nosniff
  Referrer-Policy: strict-origin-when-cross-origin
  X-Frame-Options: DENY

https://:worker.:subdomain.workers.dev/*
  X-Robots-Tag: noindex
```

Everything outside `/assets/` keeps Cloudflare's default `max-age=0, must-revalidate` so deploys show up on the next load.

Create a deploy token, used by your Mac and GitHub Actions: **Manage Account → Account API Tokens → Create Token** → pick the **Edit Cloudflare Workers** template, scope it to your account + domain, and name it `deploy: personal website`. Copy `.env.example` to `.env` and fill in the token and your Account ID (the 32-character code after `dash.cloudflare.com/` in the dashboard's address bar). Docker Compose reads `.env` automatically.

Test locally, then run your first manual deploy:

```sh
# 1. Test the prod build locally at http://localhost:8787 (refresh /blog to verify SPA fallback; Ctrl-C to stop)
docker compose up --build

# 2. Build the image and deploy (--build rebuilds it, so the deploy has your latest files)
docker compose --profile deploy run --rm --build deploy
```

If the first deploy asks you to register a workers.dev subdomain, pick one you're happy to be public: it's in every workers.dev and preview URL. Check the printed `https://personal-website.<subdomain>.workers.dev` URL (home, `/blog`, `/contact`, and a note with a 3D figure). Commit `front-end/public/_headers`, `.env.example`, and any uncommitted Docker/Wrangler setup files.

## 3. Connect your domain with Terraform *(optional)*

Skip until you have an active domain. Terraform runs via the `terraform` service in `docker-compose.dev.yml`.

### Create a Terraform API token

In **My Profile → API Tokens → Create Token → Create Custom Token**, name it `terraform: personal website`, scope it to your account + specific zone, and set an expiry. It goes in `infra/terraform.tfvars` (below), not `.env`: `.env` is copied to GitHub, and CI shouldn't be able to change your DNS or email. The token editor groups permissions by product: search for **redirect** to find Single Redirect, and **Scripts** for Workers Scripts (an account permission).

| Scope | Permission | Access |
| --- | --- | --- |
| Account | Workers Scripts | Edit |
| Account | Email Routing Addresses *(email only)* | Edit |
| Zone | Zone | Read |
| Zone | DNS | Edit |
| Zone | Zone Settings | Edit |
| Zone | Single Redirect | Edit |
| Zone | Workers Routes | Edit |
| Zone | Email Routing Rules *(email only)* | Edit |

### Add the Terraform config

Create `infra/main.tf`:

```hcl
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
```

**Optional (`infra/email.tf`):** Forwards `hello@example.com` to your inbox. Skip if your domain already has `MX` records.

```hcl
variable "forward_to" { type = string }

resource "cloudflare_email_routing_dns" "site" {
  zone_id = local.zone_id
  name    = var.domain
}

# Click the verification link Cloudflare emails here before forwarding starts.
resource "cloudflare_email_routing_address" "inbox" {
  account_id = var.account_id
  email      = var.forward_to
}

resource "cloudflare_email_routing_rule" "hello" {
  zone_id = local.zone_id
  name    = "hello@ to my inbox"
  enabled = true

  matchers = [{
    type  = "literal"
    field = "to"
    value = "hello@${var.domain}"
  }]

  actions = [{
    type  = "forward"
    value = [cloudflare_email_routing_address.inbox.email]
  }]

  depends_on = [cloudflare_email_routing_dns.site]
}
```

Create `infra/terraform.tfvars` (already gitignored; omit `forward_to` if skipping email):

```hcl
cloudflare_api_token = "your-terraform-token"
account_id           = "your-account-id"
domain               = "example.com"
forward_to           = "you@gmail.com"
```

### Apply & verify

```sh
docker compose -f docker-compose.dev.yml run --rm terraform init
docker compose -f docker-compose.dev.yml run --rm terraform plan   # 8 resources (5 without email.tf)
docker compose -f docker-compose.dev.yml run --rm terraform apply
```

1. Click Cloudflare's verification email (if using `email.tf`), then test sending to `hello@example.com`.
2. Open `https://example.com` (the TLS cert can take a few minutes) and check `curl -sI https://www.example.com/blog` returns `301` to `https://example.com/blog`.
3. Commit `infra/*.tf` and `infra/.terraform.lock.hcl`.

*State:* `infra/terraform.tfstate` stays local (gitignored, $0). If you lose it, the live site is unaffected—re-import or delete those resources in the dashboard and re-apply. (HCP Terraform's free tier is an option later if you want remote state.)

## 4. CI/CD with GitHub Actions

### Add repo secrets

Copy the two values in `.env` (Step 2) into GitHub's repo secrets (`brew install gh && gh auth login` if needed). GitHub never shows them again, so `.env` stays your copy; run this again after changing either value:

```sh
gh secret set -f .env
```

### Add the workflows

Create `.github/workflows/deploy.yml` (lints, builds, and deploys on pushes to `main` or manual dispatch):

```yaml
name: Deploy

on:
  push:
    branches: [main]
  workflow_dispatch:

permissions:
  contents: read

concurrency:
  group: deploy-production
  cancel-in-progress: false

jobs:
  deploy:
    runs-on: ubuntu-latest
    timeout-minutes: 15
    steps:
      - uses: actions/checkout@v7

      - name: Lint and type-check
        run: docker compose -f docker-compose.test.yml run --rm front-end-lint

      - name: Build and deploy to Cloudflare
        run: docker compose --profile deploy run --rm deploy
        env:
          CLOUDFLARE_API_TOKEN: ${{ secrets.CLOUDFLARE_API_TOKEN }}
          CLOUDFLARE_ACCOUNT_ID: ${{ secrets.CLOUDFLARE_ACCOUNT_ID }}
```

Create `.github/workflows/preview.yml` (deploys `pr-<N>-personal-website.<subdomain>.workers.dev` on PRs, comments the URL, and deletes on close; skips fork PRs since they lack secrets):

```yaml
name: Preview

on:
  pull_request:
    types: [opened, synchronize, reopened, closed]

permissions:
  contents: read
  pull-requests: write

env:
  PREVIEW_NAME: pr-${{ github.event.pull_request.number }}

jobs:
  preview:
    if: github.event.action != 'closed' && github.event.pull_request.head.repo.full_name == github.repository
    runs-on: ubuntu-latest
    timeout-minutes: 15
    steps:
      - uses: actions/checkout@v7

      - name: Build
        run: docker compose --profile deploy build deploy

      - id: preview
        name: Create or update the preview
        run: |
          set -o pipefail
          output="$(docker compose --profile deploy run --rm deploy npx wrangler preview --name "$PREVIEW_NAME" --json)"
          printf '%s\n' "$output"
          preview_url="$(printf '%s' "$output" | jq -er '.preview.urls[0]')"
          echo "url=$preview_url" >> "$GITHUB_OUTPUT"
        env:
          CLOUDFLARE_API_TOKEN: ${{ secrets.CLOUDFLARE_API_TOKEN }}
          CLOUDFLARE_ACCOUNT_ID: ${{ secrets.CLOUDFLARE_ACCOUNT_ID }}

      - name: Comment the preview URL
        run: |
          gh pr comment "$PR_NUMBER" --edit-last --create-if-none --body "Preview: $PREVIEW_URL"
        env:
          GH_TOKEN: ${{ secrets.GITHUB_TOKEN }}
          PR_NUMBER: ${{ github.event.pull_request.number }}
          PREVIEW_URL: ${{ steps.preview.outputs.url }}

  cleanup:
    if: github.event.action == 'closed' && github.event.pull_request.head.repo.full_name == github.repository
    runs-on: ubuntu-latest
    timeout-minutes: 10
    steps:
      - uses: actions/checkout@v7

      - name: Delete the preview
        run: |
          docker compose --profile deploy run --rm deploy \
            npx wrangler preview delete --name "$PREVIEW_NAME" --skip-confirmation
        env:
          CLOUDFLARE_API_TOKEN: ${{ secrets.CLOUDFLARE_API_TOKEN }}
          CLOUDFLARE_ACCOUNT_ID: ${{ secrets.CLOUDFLARE_ACCOUNT_ID }}
```

Open a PR with both files—the preview comment confirms `preview.yml`, and merging confirms `deploy.yml`.

## Day-2 commands

- **Deploy an update by hand:** `docker compose --profile deploy run --rm --build deploy`. Without `--build`, it redeploys the image from the last build. More in `README.md` → Deploying.
- **Rollback:** `docker compose --profile deploy run --rm deploy npx wrangler rollback` (or **Workers & Pages → personal-website → Deployments**; Cloudflare keeps 100 versions; commit the fix so the next push doesn't overwrite it).
- **Update domain/infra:** Edit `infra/*.tf`, then re-run `terraform plan` and `terraform apply` from Step 3.
- **New deploy token:** Put it in `.env`, then run `gh secret set -f .env` so CI gets it too.
- **Tear down:**
  1. `docker compose -f docker-compose.dev.yml run --rm terraform destroy` *(leaves the domain & zone intact)*
  2. `docker compose --profile deploy run --rm deploy npx wrangler delete`
  3. Turn off domain auto-renew under **Domain Registration** if you no longer want the domain.

## Troubleshooting

| Symptom | Fix |
| --- | --- |
| Refreshing `/blog` returns 404 | Ensure `"not_found_handling": "single-page-application"` is in `front-end/wrangler.jsonc` |
| Deploy says you're not authenticated | `.env` is missing from the repo root, or its values are blank |
| `Authentication error [code: 10000]` | Missing token permission or wrong Account ID: fix `.env`, then `gh secret set -f .env` for CI |
| Terraform can't find the zone | Domain isn't active yet, or token is scoped to a different zone |
| Terraform can't add custom domain | Bare domain still has DNS records; delete them in **DNS → Records** |
| Terraform can't create redirect ruleset | A redirect rule already exists in the dashboard; delete it first |
| `plan` warns `failed to make http request for the dry run` with a 403 | The Terraform token is missing **Single Redirect: Edit**. Add it (editing keeps the same token), then re-run `plan` |
| Domain works elsewhere, but your Mac says `Could not resolve host` | Your Mac cached the "no record" answer from before `apply`, for up to 30 minutes. Wait, or run `sudo dscacheutil -flushcache; sudo killall -HUP mDNSResponder` |
| Mail to `hello@` doesn't arrive | Click the verification link Cloudflare emailed to your inbox |

*(For Docker/Node issues, see `README.md`.)*

## Later: backend & optional polish

- **Adding an `/api/*` backend:** Runs in the same Worker (no CORS), while static assets remain free and unlimited. Free Worker limits: 100k req/day and 10 ms CPU/req (`429` past the limit until midnight UTC). Follow Cloudflare's [Vite plugin tutorial](https://developers.cloudflare.com/workers/vite-plugin/tutorial/)—note this repo uses Vite 6, so install `@cloudflare/vite-plugin@1` (or upgrade Vite first) and set `"run_worker_first": ["/api/*"]` in `wrangler.jsonc`.
- **Free storage & add-ons:** **D1** (SQL: 5M reads / 100k writes/day, 5 GB), **KV** (100k reads / 1k writes/day, 1 GB), **Durable Objects** (SQLite, 100k req/day), **Turnstile** (spam protection), **`send_email` binding** (to your verified inbox, e.g. for a contact form), **Workers Logs** (0.5 GB/day, 7-day retention). Avoid **R2** (needs a card). Give PR previews separate bindings in `wrangler.jsonc`'s `previews` block.
- **Worker secrets:** Production via `wrangler secret put NAME`, previews via `wrangler preview base-config secret put NAME`, local dev via gitignored `front-end/.dev.vars`.
- **Optional polish:** Enable **Web Analytics** (free, cookieless) and **DNSSEC** in the dashboard; add `front-end/public/robots.txt`; replace `<Route path="*" element={<AboutPage />} />` in `front-end/src/App.tsx` with a real 404 page; add a `vite:preloadError` listener in `front-end/src/main.tsx` if you want tabs left open across a deploy to reload once on missing lazy chunks.

## Reference

[Static assets & billing](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/) · [Wrangler config](https://developers.cloudflare.com/workers/wrangler/configuration/) · [Previews](https://developers.cloudflare.com/workers/previews/) · [Terraform + Workers](https://developers.cloudflare.com/workers/platform/infrastructure-as-code/) · [Vite plugin tutorial](https://developers.cloudflare.com/workers/vite-plugin/tutorial/)
