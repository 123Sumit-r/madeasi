# MADEASI transactional email

For the original Windows app run `.\start-madeasi.cmd` from the project root. [Local startup](LOCAL_AUTHENTICATION.md) uses Resend for the approved Gmail account at `http://localhost:5173`. The settings below cover the separate Docker Beta.

## Choose the provider

| Backend setting | Behavior |
| --- | --- |
| `EMAIL_PROVIDER=mock` | Default. Acknowledges and discards messages. No inbox or network access. Use a capturing test double to inspect messages in tests. |
| `EMAIL_PROVIDER=smtp` | Optional local Mailpit on port 1025. Use the manager's `--mailpit` switch to enable both the container and SMTP. |
| `EMAIL_PROVIDER=resend` | The [REST transport](backend/src/main/java/com/mediqueue/email/ResendEmailService.java) requires an approved account, one recipient, explicit approval, sender and key. No fallback to another provider. |

Set variables only in the backend process or a protected secret manager. The [backend example](backend/.env.example) contains placeholders. Spring reads the process environment. A file named `.env` is not automatically imported by a standalone JVM.

```ini
EMAIL_PROVIDER=mock
RESEND_API_KEY=
EMAIL_FROM=
EMAIL_REPLY_TO=
APP_BASE_URL=http://127.0.0.1:18111
EMAIL_DELIVERY_APPROVED=false
EMAIL_APPROVED_ACCOUNT=
EMAIL_APPROVED_RECIPIENT=
```

Beta uses `http://127.0.0.1:18113` and QA uses `http://127.0.0.1:18114`. The original application rejects these origins.

## Run Docker Beta with Mailpit

Follow [initialization and privacy instructions](EMAIL_SERVICE_SETUP_GUIDE.md) first. On the initialized development project run the following from the project root.

```powershell
node beta/manage.cjs up --accounts --mailpit
node beta/manage.cjs status --accounts --mailpit
```

