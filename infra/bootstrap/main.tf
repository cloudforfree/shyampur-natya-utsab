# One-time setup, run from your own computer:
#   terraform init && terraform apply
# It connects GitHub to the test and live AWS accounts without access keys, makes a bucket
# for Terraform state in each, and creates the GitHub environments "test" and "live".
terraform {
  required_version = ">= 1.11, < 2.0"
  required_providers {
    aws    = { source = "hashicorp/aws", version = "~> 6.24" }
    github = { source = "integrations/github", version = "~> 6.6" }
  }
}

provider "aws" {
  alias               = "test"
  profile             = var.test_profile
  region              = var.region
  allowed_account_ids = [var.test_account_id] # stops you setting up the wrong account
  default_tags { tags = { Project = "shyampur-natya-utsab" } }
}

provider "aws" {
  alias               = "live"
  profile             = var.live_profile
  region              = var.region
  allowed_account_ids = [var.live_account_id]
  default_tags { tags = { Project = "shyampur-natya-utsab" } }
}

# Signs in with GITHUB_TOKEN, for example: export GITHUB_TOKEN=$(gh auth token)
provider "github" {
  owner = var.github_owner
}

locals {
  # GitHub environment => the only branch allowed to deploy to it
  sites   = { test = "test", live = "master" }
  account = { test = var.test_account_id, live = var.live_account_id }
  other   = { test = var.live_account_id, live = var.test_account_id }
}

data "github_repository" "site" {
  full_name = "${var.github_owner}/${var.github_repository}"
}

# ---------- AWS ----------
module "test" {
  source            = "./account"
  providers         = { aws = aws.test }
  site              = "test"
  account_id        = var.test_account_id
  region            = var.region
  github_owner      = var.github_owner
  github_repository = var.github_repository
  repository_id     = data.github_repository.site.repo_id
  create_provider   = !contains(var.accounts_with_github_provider, var.test_account_id)
}

module "live" {
  source            = "./account"
  providers         = { aws = aws.live }
  site              = "live"
  account_id        = var.live_account_id
  region            = var.region
  github_owner      = var.github_owner
  github_repository = var.github_repository
  repository_id     = data.github_repository.site.repo_id
  # An account can hold this only once, so skip it if test and live share an account.
  create_provider = !contains(var.accounts_with_github_provider, var.live_account_id) && var.live_account_id != var.test_account_id
  depends_on      = [module.test]
}

# ---------- GitHub ----------
resource "github_repository_environment" "site" {
  for_each    = local.sites
  repository  = var.github_repository
  environment = each.key
  deployment_branch_policy {
    protected_branches     = false
    custom_branch_policies = true
  }
}

# Without this, any branch could deploy to live.
resource "github_repository_environment_deployment_policy" "site" {
  for_each       = local.sites
  repository     = var.github_repository
  environment    = github_repository_environment.site[each.key].environment
  branch_pattern = each.value
}

resource "github_actions_environment_variable" "region" {
  for_each      = local.sites
  repository    = var.github_repository
  environment   = github_repository_environment.site[each.key].environment
  variable_name = "AWS_REGION"
  value         = var.region
}

# Kept as secrets so they are hidden in the logs, which anyone can read in a public repository.
resource "github_actions_environment_secret" "account" {
  for_each        = local.sites
  repository      = var.github_repository
  environment     = github_repository_environment.site[each.key].environment
  secret_name     = "AWS_ACCOUNT_ID"
  plaintext_value = local.account[each.key]
}

# The live admin page switches the test site off and on, so each side knows the other's account.
resource "github_actions_environment_secret" "other_account" {
  for_each        = local.sites
  repository      = var.github_repository
  environment     = github_repository_environment.site[each.key].environment
  secret_name     = "OTHER_ACCOUNT_ID"
  plaintext_value = local.other[each.key]
}

resource "github_actions_environment_secret" "super_admin" {
  for_each        = local.sites
  repository      = var.github_repository
  environment     = github_repository_environment.site[each.key].environment
  secret_name     = "SUPER_ADMIN_EMAIL"
  plaintext_value = var.super_admin_email
}

# Turn on after the first push: from then on, changes need a pull request that passes the checks.
resource "github_repository_ruleset" "branches" {
  count       = var.protect_branches ? 1 : 0
  name        = "test and master"
  repository  = var.github_repository
  target      = "branch"
  enforcement = "active"
  conditions {
    ref_name {
      include = ["refs/heads/test", "refs/heads/master"]
      exclude = []
    }
  }
  rules {
    deletion         = true
    non_fast_forward = true
    pull_request {}
    required_status_checks {
      dynamic "required_check" {
        for_each = ["branch-rule", "code", "infrastructure"]
        content { context = required_check.value }
      }
    }
  }
}

output "next" {
  value = "Done. Push the code to the test branch and open the Actions tab of ${data.github_repository.site.html_url}"
}
