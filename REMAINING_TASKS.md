# MADEASI release work

## Day 28.1 follow-up · 27 December 2026

- [x] Verify migration 24 and laboratory workflows, apply migration 25 and test remote tracking, activation, skip, reinsertion and a walk-in through consultation completion. See [acceptance evidence](docs/day-28.1/REPORT.md).
- [ ] Hospital admins can choose local buffers, reminder thresholds and arrival rules. No universal grace period or automatic no-show policy was enabled.
- [ ] Day 29 should reserve slots temporarily and require verified backend payment before confirming fee-bearing online bookings. Implement the existing `BookingGate` adapter, validate zero-fee exemptions server-side, handle expired holds and deduplicate callbacks. Arrival still requires reception.
- [ ] Verify optional queue email with an approved recipient in a separate delivery test. QA used mock email. Background mobile push is outside this release.
- [ ] In the separate login test maintenance work, update the legacy exact staff tab selector. Its temporary rerun with the current label passed.

## Original application | 18 December 2026

- [x] Enable accounts for the original design, apply migration 07 and test with synthetic data and Mailpit. See [local report](LOCAL_AUTHENTICATION.md).
- [x] Configure supervised Resend delivery in `local` + `accounts` profile with `APP_BASE_URL=http://localhost:5173`, `EMAIL_FROM=onboarding@resend.dev`, single `@gmail.com` approved recipient, and 8-character local password minimum (`verification/resend-original.ps1`).
- [x] Preserve existing automated baseline and pass **175 / 175** tests (`156` Maven + `14` React/Node + `5` FastAPI), plus `oxlint`, Vite build, and `14` PowerShell Resend credential checks.
- [ ] Obtain explicit user approval to test real Gmail delivery for the six workflows through `http://localhost:5173` (Register Health ID, Resend Verification, Email Verified, Welcome, Forgot Password, Password Changed), then restore mock/Mailpit default (`.\verification\resend-original.ps1 -Action StartMock`).
- [ ] Verify a custom DNS domain (SPF/DKIM) in Resend before delivering real emails to arbitrary registered users other than the Resend account's verified Gmail address.
- [x] Confirm the approved beta patient's password-change audit event, email confirmation (`email_verified_at`), and later successful sign-in on `127.0.0.1:18113` (`mock` restored on V1.1).

## Earlier Day 13 checklist · Controlled delivery

- [x] Use only the dashboard key and keep recipient routing private. Confirm the owner received the latest reset message in Gmail.
- [x] Verify the seven additional scope and security tests, retain the 158-test baseline, check the build and exercise isolated QA.
- [x] The approved recovery account has a password change and subsequent login in the beta database. New sends require fresh approval.
- [x] Register the new synthetic patient and confirm Resend acceptance and Gmail receipt of the initial and replacement links. Confirm revocation of the initial link.
- [ ] Check database confirmation, fresh login, and Gmail receipt of the confirmation and welcome notices.
- [ ] Close the [live report](RESEND_REAL_EMAIL_VERIFICATION_REPORT.md) only after reviewing receipt and workflow evidence. Do not repeat missing emails without new approval.

## V1.1 development · External release on hold

- Keep the accounts stack and its shared Mailpit inbox loopback-only. Never expose a test inbox to external participants.
- Before wider delivery or deployment, obtain approval, design separate trusted origins and secure delivery, rotate secrets, review recipient privacy, add durable notification retries and shared abuse controls. Check real devices and review physical host security.
- The [local password blocklist review](PASSWORD_SECURITY_REPORT.md) is complete. Before wider use, evaluate broader compromised-password coverage. Review retention of audit records and account recovery for users without email access. Confirm staff enrollment policy for any future real organization. See [security review](AUTHENTICATION_SECURITY_REPORT.md).

## Day 11 external testing gates

- Verify private key storage and access rights. Approve the study window, retention and invite list. Review [security requirements](BETA_SECURITY_REPORT.md).
- Obtain separate owner authorization for Cloudflare authentication, hostname, DNS and activation. Configure and test the Access allowlist before invitations.
- Complete the [remote verification matrix](BETA_TESTING_GUIDE.md) including Android, mobile data, independent Wi-Fi, denial and revocation. Keep public load testing separately gated.
- Review feedback daily. Obtain approval for eventual data disposal. Keep unrestricted and production healthcare use on hold.

## Day 10 final release checklist · MADEASI V1.0

**Updated 17 December 2026 · Target 15 January 2027**

## Local demonstration release

