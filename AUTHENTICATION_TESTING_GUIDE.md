# Local authentication verification

Use the optional pinned local Mailpit profile for inbox checks with synthetic fixtures. Standard tests use mock email. Do not start or restart the development stack during a supervised session. The separate QA project can run while the development session is active. The development and QA installations must remain separate. Read [setup and environment variables](EMAIL_SERVICE_SETUP_GUIDE.md) first. Use PowerShell on the local development laptop and Chrome headless. Do not run outage tests against a shared inbox.

## Prerequisites and regression

The current workspace is initialized. On a fresh machine first secure the working directory, then initialize one pair of account files per project with `node beta/manage.cjs init --accounts` and `node beta/manage.cjs init --accounts --qa`. Keep the generated files private. Never initialize over existing records. On a clean installation install frontend dependencies from the lock file with `npm.cmd ci` inside frontend. Install Playwright under the ignored QA tooling directory if missing. Do not alter a populated development environment just to repeat setup.

```powershell
Set-Location C:\mediqueue
node beta/manage.cjs up --accounts --mailpit
node beta/manage.cjs up --accounts --qa --mailpit
node beta/regression.cjs --accounts --qa
Push-Location frontend
node --test tests/*.test.mjs
npm.cmd run lint
npm.cmd run build
npm.cmd audit --json | Set-Content -Encoding utf8 ..\.verification-logs\accounts-npm.json
Pop-Location
docker --context desktop-linux run --rm --network none -v "${PWD}/ai-service/tests:/app/tests:ro" madeasi-v11-qa-ai-service python -B -m unittest discover -s tests -v
```

The Maven runner creates a new isolated regression database in QA for the standard non-accounts suite. The accounts migrations, active profile, SMTP, role policy and gateway are exercised by the running-stack checks below. These scripts write to `docs/day-13` and `docs/screenshots/day-13`. Do not use the historical `--day12` flag against the final build.

## Email provider checks

See [transport tests and disposable database instructions](RESEND_SETUP_GUIDE.md#automated-checks). To keep the original checkpoint evidence separate, add `--email-check` to the accounts browser, recovery, verification and health commands below. This selects `docs/email-integration` for results and `docs/screenshots/email-integration` for masked screenshots. The mail QA helper requires local Mailpit and rejects any backend with a Resend key in this mode. The browser checks all six messages including the separate welcome after confirmation.

## Integration and browser checks

Run in sequence in a reserved QA window. Confirm every command exits 0 before continuing. Wait for the services to settle between restart checks. Gateway counters are per peer. Repeated testing can require a cooldown. Registration, booking and account events remain in the QA volume. No development data is needed.

```powershell
$env:NODE_PATH=(Resolve-Path .verification-logs/qa/node_modules).Path
node beta/check.cjs --qa --accounts --mailpit --email-check
node beta/browser.cjs --qa --accounts --mailpit --email-check
node beta/verification.cjs --qa --accounts --mailpit --email-check
node beta/roles.cjs --qa --accounts --mailpit --email-check
node beta/recovery.cjs --qa --accounts --mailpit --email-check
node beta/account-health.cjs --qa --accounts --restart --mailpit
node beta/account-health.cjs --accounts --email-check
node beta/scan.cjs --accounts
node beta/manage.cjs stop --accounts --qa
node beta/manage.cjs status --accounts
```

Recovery and verification scripts intentionally stop and restore QA Mailpit. Existing test mail may disappear. The role checks change the password of one generated QA doctor, hospital administrator and system administrator through the normal flow and use fresh links to restore their roster credentials. If interrupted, use the QA inbox to recover the affected synthetic identity. Never reset a real user's credentials as part of testing.

The scanner requires a fresh npm audit file and a working Docker Scout installation. It checks local image IDs before scanning and captures runtime Maven and Python package inventories. Inspect findings even when the command succeeds. Do not publish images or log into external services.

## Browser reset regression

With the current V1.1 frontend running and the QA Playwright dependency installed, run `node verification/reset-routing.cjs` from the repository root using the `NODE_PATH` above. This check uses dummy fragments. The browser intercepts reset POST requests and blocks all other API calls. It tests direct navigation, refresh, same-tab replacement, stale form data, a trailing slash, an incomplete code, a server rejection and a successful reset. The separate `AccountEmailIT` suite uses Spring MVC, PostgreSQL and a mocked email service to test the real controller and security chain.

## Supervised acceptance on port 18113

Keep the [authorization scopes](RESEND_SETUP_GUIDE.md) separate. No automated suite calls the live provider. Use only the synthetic login paired to the approved mailbox. Never log the test password, email link, raw token, Gmail address or key. An HTTP 202 from the public recovery route means the app accepted a request. Require an independent provider result and ask the owner to confirm actual receipt. Stop on uncertain delivery. Do not repeat a form submission.

For a reset, open the latest link on the host within 15 minutes and set a new, unique demo password of at least 15 characters. Check whether the old password is rejected if it is available. Verify the new login works and the previous JWT loses access. For registration, request one replacement link, open the latest in the matching signed-in browser tab, and click **Verify email**. Confirm the database timestamp and a fresh patient login. Test deliberate expiry, concurrent use and replay on isolated QA only. Record which live steps the owner actually performed.

## Manual acceptance

Follow [verification](EMAIL_VERIFICATION_GUIDE.md) and [password recovery](PASSWORD_RESET_GUIDE.md). Before verifying, observe that the patient dashboard redirects to the pending page. Check recent email in Mailpit including the plain-text version. Sign in again after verification, search Juniper, select a doctor and date, book, move and cancel a slot, then submit feedback. Sign out, request a password reset, open the latest local link privately and set a fresh passphrase. Confirm old credentials fail, previous sessions lose access on their next authenticated request, new credentials work, appointment history remains and a System Admin can still review the feedback. Sign out.

Use synthetic inputs only. Keep credentials, links and email bodies out of transcripts. Do not expose Mailpit, forward ports, activate a tunnel or run against a public host.
