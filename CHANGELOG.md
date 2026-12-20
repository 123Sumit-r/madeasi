# MADEASI changelog

## Day 13 · Password reset link handling

- Fixed account links opened in an existing tab and routes with a trailing slash. Opening a new link clears previous form values. Missing links and server-rejected links have separate recovery instructions.
- Added a network-intercepted browser regression and a mocked-mail Spring MVC password recovery test. The existing 15-minute deadline, single-use requirement and recipient restrictions are unchanged.

## Day 13 · Restricted authentication sessions · 18 December 2026

- Added separate single-use allowances for reset, password-change notice and the four new-patient messages. In each session the backend rejects unrelated templates and consumes an allowance before making the request.
- Added a fresh synthetic registration workflow with a private Gmail pairing and a new browser login check. The dashboard file remains the only key source.
- Retained all 158 baseline tests. Added seven cases for delivery restrictions, timeout, expiry, enumeration and throttling. [165 passed](docs/email-integration/dashboard-regression.json). The owner confirmed Gmail receipt of the reset and both verification links. [Day 13](DAY_13_COMPLETION_REPORT.md) remains open.

## Day 13 · Dashboard key configuration

- Returned V1.1 to mock and separated the private dashboard key file from the approved routing settings. Removed the prior encrypted key and probe paths from the application launcher. Verified file-only validation, the approval gate and all 158 regression tests without a live send.

## Day 13 · Supervised application delivery · 18 December 2026

- Connected the running V1.1 backend to Resend using the existing encrypted pairing. Applied one attempt per approved message type and added redacted outcomes.
- Added paired demo registration in React, live Chrome workflow checks and an opt-in Mailpit profile. The default manager now uses mock.
- [Application verification](RESEND_REAL_EMAIL_VERIFICATION_REPORT.md) recorded HTTP 200 for registration, resend and recovery. All 158 automated tests passed.

## Earlier Day 13 checkpoint · 18 December 2026

- Added a [private setup helper](verification/resend-local.ps1), a fixed standalone message with explicit authorization and a duplicate-attempt guard. The local app stays on Mailpit during the first test.
- Added mocked sender and key failures and probe tests. Checked six Mailpit messages at three widths in Chrome. See the [delivery](EMAIL_DELIVERY_TEST_REPORT.md) and [security](EMAIL_SECURITY_VERIFICATION_REPORT.md) reports.
- [Real Gmail delivery](RESEND_REAL_EMAIL_VERIFICATION_REPORT.md) remains pending. No public deployment or domain configuration occurred.

## V1.1 development · 18 December 2026 · Transactional email

- Added [Resend REST delivery](RESEND_SETUP_GUIDE.md) with explicit recipient approval, idempotent retries and rate-limit handling. Local Compose uses Mailpit and automated tests use mocks.
- Reused HTML and text templates for two password messages and four verification and welcome messages. Added backend registration throttling.
- Passed 149 automated cases and the private four-role browser workflow. See [Day 12](DAY_12_COMPLETION_REPORT.md) and [Day 13](DAY_13_COMPLETION_REPORT.md). No live delivery or public activation.

## V1.1 development · 18 December 2026 · Password screening follow-up

- Expanded [local password screening](PASSWORD_SECURITY_REPORT.md) for new passwords, including disguised product names, repeated phrases and sequential digits. The browser now rejects malformed Unicode and null characters before submission. Existing login behavior is unchanged.
- Reconciled the [Day 13 checklist](AUTH_WORK_CHECKLIST.md) with the saved results and updated the [reset guide](PASSWORD_RESET_GUIDE.md).
- Passed 119 backend tests (109 without a database and 10 on isolated PostgreSQL 17), 11 frontend tests and 5 AI service tests. Frontend lint and the production build with accounts and beta enabled passed. The Day 13 Docker, Mailpit and browser results are historical.

## V1.1 development · 18 December 2026 · Days 12 and 13

- Added opt-in local Mailpit, multipart notification templates, hashed one-use recovery links and invalidation of prior sessions after credential changes.
- Applied passphrase validation to new registrations, provisioning and resets. Existing login credentials remain supported.
- Added email verification with explicit signed-in confirmation, resend, address versioning, patient access checks and separate administrative status. Preserved the original beta stack.
- Added isolated local migration, role, browser, outage, restart and regression checks. See the [testing guide](AUTHENTICATION_TESTING_GUIDE.md).

## V1.0.0-beta.1 · 17 December 2026 · Day 11

- Added separate local tester and QA Compose projects, generated keys, fictional provider schedules, patient onboarding and restricted simulation inputs.
- Added a beta-only feedback API, migration, five ratings, administrator review, duplicate prevention and expiry.
- Added loopback Nginx controls, an inactive invite-only tunnel template, verification scripts and [local results](DAY_11_COMPLETION_REPORT.md). The prepared V1.0.0 archive is unchanged.

## V1.0.0 local candidate · 17 December 2026 · Day 10

- Restricted public registration to patients. Staff creation uses the system administrator API. Tightened role linkage, access to patient history and audit queries, and consent scope and expiration checks.
- Reused the configured JWT parser and verified each signed token once per request. The filter checks current account status and matches the verified subject and expiration after the database lookup.
- Reduced authorization work on queue reads. Doctors must match the requested doctor and hospital in one ownership query. Hospital administrators still require ownership of the hospital. Availability continues to require authentication.
- Constrained Python runtime versions, updated container build inputs and moved Nginx to its unprivileged port. The host ports remain 5173 and 8080 on loopback.
- Added local load diagnostics, a sustained 25-user run, access checks, isolated restore and rollback rehearsals and a verified source package. See [Day 10](DAY_10_COMPLETION_REPORT.md).

## V1.0 release candidate · 17 December 2026 · Day 9

### Fixed

- Pointed Nginx at the production build so the SPA and deep links load without an internal redirect loop.
- Rejected fractional seconds on booking and rescheduling. A time such as `10:00:00.500` previously passed the half-hour check even though it represents the same displayed slot as 10:00.
- Derived the Compose JDBC database name from `POSTGRES_DB` when no override is supplied. Added the 127.0.0.1 UI origin to the example.

### Changed

- Bound published ports to loopback, added backend and frontend health checks and made PostgreSQL readiness wait for TCP. Restricted build contexts and added browser response headers.
- Added a separate application role for new Compose volumes. Existing volumes retain their current roles and require a deliberate migration. See [Docker verification](DOCKER_VERIFICATION_REPORT.md).
- Extended the four-role browser test to verify a local Compose project, exercise suspension and CORS, measure latency and compare database contents across a controlled restart.

## 16 December 2026 · Day 8

Fixed repeated hospital search, stale slot recovery, triage form and FastAPI payload issues, closed appointment controls and mobile overflow. Verified four roles locally with Vite. See [Day 8](DAY_8_COMPLETION_REPORT.md).

## 16 December 2026 · Day 7

Restored the development AI environment and changed the frontend API default to the relative proxy path. See [Day 7](DAY_7_COMPLETION_REPORT.md).
