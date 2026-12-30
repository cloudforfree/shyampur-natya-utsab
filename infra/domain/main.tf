# The security certificate for the domain, on its own so that it can be proved in
# Cloudflare before anything about the live website changes. Lives in the live account.
# The DNS records themselves stay in Cloudflare; nothing here touches them.
terraform {
  required_version = ">= 1.11, < 2.0"
  required_providers {
    aws = { source = "hashicorp/aws", version = "~> 6.24" }
  }
  backend "s3" {}
}

variable "domain_name" { type = string }

provider "aws" {
  region = "us-east-1" # CloudFront reads certificates only from here
  default_tags { tags = { Project = "shyampur-natya-utsab" } }
}

resource "aws_acm_certificate" "main" {
  domain_name               = var.domain_name
  subject_alternative_names = ["www.${var.domain_name}"]
  validation_method         = "DNS"
  lifecycle { create_before_destroy = true }
}

output "certificate_arn" { value = aws_acm_certificate.main.arn }
output "proof" {
  value = [for o in aws_acm_certificate.main.domain_validation_options : { name = o.resource_record_name, value = o.resource_record_value }]
}
