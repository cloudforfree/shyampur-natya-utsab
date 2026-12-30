terraform {
  required_version = ">= 1.11, < 2.0"
  required_providers {
    aws     = { source = "hashicorp/aws", version = "~> 6.24" }
    archive = { source = "hashicorp/archive", version = "~> 2.7" }
    random  = { source = "hashicorp/random", version = "~> 3.7" }
  }
  backend "s3" {} # bucket, key and region come from the workflow
}

locals {
  name    = "snu-${var.environment}"
  is_live = var.environment == "live"
  account = data.aws_caller_identity.me.account_id
  tags    = { Project = "shyampur-natya-utsab", Environment = var.environment }
}

provider "aws" {
  region = var.region
  default_tags { tags = local.tags }
}

data "aws_caller_identity" "me" {}
