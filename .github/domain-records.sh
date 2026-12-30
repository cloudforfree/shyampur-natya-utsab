#!/usr/bin/env bash
# After the live site accepts the domain: is Cloudflare pointing here yet? If not, show the two records to change.
set -euo pipefail
name=$1; cdn=$2
say() { echo "$1"; echo "$1" >> "$GITHUB_STEP_SUMMARY"; }
opens() { local got; got=$(curl -fsS --max-time 15 "https://$1/api/config" 2> /dev/null) || return 1; [[ $got == *'"environment":"live"'* ]]; }
if opens "$name" && opens "www.$name"; then say "### The domain is on: https://$name"; exit 0; fi
say "### Last step for $name: replace two records in Cloudflare"
say "Delete the old A, AAAA or CNAME records named $name (@) and www, then add these. Leave MX, TXT and the two records that start with an underscore as they are."
say ''
say '| Type | Name | Target | Proxy |'; say '|---|---|---|---|'
say "| CNAME | @ | $cdn | DNS only (grey cloud) |"; say "| CNAME | www | $cdn | DNS only (grey cloud) |"
say ''
say "From that moment the domain shows the new website instead of the old one."
