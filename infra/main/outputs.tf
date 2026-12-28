output "url" { value = "https://${var.attach_domain ? local.addresses[0] : aws_cloudfront_distribution.main.domain_name}" }
output "cloudfront_url" { value = "https://${aws_cloudfront_distribution.main.domain_name}" }
output "distribution_id" { value = aws_cloudfront_distribution.main.id }
output "site_bucket" { value = aws_s3_bucket.this["site"].id }
output "user_pool_id" { value = aws_cognito_user_pool.main.id }
