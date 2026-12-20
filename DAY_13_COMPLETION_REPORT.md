# Day 13 · Secure email verification · 18 December 2026

**IN PROGRESS · Gmail authentication checks remain open. Public activation is on hold.**

The V1.1 development build requires a new synthetic patient to prove access to the matching email before receiving patient capabilities. Password recovery remains separate and revokes earlier sessions. The [Day 12 checkpoint](DAY_12_COMPLETION_REPORT.md) passed before Day 13 implementation. The earlier beta is a separate project on port 18111.

## Final phase · Dashboard-key verification

The [local V1.1 backend](http://127.0.0.1:18113) uses supervised Resend with one approved Gmail inbox. The dashboard key authenticated when the real forgot-password form returned HTTP 202 and Resend accepted the email with HTTP 200. The owner confirmed Gmail Primary receipt. The reset link expired unused. The new patient was registered, and Resend accepted both verification messages. The owner confirmed receipt of both in Gmail. Confirmation, a fresh login and recovery remain open. See the [live verification record](RESEND_REAL_EMAIL_VERIFICATION_REPORT.md) for current password-change, registration and confirmation results. Previous sessions and earlier counts below are historical.

[165 automated tests](docs/email-integration/dashboard-regression.json) passed with no failures or skips. The 158 baseline cases were retained. The additional cases cover reset-only and recovery-pair delivery, an ambiguous timeout, isolated confirmation and registration scopes, both challenge lifetimes and public forgot-password responses including throttling. Frontend lint and production build passed. The separate private QA browser tests used Mailpit for capture. They exercised booking, rescheduling, cancellation, feedback, authorization, role-specific login, replay and password recovery without external messages.

The [security checks](EMAIL_SECURITY_VERIFICATION_REPORT.md) cover the file boundary and sampled logs. The [testing guide](AUTHENTICATION_TESTING_GUIDE.md) separates live acceptance from synthetic QA. No changes to the original database or preserved release were required. Day 14 and Day 15 remain on hold.

## Resend follow-up · 18 December 2026

The [account mail templates](backend/src/main/java/com/mediqueue/account/AccountMail.java) now separate registration from the welcome notice. Registration sends **Verify your email**. **New verification link** replaces a previous challenge. The first successful confirmation sends **Email verified** and a separate **Welcome to MADEASI** for patients on their original email version. Staff and changed addresses receive the confirmation only. This replaces the combined welcome and verification message used at the original checkpoint.

The [shared service](backend/src/main/java/com/mediqueue/email/) selects mock by default, Mailpit in local Compose, and Resend only for an explicitly approved synthetic account and recipient. Registration now has a backend peer limit alongside gateway limits. Confirmation and resend quotas still apply. The [Resend guide](RESEND_SETUP_GUIDE.md) documents delivery boundaries and retry behavior.

**149 automated tests passed**, including the 118-test baseline. The [backend summary](docs/email-integration/backend.json) records 131 standard tests and two separate accounts workflow tests. This includes nine mocked Resend tests and three template, MIME and registration-limit tests. All 11 frontend and five AI tests, lint and the production accounts build passed. A synthetic backend variable marker, the key name and the Resend endpoint were absent from the built client assets. The inactive Compose override passed quiet configuration validation with placeholders.

The [four-role Chrome run](docs/email-integration/browser.json) and [account checks](docs/email-integration/combined.json) covered all six multipart messages with local Mailpit. Both [development](docs/email-integration/health.json) and [QA](docs/email-integration/qa-health.json) passed five-service health and loopback binding checks. The preserved release hash matched. The real provider was mocked. No sender domain, credential, recipient or send authorization was supplied. Real delivery remains disabled.

The [QA verification run](docs/email-integration/verification.json) recorded 46 HTTP outcomes. Registration survived a Mailpit outage. A replacement link succeeded after recovery. Replays failed, concurrent confirmation returned one 204 and one 400, and the resend endpoint returned 429 at the limit. The [38 masked captures](docs/screenshots/email-integration/) document the local layouts. QA was stopped after the checks. Development remained online with Mailpit. The original Day 13 dependency scans below were not rerun and the Mailpit finding remains open.

## Optional Mailpit session after the supervised window

```powershell
Set-Location C:\mediqueue
node beta/manage.cjs up --accounts --mailpit
node beta/manage.cjs status --accounts --mailpit
```

The current workspace is initialized. New machines require one-time `node beta/manage.cjs init --accounts` after securing the directory. See [local setup](EMAIL_SERVICE_SETUP_GUIDE.md) for variables and prerequisites.

Open [V1.1](http://127.0.0.1:18113) on this laptop. Create a demo patient and privately save both generated login fields. Open [Mailpit](http://127.0.0.1:18115) and select the newest matching **Verify your email** message. Follow its link, sign in with the same generated account if prompted and choose **Verify email**. After confirmation open the dashboard. To exercise recovery, sign out, choose **Forgot Password?**, submit the demo email, then open the newest reset message and set a new passphrase. No external account or real inbox is involved.

Stop with `node beta/manage.cjs stop --accounts`. The QA project uses the same commands with `--qa`, UI port 18114 and inbox port 18116. The QA volume is retained. Never expose these inboxes. Anyone with inbox access can read links for other demonstration accounts.

## Original Day 13 task results

| Task | Result |
| --- | --- |
| 13 · Lifecycle review | Patient self-registration only. Doctor, hospital and system administrators remain controlled staff identities. Original administrative verification and activation were reviewed separately. |
| 14 · Compatibility | A nullable confirmation timestamp represents ownership. The first QA migration retained 30 users and nine patients and recorded zero unearned confirmations. Pending patients have restricted sessions. Existing active staff retain authorized access. |
| 15 · Tokens | Separate hashed random tokens expire after 24 hours, bind to the user and email version, support revocation and atomic consumption, and are cleaned up hourly. |
| 16 · Registration | Synthetic patient and profile created together. Mail issued after commit. Pending screen and verified dashboard tested. |
| 17 · APIs | Confirmation, generic resend, own status and restricted admin overview verified. |
| 18 · Server access | Pending sessions denied reads, booking, cancellation, rescheduling, triage and feedback. Updating the administrative flag did not unlock them. |
| 19 · UI | Pending, cooldown, signed-out confirmation, explicit confirmation, verified and invalid-link screens exercised at five sizes. |
| 20 · Templates | Welcome, replacement link and confirmation captured in local Mailpit, alongside both recovery templates. |
| 21 · Dashboards | Patient and profile indicators show email ownership. System Admin sees a separate ownership state. No unrestricted email-approval operation. |
| 22 · Mail testing | Both body formats, local origins, expiration, retry after outage and password change notices checked. |
| 23 · Security | Cross-account and wrong-purpose challenges denied. Concurrent verification yielded one 204 and one 400. Resend throttled. A changed email invalidated the old link. |
| 24 · Regression | 131 automated tests passed. Full four-role browser flow, migration, health, restart and fresh scans recorded below. One Mailpit scanner finding retained for review. |
| 25 · Documentation | Authentication guides, security reports, both daily reports, [checklist](AUTH_WORK_CHECKLIST.md), project documents and environment examples updated. |

## Architecture and API

Nginx serves a production React build and allows only selected API routes. Spring Boot uses the existing JWT filter and role authorization, plus a current database check for patient email ownership. PostgreSQL stores separate challenges and minimal security events. FastAPI remains private with its existing synthetic input restrictions. JavaMailSender connects to the local Mailpit container on private SMTP port 1025. Network bindings are recorded in [development health](docs/day-13/health.json) and [QA health](docs/day-13/qa-health.json).

The accounts manager applies guarded SQL 05 and 06 on separate V1.1 volumes. Migration 05 adds password reset and event tables. Migration 06 adds `users.email_verified_at` and `users.email_version` and creates the verification table, indexes and email-change trigger. No original development tables were altered. Existing administrative review is not evidence of email access.

| HTTP operation under `/api/v1/auth` | Behavior |
| --- | --- |
| POST `forgot-password` | Generic 202, worker-queued reset with 15-minute lifetime |
| POST `reset-password` | Single-use password replacement and JWT invalidation, 204 without login |
| GET `verification-status` | Signed-in user's own state only |
| POST `resend-verification` | Generic 202, address cooldown and peer quota |
| POST `verify-email` | Explicit signed-in action bound to account and version, 204 |
| GET `verification-overview` | System Admin boolean status list only |

The client adds `/forgot-password`, `/reset-password`, `/verification-pending`, `/verify-email` and `/email-verified`. Reset and verification links use URL fragments cleared on initial load. The browser does not submit an email challenge through GET. See [verification guide](EMAIL_VERIFICATION_GUIDE.md), [password guide](PASSWORD_RESET_GUIDE.md) and [authentication security assessment](AUTHENTICATION_SECURITY_REPORT.md).

## Original Day 13 verification

| Suite | Day 11 | Day 12 | Day 13 |
| --- | ---: | ---: | ---: |
| [Backend](docs/day-13/maven.txt) | 107 | 112 | 116 |
| [Frontend](docs/day-13/frontend.txt) | 6 | 8 | 10 |
| [AI service](docs/day-13/ai.txt) | 5 | 5 | 5 |
| Total passing | **118** | **125** | **131** |

All previous automated cases were retained. [Lint](docs/day-13/lint.txt) and the [production frontend build](docs/day-13/build.txt) exited 0. The default Maven regression uses a fresh isolated QA database. Separate HTTP and Chrome runs cover the live accounts profile. They are not added to the 131-test total.

- The [gateway run](docs/day-13/checks.json) passed 74 recorded HTTP checks, including the original coverage, repeated seed, permissions, retention and all 240 slots. The new workflow verifies both QA patients by email and reads the profiles created at registration. Earlier tests created those profiles in a separate POST.
- [Verification checks](docs/day-13/verification.json), [recovery checks](docs/day-13/recovery.json) and [staff checks](docs/day-13/staff.json) recorded 46, 25 and 48 HTTP outcomes respectively plus separate assertions. Staff checks used fresh reset links to restore the original QA roster after testing.
- The [combined browser journey](docs/day-13/browser.json) and [account checks](docs/day-13/combined.json) passed registration, receipt, denied pre-verification booking, resend, explicit confirmation, login, Juniper discovery, doctor selection, booking, rescheduling, cancellation, rebooking, triage, feedback, sign-out, password reset, old credential and prior JWT rejection, new login and preserved appointment history. Hospital and doctor accounts managed the queue. The administrator found the same feedback and persisted RESOLVED after refresh. All signed out.
- There were **95 distinct viewport checks** across 19 states at 375, 390, 768, 1366 and 1920 pixels. These comprise 40 existing, 45 combined account and 10 additional verification checks. Repeated recovery layouts are counted once. [38 masked captures](docs/screenshots/day-13/) document the layouts. Desktop Chrome emulated viewport sizes. No physical phone, public network or external email was tested.
- An initial immediate sign-out raced with a doctor-list request. The accounts client now rejects sessionless protected requests locally and ignores stale 401 responses from earlier sessions. The final rerun recorded zero browser errors.
- Both stacks passed five-service health and safe restart checks. The development stack remained empty of patients, feedback and appointments. The [development smoke test](docs/day-13/local-smoke.json) exercised the welcome page, forgot form and empty inbox. A timeout interrupted an initial QA restart and PostgreSQL scan. Both were rerun to completion. [Runtime comparison](docs/day-13/parity.json) confirms the tested application files, PostgreSQL executable and Mailpit image matched the running development stack.
- [Fresh scans](docs/day-13/scan.json) returned zero findings for npm, backend, frontend, PostgreSQL and AI. The Mailpit image has **one raw HIGH** [CVE-2023-42821 finding](docs/day-13/mailpit-finding.txt). Its bundled Go module is newer than the affected range published in [GO-2023-2074](https://pkg.go.dev/vuln/GO-2023-2074). It appears to be a scanner range mismatch. The original report is retained. No finding was suppressed.

## Changes, preservation and remaining limits

- Backend — `backend/pom.xml`, [account package](backend/src/main/java/com/mediqueue/account/), [account tests](backend/src/test/java/com/mediqueue/account/), account profile, JWT filter and service, SecurityConfig, User, AuthServiceImpl, UserServiceImpl, registration and provisioning DTOs and SyntheticInput.
- Infrastructure — [Compose overlay](docker-compose.accounts.yml), [recovery SQL](database/migrations/05_account_recovery.sql), [email SQL](database/migrations/06_email_verification.sql), both environment examples, frontend Dockerfile and Nginx gateway. [Operations and test scripts](beta/) cover management, QA, regression, browser, roles, recovery, verification, health and scanning.
- Frontend — [account pages and validation](frontend/src/account/), index, App, Welcome, ProtectedRoute, Login, Register, Profile, patient and system administration dashboards, API client, auth and dashboard services, and two added test files.
- Documentation — daily reports, security assessments, [testing instructions](AUTHENTICATION_TESTING_GUIDE.md), mail, password and verification guides, README, PROJECT_STATUS, REMAINING_TASKS, CHANGELOG and [evidence](docs/day-13/).

The original release SHA-256 remains `449631567f339f194c0d17fbd0b8cfb7fd00d659ad4f875643358b3ac126486d`. Ten original volumes remain alongside two new V1.1 volumes. No external deployment, tunnel, actual email delivery or credential disclosure is part of these checks.

Shared local inbox access, in-memory workers and counters, limited common-password screening, no live provider testing and the unresolved raw scanner discrepancy limit readiness. The default V1.0 and Day 11 configurations do not enable the accounts profile. Use the dedicated commands above. Local development is **READY WITH LIMITATIONS**. External beta is **BLOCKED**. Production healthcare use is **NOT READY**.
