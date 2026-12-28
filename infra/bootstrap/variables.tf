variable "test_profile" {
  description = "Profile name in ~/.aws/config for the test account"
  type        = string
  default     = "snu-test"
}

variable "live_profile" {
  description = "Profile name in ~/.aws/config for the live account"
  type        = string
  default     = "snu-live"
}

variable "test_account_id" {
  type = string
  validation {
    condition     = can(regex("^[0-9]{12}$", var.test_account_id))
    error_message = "An AWS account number has 12 digits."
  }
}

variable "live_account_id" {
  type = string
  validation {
    condition     = can(regex("^[0-9]{12}$", var.live_account_id))
    error_message = "An AWS account number has 12 digits."
  }
}

variable "region" {
  type    = string
  default = "ap-south-1"
}

variable "github_owner" {
  description = "GitHub organisation"
  type        = string
}

variable "github_repository" {
  type    = string
  default = "shyampur-natya-utsab"
}

variable "super_admin_email" {
  type      = string
  sensitive = true
}

variable "accounts_with_github_provider" {
  description = "Account numbers that already have token.actions.githubusercontent.com under IAM, Identity providers"
  type        = list(string)
  default     = []
}

variable "protect_branches" {
  type    = bool
  default = false
}
