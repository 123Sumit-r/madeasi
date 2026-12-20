# Day 12 · Password recovery · 18 December 2026

**COMPLETE · READY WITH LIMITATIONS for local academic use.** Recovery passed before Day 13 began. Public activation remains ON HOLD. This is the Day 12 checkpoint. The next day's verification policy applies to the final V1.1 build.

## Day 13 final phase · Delivery still pending

Local Mailpit recovery, token replay checks, rejection of the old password and invalidation of the old session passed again. Actual Gmail delivery of the reset link and password change notice awaits the approved test window. See the [delivery results](EMAIL_DELIVERY_TEST_REPORT.md) and [live milestone](RESEND_REAL_EMAIL_VERIFICATION_REPORT.md). The totals below refer to earlier checkpoints.

## Resend follow-up · 18 December 2026

Day 12 recovery now sends **Reset your password** and **Password changed** through the [email service](backend/src/main/java/com/mediqueue/email/EmailService.java). The first message contains a single-use 15-minute fragment link. The second contains a sign-in link without a token. Failed delivery revokes the reset challenge. A failed notice leaves a completed password change intact. Existing sessions must authenticate again.

The [Resend adapter](backend/src/main/java/com/mediqueue/email/ResendEmailService.java) uses a fixed HTTPS endpoint, timeouts, at most three attempts, a shared cooldown and a stable idempotency key per message. The [setup guide](RESEND_SETUP_GUIDE.md) covers mock, Mailpit and approval-gated Resend modes. The local stack stays on Mailpit.

**149 automated tests passed** across the combined follow-up. The [backend results](docs/email-integration/backend.json) contain 131 standard cases and two additional disposable PostgreSQL workflow cases. Frontend tests passed 11/11 and AI tests 5/5. Lint and the accounts production build passed. The [Chrome recovery check](docs/email-integration/combined.json) verified multipart mail, password change, old password and session rejection and replay denial. These figures include the original 118-test baseline. They are shared with Day 13 and count each test once.

No real email was sent. A verified sender, backend-only sending key, approved synthetic account and recipient pairing, and explicit approval for a real test remain outstanding. The [development health check](docs/email-integration/health.json) confirmed loopback-only bindings and the original archive checksum.

The separate [QA recovery run](docs/email-integration/recovery.json) recorded 25 HTTP outcomes. During the Mailpit outage the response remained generic and the failed challenge was revoked. A fresh request succeeded after recovery. Parallel reset attempts produced one 204 and one 400. The last 1,500 log lines per sampled service contained none of the tracked test secrets.

## Original Day 12 checkpoint

| Task | Completion evidence |
| --- | --- |
| 1 | Reviewed the working tree, Day 11 evidence, registration, Spring Security, JWT, repositories, schema, Compose and tests. Chose an isolated profile and new volumes. |
| 2 | Built reusable JavaMailSender HTML and text delivery. Mailpit 1.35.1 captured messages locally. |
| 3 | Guarded migration 05 created reset records, a unique live-token index and event storage. Repeat application passed. |
| 4 | POST `/api/v1/auth/forgot-password` accepted known and unknown email with identical responses. |
| 5 | POST `/api/v1/auth/reset-password` completed a single transaction, revoked earlier access and returned 204 without logging in. |
| 6 | Registration and password changes enforce a 15-character minimum, explicit bcrypt byte ceiling and local blocklist. |
| 7 | Login link, `/forgot-password`, input, loading and inbox confirmation checked. |
| 8 | `/reset-password`, mismatch, success and invalid states checked with Chrome. |
| 9 | Both multipart reset and change messages reached Mailpit. |
| 10 | [Recovery evidence](docs/day-12/recovery.json) covers 25 recorded API outcomes and additional assertions including parallel use, expiry, replay, throttling, outage recovery and token leakage checks. |
| 11 | All 125 tests passed. [72 API checks](docs/day-12/checks.json), [40 existing layouts](docs/day-12/browser.json) and 25 recovery layouts passed. |
| 12 | [Reset guide](PASSWORD_RESET_GUIDE.md), [mail setup](EMAIL_SERVICE_SETUP_GUIDE.md) and [security review](PASSWORD_SECURITY_REPORT.md) completed. |

The [backend](docs/day-12/maven.txt) passed 112/112, [frontend](docs/day-12/frontend.txt) 8/8 and [AI](docs/day-12/ai.txt) 5/5. All 118 previous tests were retained. [Lint](docs/day-12/lint.txt) and [production build](docs/day-12/build.txt) exited successfully. [26 masked screenshots](docs/screenshots/day-12/) cover five recovery states and eight existing screens. These are browser viewport checks.

[All five QA services](docs/day-12/qa-health.json) were healthy. SHA-256 of the original V1.0.0 archive matched `449631567f339f194c0d17fbd0b8cfb7fd00d659ad4f875643358b3ac126486d`. The original development database was not a migration target.

## Reproduce locally

In `C:\mediqueue` use `node beta/manage.cjs up --accounts --qa` after one-time setup. Open http://127.0.0.1:18114/login and choose Forgot Password. Read the matching synthetic message at http://127.0.0.1:18116 and follow the [reset guide](PASSWORD_RESET_GUIDE.md). Stop with `node beta/manage.cjs stop --accounts --qa`. The Day 12 automated test used `beta/recovery.cjs` before verification was introduced. For the final combined workflow see [authentication testing](AUTHENTICATION_TESTING_GUIDE.md).

Implementation files include `backend/pom.xml`, the account package and RecoveryTest, user entity, registration and user DTOs, auth and user services, JWT filter/service, security configuration, SyntheticInput, `application-accounts.properties`, migration 05, frontend account pages, App, Login, Register, policy tests, Dockerfile, index and beta Nginx config, Compose overlay and beta manager/QA scripts. The four Day 12 documents and [raw evidence](docs/day-12/) capture the checkpoint.

Email ownership verification was reserved for Day 13. Shared loopback inbox access, restart-sensitive quotas, a limited local blocklist and non-durable notification delivery limit this build to controlled testing.
