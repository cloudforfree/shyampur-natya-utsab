# Empty unless attach_domain is true, on the live site. The certificate comes from
# infra/domain, and the DNS records are in Cloudflare.
locals {
  addresses = var.attach_domain ? [var.domain_name, "www.${var.domain_name}"] : []
}