- [ ] Confirm the four dashboard roles and scope with the project owner. Hospital administrators review the dated queue. Doctors edit it. The system hospital registry is read-only. `LAB_STAFF` shares a route and has no separately verified workflow.
- [x] Investigate the 25-user latency miss and repeat a five-minute run. The [measurements](PERFORMANCE_TEST_REPORT.md) include per-route p95 and individual outliers.
- [x] Record the [change set](CHANGELOG.md), [image IDs](docs/day-10/mqday10-1455392be987/images.json), dependencies, role checks and [candidate evidence](DAY_10_COMPLETION_REPORT.md).
- [x] Verify clean Compose installation, 112 regression tests, four browser roles, conflict and fractional slot tests, live triage, backup, restore, rollback and cleanup.
- [x] Prepare a [synthetic demonstration and offline plan](DEMO_GUIDE.md) and a [source package](INSTALLATION_GUIDE.md#c-verify-the-source-package).
- [ ] Record owner acceptance of the [latency requirement](documentation/requirements.md), scope and local package. Recheck on the presentation hardware if it differs. Obtain explicit authorization before committing, tagging, pushing, publishing or deploying.

## Before real users or patient data

- [ ] Decide who may register and approve staff. Review cross-hospital access, completed-visit access, audit visibility and immutability, token lifecycle and request limits. Independently assess security, privacy and clinical safety.
- [ ] Review legacy data for off-grid slots and duplicate active slots. Verify the [index and grants](DATABASE_MIGRATION_GUIDE.md) on a restored copy. Test encrypted backup, restore and rollback. A successful container restart covers a different risk.
- [ ] Configure TLS, managed secrets, restricted origins, dependency and image scanning, monitoring, alerts and redacted operational logs. Exercise AI unavailability during ongoing operations.
- [ ] Validate payments, signed callbacks, email and WhatsApp delivery, failures and retries in separately authorized provider sandboxes. Confirm which integrations are in scope for V1.0.
- [ ] Complete lab, clinical record, consent and diagnostic workflows in scope. Test additional browsers, accessibility and physical devices.

<details>
<summary>Historical Day 8 snapshot</summary>

# MADEASI / MediQueue remaining tasks

**Day 8 close · 16 December 2026 · Target date 15 January 2027**

Local PostgreSQL, API regression, four-role browser workflows, live triage, mobile layouts and redacted screenshots passed. [Day 8 evidence](DAY_8_COMPLETION_REPORT.md) records the scope.

## Day 9 execution checklist

1. Obtain a working local Docker engine and Compose v2. Confirm both the client and daemon respond. Choose an unused Compose project name and confirm ports 5173 and 8080 are free.
2. Use disposable credentials and a fresh project-scoped test volume. Match the database name and user in the Postgres and backend settings. Set the JDBC host to `postgres` and the AI host to `ai-service`. Keep rendered secrets out of logs and version control.
3. Run `docker compose -p <unique-project> config --quiet` and then `docker compose -p <unique-project> up --build -d` with the same environment. Inspect service status, health and redacted logs. Check for empty-volume initialization, schema validation and `uq_active_doctor_appointment_slot`.
4. Exercise Nginx to Spring Boot, database access and Spring Boot to FastAPI. Use disposable identities to verify JWT login, role denial, booking, conflict, cancellation and live triage. Confirm a second startup preserves the isolated test data. Clean only this run's fixtures and stop its containers. Preserve existing volumes.
5. Record the outcomes and rerun affected regressions after any fixes. Confirm that the intended V1.0 scope includes the current read-only hospital registry and hospital queue views.

## Before production

- Validate payment, email and WhatsApp providers, signed callbacks, retries and error handling with sandbox credentials in an authorized environment.
- Configure managed secrets including a stable JWT signing key, HTTPS, approved origins, monitoring and a tested PostgreSQL backup and restore procedure.
- Check the appointment index on every older database before accepting bookings. Use the [migration guide](DATABASE_MIGRATION_GUIDE.md).
- Review privacy, access controls and clinical safety independently before handling real patient data. Additional browser engines and physical devices remain untested.

<details>
<summary>Archived Day 7 snapshot from before these checks</summary>

# MADEASI / MediQueue — Remaining Tasks

**Updated:** 2026-12-16  
**Deadline:** 15 January 2027

## Completed in This Verification

- DB credential-based PostgreSQL connection and Hibernate schema validation.
- All eight existing database integration tests.
- Application of the active appointment-slot migration to the existing local database.
- Real concurrent booking/double-booking prevention verification.
- Authenticated real-HTTP E2E coverage for PATIENT, DOCTOR, HOSPITAL_ADMIN, and SYSTEM_ADMIN.
- Final backend regression: 99/99 tests passing.

## Remaining Work

1. Finish actual authenticated browser walkthroughs for PATIENT, DOCTOR, HOSPITAL_ADMIN, and SYSTEM_ADMIN using dedicated synthetic credentials; capture durable, redacted screenshots.
2. Verify appointment booking/status lifecycle, duplicate-booking feedback, AI triage, logout/session persistence, and the four requested responsive viewports in the rendered application.
3. Add maintainable browser E2E automation after the current credential-entry confirmation boundary is cleared.
4. Run Docker Compose startup when Docker is available.
5. Validate external payment gateway, email/WhatsApp notification providers, and webhooks with non-production credentials.
6. Before production, deploy behind TLS, use managed PostgreSQL backups, and provide a strong managed `JWT_SECRET`.
7. For any pre-existing database other than the one verified here, apply `database/migrations/02_active_appointment_slot_index.sql` before accepting concurrent appointment traffic.

</details>

</details>
