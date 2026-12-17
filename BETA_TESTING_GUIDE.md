# Beta verification

## Local interactive trial

Start the [isolated environment](PUBLIC_BETA_SETUP_GUIDE.md) and open the loopback address. Read the warning. Choose **Create demo patient**, privately save the generated email and password, register and open the dashboard. Sign out and use the generated login. Search for Juniper, select Dr Aster and a future date, choose an available slot and confirm. Verify a token, reschedule to another free time, cancel and check the released slot. Rebook to demonstrate WAITING.

Use an assigned hospital administrator to view that date. Use the assigned doctor to start and complete the simulated consultation. In the patient view try a fictional triage selection only. Check the warning. Follow [feedback review](FEEDBACK_SYSTEM_GUIDE.md), refresh to verify a status change and sign out. Do not give privileged accounts to general participants.

## Repeatable local QA

The workflow and load tests below target port 18112. The QA stack is separate from the invitation environment. The scan command inspects the running tester images from the local setup. The scripts create synthetic records in QA. Use a dedicated test window with no other QA activity. The API suite restarts QA containers to exercise gateway counters and expiry. The Maven suite creates a fresh empty regression database on the QA PostgreSQL instance. Retain its volume until disposal is authorized.

```powershell
Set-Location C:\mediqueue
node beta/manage.cjs init --qa
node beta/manage.cjs up --qa
node beta/regression.cjs --qa
Push-Location frontend
npm.cmd ci
node --test tests/*.test.mjs
npm.cmd run lint
npm.cmd run build
npm.cmd audit --json | Set-Content -Encoding utf8 ..\.verification-logs\beta-npm.json
Pop-Location
docker --context desktop-linux run --rm --network none -v "${PWD}/ai-service/tests:/app/tests:ro" madeasi-beta1-qa-ai-service python -B -m unittest discover -s tests -v
node beta/check.cjs --qa
$env:NODE_PATH=(Resolve-Path .verification-logs/qa/node_modules).Path
node beta/browser.cjs --qa
node beta/load.cjs --qa
node beta/scan.cjs
node beta/manage.cjs stop --qa
```

Skip `init --qa` when initialized, including this workspace. On a new workstation create the ignored tooling directory first with `npm.cmd install --prefix .verification-logs/qa --no-save playwright` and use locally installed Chrome. Use `npm.cmd ci` on a clean installation. Docker Scout must already be available for scans. Never sign into external services without authorization. Inspect [evidence](docs/day-11/) and [masked captures](docs/screenshots/day-11/). The browser script tests desktop Chrome at five viewport sizes. Avoid concurrent runs. The load script needs a day with 16 open slots and targets loopback only. The optional `node beta/verify-install.cjs` is a pre-invitation restart check for an empty main beta with the original local archive and QA images present. Never run it during an active session.

## External acceptance, pending separate authorization

After owner approval and [Access setup](PUBLIC_BETA_SETUP_GUIDE.md), record timestamp, browser, device, connection type, result and redacted evidence. Never capture Access identities, cookies, passwords or tokens.

| Check | Required evidence | Current status |
| --- | --- | --- |
| Uninvited private window and signed-out API | Access challenges or denies both before application content | Pending |
| Invited laptop and desktop browsers | Valid HTTPS, correct origin, no mixed content and successful synthetic workflow | Pending |
| Android mobile browser with Wi-Fi disabled | Registration, booking, feedback and sign-out over mobile data | Pending |
| Second Wi-Fi away from the host | Same workflow without joining the developer network | Pending |
| Coordinator and ordinary patient | Admin review succeeds, patient cannot list or change submissions | Pending |
| Revocation and shutdown | Revoke a test session, stop connector and confirm denial | Pending |

Keep the window closed to wider invitations until all checks pass. Record remote timings separately. Never run load tests against a public URL without explicit approval and confirmation of provider limits.
