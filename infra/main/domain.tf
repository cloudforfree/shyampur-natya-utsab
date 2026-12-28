# Everything here exists only when attach_domain is true, on the live site.
locals {
  addresses = var.attach_domain ? [var.domain_name, "www.${var.domain_name}"] : []
}

resource "aws_acm_certificate" "main" {
  count                     = var.attach_domain ? 1 : 0
  provider                  = aws.us_east_1
  domain_name               = local.addresses[0]
  subject_alternative_names = slice(local.addresses, 1, length(local.addresses))
  validation_method         = "DNS"
  lifecycle { create_before_destroy = true }
}

resource "aws_route53_record" "proof" {
  for_each = var.attach_domain ? {
    for o in aws_acm_certificate.main[0].domain_validation_options : o.domain_name => o
  } : {}
  zone_id         = var.zone_id
  name            = each.value.resource_record_name
  type            = each.value.resource_record_type
  records         = [each.value.resource_record_value]
  ttl             = 60
  allow_overwrite = true
}

resource "aws_acm_certificate_validation" "main" {
  count                   = var.attach_domain ? 1 : 0
  provider                = aws.us_east_1
  certificate_arn         = aws_acm_certificate.main[0].arn
  validation_record_fqdns = [for r in aws_route53_record.proof : r.fqdn]
  timeouts { create = "30m" }
}

resource "aws_route53_record" "site" {
  for_each = { for p in setproduct(local.addresses, ["A", "AAAA"]) : "${p[0]}-${p[1]}" => { name = p[0], type = p[1] } }
  zone_id  = var.zone_id
  name     = each.value.name
  type     = each.value.type
  alias {
    name                   = aws_cloudfront_distribution.main.domain_name
    zone_id                = aws_cloudfront_distribution.main.hosted_zone_id
    evaluate_target_health = false
  }
}
