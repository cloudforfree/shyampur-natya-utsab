#!/usr/bin/env bash
# Decides whether this deployment uses the real domain. Writes attach, name and certificate_arn.
# If anything is not ready it says so and the site simply stays on its CloudFront link.
set -euo pipefail
say() { echo "$1"; echo "$1" >> "$GITHUB_STEP_SUMMARY"; }

if [ -z "${DOMAIN_NAME:-}" ] || [ "$(echo "${ENABLE_DOMAIN:-}" | tr '[:upper:]' '[:lower:]')" != true ]; then
  say "Domain is off (DOMAIN_NAME and ENABLE_DOMAIN=true are both needed). Using the CloudFront link."; exit 0
fi
if [ "$SITE" != live ]; then say "The domain is for the live site. The test site keeps its CloudFront link."; exit 0; fi
name=$(echo "$DOMAIN_NAME" | tr '[:upper:]' '[:lower:]' | sed -E 's#^https?://##; s#^www\.##; s#/.*$##')
if ! echo "$name" | grep -Eq '^([a-z0-9-]+\.)+[a-z]{2,}$'; then echo "::error::DOMAIN_NAME should look like example.in"; exit 1; fi

cd infra/domain
terraform init -input=false -backend-config="bucket=$STATE_BUCKET" -backend-config="key=domain/terraform.tfstate" -backend-config="region=$AWS_REGION" -backend-config="use_lockfile=true" > /dev/null
TF_VAR_domain_name=$name terraform apply -input=false -auto-approve
certificate=$(terraform output -raw certificate_arn)
status() { aws acm describe-certificate --region us-east-1 --certificate-arn "$certificate" --query Certificate.Status --output text; }

now=$(status)
for _ in $(seq "${TRIES:-6}"); do [ "$now" = PENDING_VALIDATION ] || break; sleep "${PAUSE:-10}"; now=$(status); done
if [ "$now" = PENDING_VALIDATION ]; then
  say "### Next step for $name: add these two records in Cloudflare"
  say "They only prove to Amazon that the domain is yours. The old website and email are not affected."
  say ''
  say '| Type | Name | Target | Proxy |'; say '|---|---|---|---|'
  terraform output -json proof | jq -r '.[] | "| CNAME | \(.name | rtrimstr(".")) | \(.value | rtrimstr(".")) | DNS only (grey cloud) |"' | sort -u | while read -r row; do say "$row"; done
  say ''
  say "Wait about 10 minutes, then run this deployment again. Until then the site stays on its CloudFront link."; exit 0
fi
if [ "$now" != ISSUED ]; then echo "::error::The certificate for $name is $now. Nothing about the website was changed by this step."; exit 1; fi
{ echo "attach=true"; echo "name=$name"; echo "certificate_arn=$certificate"; } >> "$GITHUB_OUTPUT"
say "The certificate for $name is ready."
