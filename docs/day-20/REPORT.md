# MADEASI V1.2 · Day 20 doctor onboarding

22 December 2026 · [Local app](http://localhost:5173) · [Register as Doctor](http://localhost:5173/register/doctor) · [API reference](../../API_ENDPOINTS.md) · [Migration guide](../../DATABASE_MIGRATION_GUIDE.md)

Both invitation and self-registration reached patient booking in the original React, Spring Boot and PostgreSQL application. The doctor workflow uses the existing accounts, private file checks, calendar, patient search, booking, emergency leave and live queue services. FastAPI remains unchanged. All three original services passed their startup checks after the normal restricted Resend launcher was restored.

## What changed

After confirming a matching doctor's email, MADEASI clears the verification session and opens Sign In with a success message and Doctor / Admin selected. Login uses the authenticated role and verification status. For verified doctors, the app checks `GET /api/v1/doctor-applications/mine` before rendering the dashboard or operational profile. Doctors without an operational listing go to [Doctor Onboarding](http://localhost:5173/doctor/onboarding).

With [migration 15](../../database/migrations/15_local_doctor_onboarding.sql), Save and continue records each completed step on the existing application. Doctors can sign in again to continue at hospital selection or document upload. Files are uploaded on final submission. A correction request shows the reviewer’s reason and retains the existing hospital association. Professional approval and an active hospital association are both required for new applicants.

One login owns one professional application and one doctor listing per hospital. A listing has its own department, fee, appointment types, weekly calendar, exceptions, queue and availability. The doctor switches working hospitals from the dashboard. Approval means an internal MADEASI review. No government or council check is implied.

| Professional state | Next action |
| --- | --- |
| DRAFT | Verify email, complete profile and submit evidence for PENDING_VERIFICATION |
| PENDING_VERIFICATION | System Admin starts UNDER_REVIEW |
| UNDER_REVIEW | System Admin chooses APPROVED, CHANGES_REQUESTED or REJECTED with a reason |
| CHANGES_REQUESTED | Doctor corrects and resubmits to PENDING_VERIFICATION |
| APPROVED | System Admin may suspend. A credential resubmission pauses all listings for another review |
| SUSPENDED | System Admin may restore APPROVED for an active email-confirmed account |
| REJECTED | Terminal decision. The owner can read the reason |

An unconsumed hospital invitation is INVITED. Account creation consumes the matching email-bound invitation. Submitting the invited profile produces PENDING_APPROVAL at that hospital. Self-registration produces REQUESTED. Only the approved hospital owner may move either pending state to ACTIVE or REJECTED. ACTIVE permits settings changes or INACTIVE. INACTIVE can return to ACTIVE. Rejected associations cannot be reactivated. Additional hospitals use the same account and require separate decisions.

The server requires an active account, confirmed applicant email, approved professional review, approved active facility and active site. The doctor must also accept appointments and have a configured calendar. Booking and rescheduling check listing eligibility, date, time, type, breaks, exceptions, leave and occupation under locks. The calendar locks all listings for the same user in ID order. Weekly hours and dated overrides cannot overlap another active hospital. Confirmed visits at inactive sites still constrain schedule changes. The existing active-slot uniqueness protection remains in place.

Deactivation retains appointments, removes the listing from discovery and notifies affected patients. Hospital Admins can review retained visits and individually cancel an eligible visit after agreement with the patient, with a reason and confirmation. In-progress consultations are excluded. Status changes, document access and administrative actions use existing audits and in-app notices. WebSocket messages refresh existing dashboard and directory reads.

## Manual walkthrough

1. Use fictional details and synthetic static PDF, PNG or JPG evidence only. For multiple test inboxes use the [local Mailpit setup](../../LOCAL_AUTHENTICATION.md) and the original launcher's StartMailpit mode. The restored Resend configuration restricts delivery to its paired mailbox. Mock delivery discards links. No real inbox is needed for the automated harness.
2. **Set up a hospital first.** The preserved database has no Day 19 approved facility after test cleanup. Follow the [Day 19 process](../day-19/REPORT.md) with a new representative, confirm the email and obtain System Admin approval. Demo facilities and legacy facilities remain available for their existing patient workflows. They cannot approve new applications.
3. **Invitation** — Hospital Administration → Doctors Management → Invite Doctor. Enter a new doctor's name, email, department, specialization and optional message. Open the newest link within 48 hours and use the same address. Sign in and confirm the separate email verification link.
4. **Self-registration** — Open Join MADEASI → Register as Doctor. Create the account and open the newest verification link. If signed out, sign in with the matching account before confirming.
5. **Both paths** — Look for the success notice and the selected Doctor / Admin tab, then sign in again. Complete the professional profile and choose Save and continue. Search by hospital name or location and select an approved facility, or confirm the inviting hospital. Configure department, fee, visit duration, days, hours in IST and visit types. Save the step, sign out and sign back in to check that the document step resumes. Attach registration and degree certificates, specialization evidence for additional specialties and any optional photo or supporting files. Submit and verify that queue controls remain unavailable until both approvals.
6. **Review** — In a separate System Admin session open Doctor Applications. Search by name or number, filter by facility, city, specialty or status and review the evidence. Start review. Request changes, replace a file as the doctor and resubmit. Inspect prior versions and history, then start review again and approve. Test rejection with another account. Hospital Admins separately open the request, assign department and fee and approve. Try the reverse approval order on the second workflow.
7. **Activation and booking** — Open Profile & availability as the doctor. Adjust the calendar. As a patient use both hospital search methods, select the doctor, open View Profile, select an available slot and confirm. Check My Appointments. For a same-day visit pause and resume the queue, call next, observe the patient's turn and complete the consultation. Check history, notifications, cancellation and rescheduling.
8. **Restrictions** — Request a second hospital with non-overlapping hours from Professional review & hospitals. Approve at that site and switch working hospital. Try overlapping hours, emergency leave, an inactive association, doctor suspension and hospital suspension. Check that affected bookings remain and new attempts fail. Exercise reasoned cancellation on a separate retained visit. Restore eligible records. Edit professional credentials and verify review is required again.

## Security, data and API

The server assigns DOCTOR and uses the existing password policy, encoder, JWT, email verification and role checks. Registration and invitation share the peer throttle. The invitation uses 32 random bytes, a URL fragment, a stored SHA-256 digest, locked single consumption, expiry and a partial unique index. A refused transport revokes the pending invitation. Existing doctors request additional sites from their dashboard. Local direct doctor provisioning is closed so the old endpoint cannot bypass review.

Evidence is held in private PostgreSQL byte arrays. Each version records the category, submission revision, timestamp and media type. Downloads require ownership or System Admin privileges, use server-generated names and send attachment, sandbox and no-store headers. Day 19 validation checks extension, content, image decoding, PDF pages and active content. Images are re-encoded. Directory paths are rejected. Limits are 5 MiB per document, 31 MiB per multipart request and 1 MiB for the separate profile photograph. Protect database backups. There is no antivirus service or external credential validation.

[Migration 14](../../database/migrations/14_local_doctor_applications.sql) adds doctor_applications, doctor_documents, doctor_invitations, doctor_history, association state and revision on doctors, and operational_doctors. Existing IDs are retained. A unique user/hospital pair replaces the former single-site restriction. Normalized authority and registration are unique on applications. Existing licenses are checked separately. Legacy listings have no fabricated approval records. Migration and [seed](../../database/seeds/12_local_demo_directory.sql) replays preserved the roster.

The [endpoint table](../../API_ENDPOINTS.md) covers registration, mine, hospital search, sites, invitations, roster, settings, affected-visit cancellation, list, review, decisions and document download under /api/v1/doctor-applications. Doctor IDs remain site-specific. X-Doctor-Site selects an owned operational listing. Existing doctor, appointment, profile, discovery and queue paths remain in use.

## Verification results

| Suite | Before | After |
| --- | ---: | ---: |
| Maven | 175 | 180 |
| Node frontend | 29 | 32 |
| FastAPI unittest | 5 | 5 |
| Total passed | 209 | 217 |

Frontend lint and the accounts-enabled production build passed. The dashboard routes load separately. The Chrome and API checks below are additional to these test counts.

- **Invitation and evidence** — Successful registration through the browser, wrong email, duplicate invitation, expiry, replay, duplicate account, invalid year, malformed upload, private document isolation, replacement history, correction, resubmission and stale approval checks passed. A separate capturing mail test checked the trusted fragment and escaped message. Registration and invitation throttling returned 429.
- **Authorization** — All four roles signed in. Unconfirmed and pending doctor operations, self-approval, Hospital Admin professional approval, cross-hospital decisions and unauthorized document downloads were denied. The harness also checked mandatory reasons, professional and association rejection, suspension and reactivation, notification persistence and audit entries.
- **Discovery and booking** — Both approval orders, both hospital search paths, demo discovery, missing weekly availability, emergency leave, concurrent slot requests (201 and 409), patient browser confirmation, preserved visits, individual cancellation, repeat cancellation refusal and rescheduling passed. One doctor joined two hospitals. Overlap was denied and the afternoon site accepted a valid visit. A credentials change removed both listings pending review.
- **Queue** — Observed STOMP refresh, pause and resume, Call next, the live patient turn indicator and completion. The harness exercises the same-day 13:30 IST case before 13:00 IST. Later runs still exercise pause and resume. Chrome sampled 390, 820, 1280, 1320 and 1366 pixel widths. Physical devices and other browser engines were not tested.
- **Day 19** — The hospital regression passed through registration, approval, discovery, booking, suspension, cancellation and reactivation. It now verifies refusal of direct doctor creation and uses the reviewed path.
- **Preservation** — PostgreSQL ended with 45 users, 6 patients, 10 hospitals including 9 demos, 28 doctors including 27 demos and 4 original appointments. No test doctor applications, invitations, evidence, doctor history or new test notification types remained. No public deployment, real emails or SMS were used.

The [Day 20 harness](../../frontend/e2e/doctor-applications.cjs) exercises both invitation and self-registration in Chrome. Review decisions use authenticated API calls. The mock provider discards messages, so the harness substitutes temporary link digests only for its own fixtures and uses normal acceptance and verification endpoints. It creates disposable staff and patient fixtures, registers hospitals and doctors through the application and removes its records after the run. Live transport delivery was not tested. Calendar conflict checks conservatively reserve the full working interval, including breaks. Hospital search returns up to 50 matches, so narrow the query if required.

To repeat locally, use PostgreSQL 17, Chrome and Playwright plus bcryptjs on NODE_PATH. Set the original backend to StartMock first. Run the following from the project root with the local DB environment already configured. The harness consumes the registration throttle window. Restart mock mode between runs. Restore the original launcher afterward.

```powershell
powershell.exe -NoProfile -File verification/resend-original.ps1 -Action StartMock
$env:DAY20_PROVIDER='mock'
node frontend/e2e/doctor-applications.cjs
.\start-madeasi.cmd
```

## Screenshots

[Invitation](invitation.png) · [Mobile credentials](credentials-mobile.png) · [Corrections](corrections-mobile.png) · [Hospital management](management.png) · [System review](review.png) · [Doctor portal](doctor-portal.png) · [Patient profile](patient-profile.png) · [Booking](booking.png) · [Live patient queue](live-queue.png)

## File inventory

New files

- database/migrations/14_local_doctor_applications.sql
- Under backend/src/main/java/com/mediqueue — controller/DoctorApplicationController.java, service/DoctorApplications.java, security/DoctorScope.java
- Under backend/src/test/java/com/mediqueue — service/DoctorApplicationsTest.java, account/DoctorInvitationTest.java
- frontend/src/account/DoctorApplications.jsx, frontend/src/account/doctorApplication.js, frontend/tests/doctorApplication.test.mjs, frontend/e2e/doctor-applications.cjs
- docs/day-20/REPORT.md and the nine images linked above

Modified files

- database/seeds/12_local_demo_directory.sql
- Under backend/src/main/java/com/mediqueue — account/AccountMail.java, account/ActionTokens.java, account/EmailVerification.java, account/RegistrationThrottle.java, controller/DoctorController.java, controller/DoctorProfileController.java, controller/NotificationController.java, entity/Doctor.java, repository/DoctorRepository.java, security/AccessControlService.java, security/SecurityConfig.java, service/DiscoveryService.java, service/DoctorCalendar.java, service/HospitalDocument.java, service/impl/AppointmentServiceImpl.java, service/impl/DoctorServiceImpl.java
- Under frontend/src — App.jsx, account/DoctorProfile.jsx, account/Verification.jsx, pages/Login.jsx, pages/Register.jsx, pages/dashboards/DoctorDashboard.jsx, pages/dashboards/HospitalAdminDashboard.jsx, pages/dashboards/SystemAdminDashboard.jsx, services/apiClient.js
- frontend/e2e/hospital-applications.cjs, PROJECT_STATUS.md, API_ENDPOINTS.md, DATABASE_MIGRATION_GUIDE.md, README.md
