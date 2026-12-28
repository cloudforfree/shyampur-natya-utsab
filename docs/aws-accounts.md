# AWS accounts and permissions

```
Management account    billing and sign-in only, no website here
├── snu-test          test website
└── snu-live          live website, later the domain
```

A mistake in test cannot reach live, and each account shows its own costs.

## 1. Management account

Use the AWS account you already have, or create one. Then:

- Sign in as the root user once, turn on MFA (Security credentials), and make sure it has no access keys.
- After this setup, stop using the root user for daily work.
- Creating an organisation moves a Free plan account to the Paid plan, and it can cost you free credits. Check your credits under Billing first.

## 2. Organisation and accounts

1. Open **AWS Organizations**, choose **Create an organization**.
2. **Add an AWS account**, **Create an AWS account**, twice: `snu-test` and `snu-live`.
3. Each needs an email no other AWS account uses. With Gmail you can use `you+snu-test@gmail.com` and `you+snu-live@gmail.com`; both arrive in your normal inbox.
4. Leave the IAM role name as `OrganizationAccountAccessRole`.
5. Note both 12-digit account numbers.

## 3. One sign-in for all accounts

1. In the management account, switch the region to **Asia Pacific (Mumbai)** and open **IAM Identity Center**. Choose **Enable** (with AWS Organizations). The region is awkward to change later.
2. **Users**, **Add user**: yourself. Accept the invitation email, set a password and turn on MFA.
3. **Groups**, **Create group** `snu-admins`, and add yourself.
4. **Permission sets**, **Create permission set**, **Predefined**, **AdministratorAccess**.
5. **AWS accounts**: tick the management account, `snu-test` and `snu-live`, choose **Assign users or groups**, pick `snu-admins` and `AdministratorAccess`, submit.
6. On the Identity Center dashboard, copy the **AWS access portal URL**.

## 4. Who gets which permission

| Who | Permission | Made by |
|---|---|---|
| You | `AdministratorAccess` in all three accounts, through Identity Center | You, above |
| GitHub, test environment | Role `snu-deploy-test`, in the test account only | The bootstrap |
| GitHub, live environment | Role `snu-deploy-live`, in the live account only | The bootstrap |
| Another developer, if any | `ReadOnlyAccess` in live, `PowerUserAccess` in test | You, when needed |
| Website admins | Nothing on AWS. They log in on the website | The website |

Do not create IAM users or access keys. Nothing here needs them.

## 5. Your computer

Put this in `~/.aws/config`:

```
[sso-session snu]
sso_start_url           = https://YOUR-PORTAL.awsapps.com/start
sso_region              = ap-south-1
sso_registration_scopes = sso:account:access

[profile snu-test]
sso_session    = snu
sso_account_id = TEST-ACCOUNT-NUMBER
sso_role_name  = AdministratorAccess
region         = ap-south-1

[profile snu-live]
sso_session    = snu
sso_account_id = LIVE-ACCOUNT-NUMBER
sso_role_name  = AdministratorAccess
region         = ap-south-1
```

Then sign in and check. Each command should show the right account number:

```
aws sso login --sso-session snu
aws sts get-caller-identity --profile snu-test
aws sts get-caller-identity --profile snu-live
```

## 6. Check CloudFront straight away

AWS blocks some new accounts from CloudFront until Support has verified them, and that can take days. Try it in both accounts:

```
aws cloudfront create-distribution --origin-domain-name example.com --profile snu-test --query Distribution.Id
aws cloudfront create-distribution --origin-domain-name example.com --profile snu-live --query Distribution.Id
```

- **You get an ID:** good. In the CloudFront console, disable that distribution, wait until it has finished, and delete it.
- **"Your account must be verified":** open a case in that account's Support Center (Account and billing), paste the message and say you need CloudFront for a public website.

## 7. Limits and a cost alarm

- In `snu-live`, open **Service Quotas**, **AWS Lambda**, **Concurrent executions**. If it says 10, ask for 1,000: a new account's low limit could slow the site on a busy day.
- In the management account, open **Billing**, **Budgets**, and create a monthly cost budget with an email alert at an amount you choose.
