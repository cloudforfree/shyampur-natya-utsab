# Emails about ticket requests. The super admin chooses who gets them on the admin page.
resource "aws_sns_topic" "requests" {
  name         = "${local.name}-requests"
  display_name = "Shyampur Natya Utsab"
}

# CloudFront sends this with every call, and the API refuses calls without it.
resource "random_password" "origin_key" {
  length  = 40
  special = false
}

locals {
  test_switch = "arn:aws:lambda:${var.region}:${var.other_account_id}:function:snu-test-switch"
}

data "archive_file" "api" {
  type        = "zip"
  source_dir  = "${path.module}/../../api/src"
  output_path = "${path.module}/.build/api.zip"
}

data "aws_iam_policy_document" "lambda_trust" {
  statement {
    actions = ["sts:AssumeRole"]
    principals {
      type        = "Service"
      identifiers = ["lambda.amazonaws.com"]
    }
  }
}

resource "aws_iam_role" "api" {
  name               = "${local.name}-api"
  assume_role_policy = data.aws_iam_policy_document.lambda_trust.json
}

resource "aws_cloudwatch_log_group" "api" {
  name              = "/aws/lambda/${local.name}-api"
  retention_in_days = 30
}

data "aws_iam_policy_document" "api" {
  statement {
    actions   = ["logs:CreateLogStream", "logs:PutLogEvents"]
    resources = ["${aws_cloudwatch_log_group.api.arn}:*"]
  }
  statement {
    actions   = ["dynamodb:GetItem", "dynamodb:PutItem", "dynamodb:UpdateItem", "dynamodb:DeleteItem", "dynamodb:Query"]
    resources = [aws_dynamodb_table.main.arn]
  }
  statement {
    actions   = ["s3:PutObject", "s3:DeleteObject"]
    resources = ["${aws_s3_bucket.this["media"].arn}/media/*"]
  }
  statement {
    actions = [
      "cognito-idp:AdminCreateUser", "cognito-idp:AdminAddUserToGroup", "cognito-idp:AdminDeleteUser",
      "cognito-idp:AdminUserGlobalSignOut", "cognito-idp:AdminGetUser", "cognito-idp:AdminRemoveUserFromGroup",
      "cognito-idp:AdminListGroupsForUser", "cognito-idp:ListUsersInGroup",
    ]
    resources = [aws_cognito_user_pool.main.arn]
  }
  statement {
    actions   = ["sns:Publish", "sns:Subscribe", "sns:ConfirmSubscription", "sns:ListSubscriptionsByTopic", "sns:Unsubscribe"]
    resources = [aws_sns_topic.requests.arn, "${aws_sns_topic.requests.arn}:*"]
  }
  dynamic "statement" {
    for_each = local.is_live ? [1] : [] # the live site may press the test site's switch, nothing more
    content {
      actions   = ["lambda:InvokeFunction"]
      resources = [local.test_switch]
    }
  }
}

resource "aws_iam_role_policy" "api" {
  name   = "api"
  role   = aws_iam_role.api.id
  policy = data.aws_iam_policy_document.api.json
}

resource "aws_lambda_function" "api" {
  function_name    = "${local.name}-api"
  role             = aws_iam_role.api.arn
  runtime          = "nodejs24.x"
  architectures    = ["arm64"]
  handler          = "index.handler"
  filename         = data.archive_file.api.output_path
  source_code_hash = data.archive_file.api.output_base64sha256
  memory_size      = 512
  timeout          = 15

  environment {
    variables = merge({
      ENVIRONMENT  = var.environment
      TABLE        = aws_dynamodb_table.main.name
      TOPIC        = aws_sns_topic.requests.arn
      MEDIA_BUCKET = aws_s3_bucket.this["media"].id
      USER_POOL_ID = aws_cognito_user_pool.main.id
      CLIENT_ID    = aws_cognito_user_pool_client.web.id
      ORIGIN_KEY   = random_password.origin_key.result
    }, local.is_live ? { TEST_SWITCH = local.test_switch } : {})
  }
  depends_on = [aws_iam_role_policy.api, aws_cloudwatch_log_group.api]
}

resource "aws_apigatewayv2_api" "main" {
  name          = "${local.name}-api"
  protocol_type = "HTTP"
}

resource "aws_apigatewayv2_integration" "api" {
  api_id                 = aws_apigatewayv2_api.main.id
  integration_type       = "AWS_PROXY"
  integration_uri        = aws_lambda_function.api.invoke_arn
  payload_format_version = "2.0"
}

resource "aws_apigatewayv2_route" "all" {
  api_id    = aws_apigatewayv2_api.main.id
  route_key = "$default"
  target    = "integrations/${aws_apigatewayv2_integration.api.id}"
}

resource "aws_apigatewayv2_stage" "main" {
  api_id      = aws_apigatewayv2_api.main.id
  name        = "$default"
  auto_deploy = true
  default_route_settings {
    throttling_rate_limit  = 100
    throttling_burst_limit = 200
  }
}

resource "aws_lambda_permission" "api" {
  statement_id  = "http-api"
  action        = "lambda:InvokeFunction"
  function_name = aws_lambda_function.api.function_name
  principal     = "apigateway.amazonaws.com"
  source_arn    = "${aws_apigatewayv2_api.main.execution_arn}/*/*"
}

# ---- test only: the on/off switch that the live admin page uses ----
resource "aws_iam_role" "switch" {
  count              = local.is_live ? 0 : 1
  name               = "snu-test-switch"
  assume_role_policy = data.aws_iam_policy_document.lambda_trust.json
}

resource "aws_cloudwatch_log_group" "switch" {
  count             = local.is_live ? 0 : 1
  name              = "/aws/lambda/snu-test-switch"
  retention_in_days = 30
}

resource "aws_iam_role_policy" "switch" {
  count = local.is_live ? 0 : 1
  name  = "switch"
  role  = aws_iam_role.switch[0].id
  policy = jsonencode({ Version = "2012-10-17", Statement = [
    { Effect = "Allow", Action = ["cloudfront:GetDistributionConfig", "cloudfront:UpdateDistribution"], Resource = aws_cloudfront_distribution.main.arn },
    { Effect = "Allow", Action = ["logs:CreateLogStream", "logs:PutLogEvents"], Resource = "${aws_cloudwatch_log_group.switch[0].arn}:*" },
  ] })
}

resource "aws_lambda_function" "switch" {
  count            = local.is_live ? 0 : 1
  function_name    = "snu-test-switch"
  role             = aws_iam_role.switch[0].arn
  runtime          = "nodejs24.x"
  architectures    = ["arm64"]
  handler          = "switch.handler"
  filename         = data.archive_file.api.output_path
  source_code_hash = data.archive_file.api.output_base64sha256
  timeout          = 15
  environment { variables = { DISTRIBUTION_ID = aws_cloudfront_distribution.main.id } }
  depends_on = [aws_iam_role_policy.switch]
}

# Lets the live account in. There, only the live website's own role has been given this right.
resource "aws_lambda_permission" "switch" {
  count         = local.is_live ? 0 : 1
  statement_id  = "live-admin-page"
  action        = "lambda:InvokeFunction"
  function_name = aws_lambda_function.switch[0].function_name
  principal     = var.other_account_id
}
