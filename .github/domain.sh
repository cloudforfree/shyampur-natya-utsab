#!/usr/bin/env bash
# Decides whether this deployment uses the real domain. Writes attach, name and zone_id.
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
TF_VAR_region=$AWS_REGION TF_VAR_domain_name=$name terraform apply -input=false -auto-approve
zone=$(terraform output -raw zone_id)

wanted=$(terraform output -json name_servers | jq -r '.[]' | sort)
found=$(dig +short NS "$name" @1.1.1.1 | sed 's/\.$//' | tr '[:upper:]' '[:lower:]' | sort)
if [ "$wanted" != "$found" ]; then
  say "### One step left for $name"
  say "In GoDaddy, copy any records you still need (such as email) into Route 53 first. Then change the nameservers to these four and run this deployment again:"
  say '```'; say "$wanted"; say '```'
  say "Until then the site stays on its CloudFront link."; exit 0
fi
{ echo "attach=true"; echo "name=$name"; echo "zone_id=$zone"; } >> "$GITHUB_OUTPUT"
say "Domain is on: $name"
