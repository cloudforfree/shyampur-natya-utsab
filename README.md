# Shyampur Natya Utsab website

Bangla and English festival website with an admin area. Admins change all the content by filling in forms. Code changes are only for structure.

| Folder | What it is |
|---|---|
| `site/` | The website and admin pages (plain HTML, CSS and JavaScript, no build step) |
| `api/` | The server: ticket requests, admin forms, login checks |
| `infra/bootstrap/` | One-time setup with Terraform from your computer: AWS roles, state bucket, GitHub environments |
| `infra/main/` | Everything for one website; used twice, for test and for live |
| `infra/domain/` | Security certificate for the domain, made only when the domain is switched on |
| `dev/` | Try the site on your own computer, and the browser test |

## First-time setup

You need Terraform 1.11 or newer, the AWS CLI and the GitHub CLI (`gh`) on your computer.

**1. AWS accounts and login.** Follow [docs/aws-accounts.md](docs/aws-accounts.md): a management account, a test account, a live account, and one sign-in for all of them.

**2. Repository.** Create it in your organisation. On GitHub Free it must be public, because environments are not available in private repositories there. A private one needs GitHub Team. There are no passwords or personal details in this code.

```
gh auth login
gh repo create YOUR-ORG/shyampur-natya-utsab --public
```

**3. Bootstrap.**

```
cd infra/bootstrap
cp terraform.tfvars.example terraform.tfvars    # fill it in
export GITHUB_TOKEN=$(gh auth token)            # PowerShell: $env:GITHUB_TOKEN = gh auth token
terraform init
terraform apply
```

This creates everything in this table, so there is nothing to type into GitHub by hand:

| GitHub environment | Branch allowed to deploy | Variable | Secrets |
|---|---|---|---|
| `test` | `test` | `AWS_REGION` | `AWS_ACCOUNT_ID`, `OTHER_ACCOUNT_ID`, `SUPER_ADMIN_EMAIL` |
| `live` | `master` | `AWS_REGION` | `AWS_ACCOUNT_ID`, `OTHER_ACCOUNT_ID`, `SUPER_ADMIN_EMAIL` |

In each AWS account it creates one role (`snu-deploy-test` or `snu-deploy-live`) and one bucket for Terraform state. If you already have only one AWS account to use, put the same number in both places. Keep the `terraform.tfstate` file it leaves on your computer, or move it to the bucket with `backend.tf.example`.

**4. Make the two branches, empty.** GitHub needs a branch before a pull request can point at it. These hold one empty commit and no code, so nothing is deployed.

```
git init -b test
git commit --allow-empty -m "Start"
git remote add origin https://github.com/YOUR-ORG/shyampur-natya-utsab.git
git push origin test test:master
gh repo edit --default-branch test
```

**5. Lock them.** Set `protect_branches = true` in `infra/bootstrap/terraform.tfvars` and run `terraform apply` there. From now on nothing reaches `test` or `master` without a pull request that passes the checks.

**6. The first version, like every later one, goes through a feature branch.**

```
git checkout -b feature/first-version
git add -A
git commit -m "First version"
git push -u origin feature/first-version
gh pr create --base test --fill
gh pr checks --watch
gh pr merge --merge
```

Merging builds the test site. The Actions run shows the CloudFront link, and the super admin gets an email with a first password. When you are happy with it, open a pull request from `test` to `master` for the live site.

## Everyday work

`feature branch` → pull request to `test` → try it on the test link → pull request from `test` to `master` → live.

There is one login for everyone. Nobody needs it to like, comment or ask for tickets; signing up lets visitors follow their own requests and comments; admins are visitors whom the super admin has invited, and see the admin area. Comments appear at once and admins can remove them; comments with a link, or all of them if the admin switch "Check comments first" is on, wait for approval. This season's tickets are simple: visitors ask, organisers phone them, choose a status and press Submit. Confirming emails the admins, and offers WhatsApp, SMS or email from the organiser's own phone with the message ready. The phone, WhatsApp, email, calling hours and Facebook and YouTube links are under Contact us in the admin area. Gallery photos and videos can be sorted into albums, for each year; those in no album are shown under “All other”. Recorded plays (uploaded, or on YouTube or Facebook) are under Our Collections. The theme song on the home page is under Theme song, one for each festival year; the 2027 one comes with the website. Under Overview, admins can add their mobiles: after a request, visitors are offered WhatsApp and SMS to those numbers. Automatic email to visitors waits for the festival's own sending address. There are no seat numbers and no cancelling on the website; if someone phones to cancel, an admin removes the request. The hall etiquette page is written under Page text. Videos that would not play on every phone (HEVC from iPhones and Macs, for example) are converted in the admin's browser first. Uploaded videos go straight from the browser to the media bucket with a one-time signed address, up to 200 MB. Admins open and close ticket requests for each drama in Overview, and each drama closes by itself 15 minutes after it starts. "Powered by" is set for each festival year; until a new year has its own, the last one stays. Visitors can pick one of six colour themes, each dark or light, which is kept on their device; night blue, dark, is the default. The super admin chooses there who is emailed about every request (Amazon SNS; each address must confirm). Sign-up and forgotten-password codes go out through Cognito's own email, which stops at 50 a day for the whole AWS account; Amazon SES is needed for more.

The test website opens for anyone who has its link; only the admin pages need a login. It carries a red TEST SITE bar and asks search engines not to list it. The live admin page can switch it off and on (this takes a few minutes).

## Switching on the domain

In GitHub, open Settings, Secrets and variables, Actions, Variables, and add two **repository** variables: `DOMAIN_NAME` (for example `example.in`) and `ENABLE_DOMAIN` = `true`. Both are needed. Then run Deploy on `master`.

The domain's DNS stays in Cloudflare. Nameservers and email records (MX, TXT) are never changed.

1. The first run asks Amazon for a security certificate and lists two CNAME records in the run summary. Add them in Cloudflare as **DNS only** (grey cloud). The old website keeps working.
2. After about 10 minutes, run Deploy on `master` again. The live site now accepts the domain, and the summary lists the last two records.
3. In Cloudflare, change the records of `@` and `www` to those. **From that moment the domain shows this website instead of the old one.** The test site keeps its CloudFront link.

Keep the two records from step 1, because Amazon uses them to renew the certificate. Before switching the domain off, point `@` and `www` somewhere else first.

Remove `ENABLE_DOMAIN` or set it to `false`, and the next deployment goes back to the CloudFront link.

## Good to know

- Email codes are used for a first login and for a forgotten password. A code at *every* login needs a sender address on your own domain (Amazon SES), so it can be added after the domain is on.
- Cognito's built-in email sender has a small daily limit. That is fine for a few admins, not for public sign-ups.
- Ticket requests are deleted about six months after the show, and offers of support after a year. The privacy policy says so: change both together.
- The privacy policy and terms are first drafts. Have someone qualified read them.
- Online booking, visitor accounts, likes and comments are not built yet.

## On your computer

```
node dev/server.mjs            # http://localhost:8080, admin@example.com with any 10-character password
npm test --prefix api          # server tests
python3 dev/browser.py         # clicks through the whole site (needs: pip install playwright)
```
