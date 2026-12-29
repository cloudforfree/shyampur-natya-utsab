# The DNS zone for the domain, on its own so that switching the domain off and on
# never deletes DNS records. Lives in the live account.
terraform {
  required_version = ">= 1.11, < 2.0"
  required_providers {
    aws = { source = "hashicorp/aws", version = "~> 6.24" }
  }
  backend "s3" {}
}

variable "region" { type = string }
variable "domain_name" { type = string }

provider "aws" {
  region = var.region
  default_tags { tags = { Project = "shyampur-natya-utsab" } }
}

resource "aws_route53_zone" "main" {
  name = var.domain_name
  lifecycle { prevent_destroy = true }
}

output "zone_id" { value = aws_route53_zone.main.zone_id }
output "name_servers" { value = sort(aws_route53_zone.main.name_servers) }
