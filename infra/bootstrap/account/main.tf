# What one AWS account needs: trust in GitHub, a deploy role and a bucket for Terraform state.
terraform {
  required_providers {
    aws = { source = "hashicorp/aws" }
  }
}

variable "site" { type = string }
variable "account_id" { type = string }
variable "region" { type = string }
variable "github_owner" { type = string }
variable "github_repository" { type = string }
variable "repository_id" { type = string }
variable "create_provider" { type = bool }

locals {
  issuer = "token.actions.githubusercontent.com"
}

resource "aws_iam_openid_connect_provider" "github" {
  count          = var.create_provider ? 1 : 0
  url            = "https://${local.issuer}"
  client_id_list = ["sts.amazonaws.com"]
}

resource "aws_s3_bucket" "state" {
  bucket = "snu-tfstate-${var.site}-${var.account_id}"
  lifecycle { prevent_destroy = true }
}

resource "aws_s3_bucket_versioning" "state" {
  bucket = aws_s3_bucket.state.id
  versioning_configuration { status = "Enabled" }
}

resource "aws_s3_bucket_public_access_block" "state" {
  bucket                  = aws_s3_bucket.state.id
  block_public_acls       = true
  block_public_policy     = true
  ignore_public_acls      = true
  restrict_public_buckets = true
}

data "aws_iam_policy_document" "trust" {
  statement {
    actions = ["sts:AssumeRoleWithWebIdentity"]
    principals {
      type        = "Federated"
      identifiers = ["arn:aws:iam::${var.account_id}:oidc-provider/${local.issuer}"]
    }
    condition {
      test     = "StringEquals"
      variable = "${local.issuer}:aud"
      values   = ["sts.amazonaws.com"]
    }
    condition {
      test     = "StringLike"
      variable = "${local.issuer}:sub"
      values = [
        "repo:${var.github_owner}/${var.github_repository}:environment:${var.site}",
        # Newer repositories also carry fixed owner and repository numbers.
        "repo:${var.github_owner}@*/${var.github_repository}@${var.repository_id}:environment:${var.site}",
      ]
    }
  }
}

resource "aws_iam_role" "deploy" {
  name               = "snu-deploy-${var.site}"
  description        = "GitHub Actions, environment ${var.site}"
  assume_role_policy = data.aws_iam_policy_document.trust.json
  depends_on         = [aws_iam_openid_connect_provider.github]
}

# Each role can only touch things named snu-<its own site>-*, where AWS allows naming limits.
data "aws_iam_policy_document" "deploy" {
  statement {
    actions   = ["s3:*"]
    resources = ["arn:aws:s3:::snu-${var.site}-*"]
  }
  statement {
    actions   = ["s3:ListBucket"]
    resources = [aws_s3_bucket.state.arn]
  }
  statement {
    actions   = ["s3:GetObject", "s3:PutObject", "s3:DeleteObject"]
    resources = ["${aws_s3_bucket.state.arn}/*"]
  }
  statement {
    actions   = ["dynamodb:*"]
    resources = ["arn:aws:dynamodb:${var.region}:${var.account_id}:table/snu-${var.site}-*"]
  }
  statement {
    actions   = ["sns:*"]
    resources = ["arn:aws:sns:${var.region}:${var.account_id}:snu-${var.site}-*"]
  }
  statement {
    actions   = ["lambda:*"]
    resources = ["arn:aws:lambda:${var.region}:${var.account_id}:function:snu-${var.site}-*"]
  }
  statement {
    actions   = ["logs:*"]
    resources = ["arn:aws:logs:${var.region}:${var.account_id}:log-group:/aws/lambda/snu-${var.site}-*"]
  }
  statement {
    actions = [
      "iam:CreateRole", "iam:DeleteRole", "iam:GetRole", "iam:TagRole", "iam:UntagRole", "iam:UpdateRole", "iam:UpdateAssumeRolePolicy",
      "iam:PutRolePolicy", "iam:GetRolePolicy", "iam:DeleteRolePolicy", "iam:ListRolePolicies", "iam:ListAttachedRolePolicies",
      "iam:ListInstanceProfilesForRole", "iam:PassRole",
    ]
    resources = ["arn:aws:iam::${var.account_id}:role/snu-${var.site}-*"]
  }
  statement {
    actions   = ["apigateway:*"]
    resources = ["arn:aws:apigateway:${var.region}::/*"]
  }
  statement {
    actions   = ["cognito-idp:*", "cloudfront:*", "acm:*", "route53:*", "logs:DescribeLogGroups"]
    resources = ["*"]
  }
}

resource "aws_iam_role_policy" "deploy" {
  name   = "deploy"
  role   = aws_iam_role.deploy.id
  policy = data.aws_iam_policy_document.deploy.json
}
