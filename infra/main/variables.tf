variable "environment" {
  type = string
  validation {
    condition     = contains(["test", "live"], var.environment)
    error_message = "environment must be test or live."
  }
}

variable "region" {
  type    = string
  default = "ap-south-1"
}

variable "other_account_id" {
  description = "On live: the test account. On test: the live account. They may be the same."
  type        = string
  sensitive   = true
}

# The workflow sets these three only when DOMAIN_NAME is set, ENABLE_DOMAIN is true
# and Amazon has issued the certificate. Live only: the test site keeps its CloudFront link. Otherwise the site stays on its CloudFront link.
variable "attach_domain" {
  type    = bool
  default = false
}

variable "domain_name" {
  type    = string
  default = ""
}

variable "certificate_arn" {
  type    = string
  default = ""
}