Open [MADEASI](http://127.0.0.1:18113) and [Mailpit](http://127.0.0.1:18115) privately. Register a generated patient, open **Verify your email** and confirm with the matching login. A resend replaces the first link. Check **Email verified** and **Welcome to MADEASI** after successful confirmation. Sign out and follow [password recovery](PASSWORD_RESET_GUIDE.md). Stop with `node beta/manage.cjs stop --accounts`. Anyone who can read the mailbox can use its links. Never share or forward the inbox.

## Day 13 · Dashboard key for the private application

The actual V1.1 backend runs in mock mode until a new delivery session is approved. The previous session has ended. The old encrypted API key and any ambient shell key are excluded from the application launcher. The previous Gmail destination and synthetic account are retained separately in `.beta-private/resend-routing.xml`. Only the destination is encrypted in that file. No key belongs in it.

1. Open `C:\mediqueue\.beta-private\resend-dashboard.env` locally in Notepad. The file is restricted to the Windows owner and SYSTEM and excluded from Git. It is **plaintext**. Avoid synced editors, backups and shared screens.
2. Paste your own dashboard sending key immediately after the equals sign on the only line. Use no quotes, spaces, additional assignments or extra lines. Save, close the file and clear the clipboard. Never send the key in chat. Keep example files empty.
3. Check local formatting and permissions without sending anything.

```powershell
powershell.exe -NoProfile -File C:\mediqueue\verification\resend-local.ps1 -Action Check
```

The check cannot authenticate the key or confirm delivery. A missing, empty, duplicated or malformed file fails validation. Saving the file does not change the running provider. No standalone probe is needed.

### Operator procedure after fresh approval

Confirm the exact message purposes, count and single paired recipient before enabling real delivery. Do not reuse approvals or clear markers. The [launcher](verification/resend-local.ps1) accepts one approval switch with `-Action Application`. Each scope consumes its allowance before submitting a request, even on timeout.

| Approval switch | Permitted delivery |
| --- | --- |
| `-ApproveOneReset` | One recovery link for the original synthetic account |
| `-ApproveChangeNotice` | One password-change notice triggered by a successful reset |
| `-ApproveRecoveryPair` | One separately approved fresh reset link and one notice only if the reset completes |
| `-ApproveRegistrationFour` | One initial verification, one replacement, one confirmation and one welcome for a fresh synthetic account |
| `-ApproveSixMessages` | All six types, only if explicitly authorized together |

Keep the change-notice or recovery-only scope active through a successful password change. A new reset after expiry requires fresh authorization and a new supervised session. Never retry an uncertain submission. Changing scope replaces the backend and ends the current allowance. The registration scope uses a fresh synthetic alias saved to its private session marker, retaining the same approved Gmail destination. The [browser workflow](verification/resend-workflow.cjs) uses `--approved-registration-four` only after registration authorization. It submits the form and requests a replacement once the first send is accepted. The owner must open the latest verification URL in the same Chrome tab. The workflow checks a fresh login after confirmation. No password is written to a file.

The [application helper](verification/resend-application.ps1) starts the [Compose overlay](docker-compose.resend.yml) on the existing V1.1 project, port 18113. It discards inherited mail variables, reads only the validated dashboard file key and sends the values to the backend through stdin. The container removes the temporary memory file before exporting the process variables to Spring Boot. Only the backend receives the key. Docker's saved service environment and the React client contain no provider credential.

The sender is `MADEASI <onboarding@resend.dev>` with no reply-to. The approved synthetic login maps to one Gmail inbox. The supervised provider allows at most one attempt per supported template. Do not repeat uncertain sends. The sender and recipient restrictions continue to apply after changing keys.

At shutdown the backend loses its runtime credential. Use `node beta/manage.cjs up --accounts` to restore mock mail. Use `--mailpit` only for optional local SMTP debugging. Privileged operators and software running under the Windows account can access private files. Never copy the dashboard file into the repository's build contexts.

## General-recipient delivery remains a separate milestone

The following requirements apply to wider delivery. Do not configure a domain or activate public access for Day 13. The current allowlist still accepts only one synthetic account.

1. Obtain explicit approval for the exact test account, recipient, messages and time window. Registration, verification, welcome and recovery can each trigger mail. A test of one message does not authorize any others. Use fictional data only. Do not buy a domain, change DNS, subscribe, publish, create a tunnel or send a test without the corresponding approval.
2. Use an existing [verified sending domain](https://resend.com/docs/dashboard/domains/introduction) authorized for the project. Use a [sending-only key](https://resend.com/docs/dashboard/api-keys/introduction) restricted to that domain. Set `EMAIL_FROM` to one plain sender address and optionally `EMAIL_REPLY_TO` to one monitored mailbox. Resend enforces sender authorization. Disable click and open tracking for the sending domain and review provider log retention and inbox access before sharing any challenge with a provider.
3. Set `EMAIL_APPROVED_ACCOUNT` to exactly one generated patient address of the form `tester-<16 lowercase hex digits>@beta.example.test`. Set `EMAIL_APPROVED_RECIPIENT` to the approved tester's actual mailbox. This one-to-one pairing is necessary because synthetic addresses do not receive internet mail. In this mode a confirmation demonstrates access to the paired inbox. Other accounts, staff, wildcard destinations and comma-separated lists cannot be used. Never change an account pairing while outstanding challenges or previous inbox access remain a risk.
4. Put `RESEND_API_KEY` only in the restricted backend runtime environment. Never use a `VITE_` variable, build argument, checked-in file, command-line value, browser, chat message or screenshot. Avoid verbose HTTP, SMTP and SQL tracing and unredacted Docker inspection. People with host or Docker privileges can inspect environment values. Rotate any exposed key.
5. **Only after approval**, enable `EMAIL_DELIVERY_APPROVED=true` and select `EMAIL_PROVIDER=resend` on a dedicated private accounts instance. A standalone backend needs outbound HTTPS to `api.resend.com`. The [local Compose override](docker-compose.resend.yml) is restricted to the supervised Gmail test. General delivery needs a separately reviewed configuration. The local outbound bridge does not restrict outbound hosts. Enforce an egress allowlist separately before a real pilot. The normal manager never loads it. Never use this override for QA, automated tests, the original database or the preserved release.
6. Before a supervised send, verify the actual sender, recipient pairing and loopback origin with the owner. Use the reviewed runtime with private secrets and validate configuration without printing the environment. A Resend response with an ID means provider acceptance. Confirm receipt separately with the approved recipient. No webhook or bounce processing is enabled.
7. At the end of the approved window, remove the live variables and revoke the temporary key. Recreate the backend with only the original beta and accounts files using `node beta/manage.cjs up --accounts`. Confirm mock mode before further testing. Never forward messages sent during a failed attempt.

## Delivery and privacy

The [service interface](backend/src/main/java/com/mediqueue/email/EmailService.java) receives an immutable message with a random ID. The [shared layout](backend/src/main/java/com/mediqueue/email/EmailTemplates.java) produces plain text and escaped HTML. The [account templates](backend/src/main/java/com/mediqueue/account/AccountMail.java) use fixed content and links. Future appointment confirmations, changes, cancellations, reminders, queue notices and security alerts can use the same transport with a generic prompt to sign in. Do not put patient details, symptoms, records, passwords or appointment details in subjects, notices or logs.

- The backend calls [POST /emails](https://resend.com/docs/api-reference/emails/send-email) with the JDK 25 HTTP client and existing Jackson JSON support. Redirects are disabled. Connection timeout is three seconds and each attempt is bounded to five seconds. Outside the supervised session and probe, a logical send makes at most three attempts on transport failures, 408, 500, 502, 503, 504 or a short provider rate limit. The same payload and [idempotency key](https://resend.com/docs/dashboard/emails/idempotency-keys) are used for each retry. Independent requests receive distinct IDs.
- Normal backoff is 250 then 500 ms. A [rate limit](https://resend.com/docs/api-reference/rate-limit) pauses other sends in the process. A numeric Retry-After of up to two seconds can be retried inline. Longer waits fail the current send and keep the cooldown. Unknown 429s and quota errors pause sends for at least 60 seconds. Check provider quotas before retrying. A malformed response, rejected sender or bad key fails closed. No provider error body is logged or returned to the client.
- Reset and verification requests remain asynchronous. Per peer the server permits 40 registrations, 40 forgot requests, 40 reset submissions and 40 resends per operation per 15 minutes. Per address there are four reset requests and four resends per 15 minutes with a one-minute resend cooldown. Confirmation allows 12 attempts per account per 15 minutes. Nginx applies an additional signup limit. Behind Nginx the backend peer budget is shared.
- Reset links last 15 minutes and verification links 24 hours. Issuance revokes earlier links and failure revokes the undeliverable challenge. Request a fresh link after recovery. Failed notices leave committed changes in place. Audit events contain only event type, time and an optional internal ID. A bounded two-worker queue, cooldowns and rate counters are in memory. Restarts can lose work. SMTP is attempted once. No durable outbox or cross-instance deduplication is provided.

## Automated checks

```powershell
mvn.cmd -f backend/pom.xml "-Dtest=ResendEmailServiceTest,AccountMailTest,RecoveryTest,VerificationTest" test
```

[Resend tests](backend/src/test/java/com/mediqueue/email/ResendEmailServiceTest.java) use a mocked HTTP client and synthetic data. [Template tests](backend/src/test/java/com/mediqueue/account/AccountMailTest.java) assemble a local MIME message without a network connection. Run `mvn.cmd -f backend/pom.xml "-Dtest=AccountEmailIT" test` separately only on a disposable accounts database initialized with the beta schema, runtime role and migrations 04–06. This [integration suite](backend/src/test/java/com/mediqueue/account/AccountEmailIT.java) creates synthetic records and replaces delivery with a test double. Use the normal isolated regression database for all other Maven tests.

For the private end-to-end Mailpit check use the [QA prerequisites](AUTHENTICATION_TESTING_GUIDE.md), then run `node beta/browser.cjs --accounts --qa --email-check`. No real test email is needed. See [Day 12](DAY_12_COMPLETION_REPORT.md) and [Day 13](DAY_13_COMPLETION_REPORT.md) for results and remaining limits.
