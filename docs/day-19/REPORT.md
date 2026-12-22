# Day 19 · Hospital onboarding and approval

[Open MADEASI](http://localhost:5173) · [Registration](http://localhost:5173/register/hospital) · [API reference](../../API_ENDPOINTS.md) · [Migration guide](../../DATABASE_MIGRATION_GUIDE.md)

The original React, Spring Boot and PostgreSQL application now accepts hospital applications. The local configuration remains loopback-only. No external provider search, map integration, payment work or advanced doctor onboarding was added.

## Walkthrough

1. Open **Sign In → Register Your Hospital**. Enter a unique registration identifier with at least four letters or digits including a digit. Enter the legal name, type, establishment year, description, comma-separated departments, hours in IST, emergency availability, address and hospital contact details. Coordinates are optional as a pair.
2. Enter the representative’s name, sign-in email, mobile and matching password. Use synthetic files for local testing. Attach the certificate, licence and representative authorization. Add up to three other files. **Save draft** creates the account and saves completed form fields before all documents are available. **Submit application** sends a complete application to pending verification.
3. Sign in, open the verification link for the same account and confirm. Only the configured mailbox can receive real Resend messages in this installation. For a manual test with an unused synthetic email, use the [optional local inbox setup](../../LOCAL_AUTHENTICATION.md) and the original launcher’s `StartMailpit` mode. Mock mode discards messages. Restore the normal launcher after testing.
4. In a separate browser session, sign in as System Admin. Filter **Hospital Applications** by name, city or status. Choose **Review application**. Download the synthetic evidence through the authenticated controls. Expand **Status history**. Start review after email confirmation. Supply a note for each decision.
5. Request corrections. The owner can replace files or update details and resubmit. Start review again, then approve. For a separate test application, try rejecting without a reason, then enter a reason. Rejection is terminal. Approval means a MADEASI administrative decision only.
6. Check the Hospital Admin dashboard. Edit public information and hours, manage services and departments, and inspect associated doctors, appointments and queue actions. The verified identity and site remain locked. Opening hours describe the hospital. Individual doctor calendars still determine available slots.
7. As a patient, use **Find Hospital by Location** and **Find Hospital by Name**, together and separately. A hospital without eligible doctors has a booking-unavailable message. Associate an existing eligible doctor using the existing doctor API. Follow **View Hospital → View Profile → Book Appointment → Confirm Appointment** and verify **My Appointments**.
8. As System Admin, suspend the hospital and check that it disappears from search and autocomplete. Existing visits remain intact. Review open visits with the care team and patient. If cancellation is agreed, use **Cancel visit**, give a patient-facing reason and confirm. This uses the existing appointment service and writes an audit entry and in-app patient notice. Consultations in progress cannot be cancelled here. Reactivate after confirming eligibility and verify the listing returns.

## State and security

| Current status | Allowed next step |
| --- | --- |
| DRAFT | Owner submits to PENDING_VERIFICATION |
| PENDING_VERIFICATION | System Admin starts UNDER_REVIEW after email confirmation |
| UNDER_REVIEW | System Admin chooses APPROVED, CHANGES_REQUESTED or REJECTED |
| CHANGES_REQUESTED | Owner resubmits to PENDING_VERIFICATION |
| APPROVED | System Admin moves to SUSPENDED |
| SUSPENDED | System Admin restores APPROVED for an active, email-confirmed owner |
| REJECTED | No further transition |

The server assigns HOSPITAL_ADMIN, hashes passwords with the existing policy and encoder, and checks the authenticated account against the hospital. JWT sessions cannot bypass suspension. System Admin decisions use a locked hospital row, a revision check and a transaction covering status, activation, history, audit and notification. After commit the existing live connection invalidates owner and directory views. New bookings and rescheduling use the existing shared hospital lock. List reads, detailed reviews, document downloads and decisions are audited.

[Migration 13](../../database/migrations/13_local_hospital_applications.sql) extends hospitals and reuses its administrator foreign key, site fields, existing services, notifications and audit log. New tables are hospital_documents and hospital_status_history. Normalized registration identifiers, applicant accounts and application sites have uniqueness protections. Existing hospitals retain their original eligibility flags.

Files are private PostgreSQL byte arrays. Checks include allowed extension, media type, size, decoded image dimensions, image re-encoding, PDF parsing, page count and active-content exclusions. Downloads require owner or System Admin authorization and use attachment, sandbox and no-store headers. Each kind holds its current version. Replacing a document does not archive the previous bytes. These checks do not include antivirus scanning, government verification or independent validation of a representative’s authority. Protect database backups accordingly.

## Verification

| Suite | Before | After |
| --- | ---: | ---: |
| Maven backend | 171 | 175 |
| Node frontend | 26 | 29 |
| AI unittest | 5 | 5 |
| Total | 202 | 209 |

Frontend lint and production build passed. The separate Chrome and API workflow used the original localhost:5173 application and mock delivery. No external emails or SMS were sent during testing.

- Registration, required data, malformed PIN, disguised upload, duplicate normalized registration, draft submission, fixed applicant role, verification requirement, token replay and registration throttling passed.
- Pending and rejected exclusion, filtered review, mandatory rejection reason, correction and resubmission, approval, stale approval denial and dashboard activation passed. Unauthenticated, patient and cross-owner document requests were denied. Attempts to approve as owner, provision a second hospital, list global doctor accounts or change another hospital’s capacity were denied.
- Location, name, combined search, autocomplete, Riverleaf demo search, no-doctor state, doctor association, profile selection and browser booking passed. Suspension hid the hospital and doctor, blocked a new visit, denied hospital operations and preserved the original visit. Reactivation restored visibility. A separate suspension exercised individual cancellation and repeat cancellation rejection. Notification persistence after fresh login and audit entries were checked.
- Screenshots cover 390, 820, 1280 and 1366 pixel widths. Viewport checks sampled these layouts in Chrome. Physical devices and other browser engines were not tested.
- Migration replay succeeded. After cleanup PostgreSQL contained 45 users, 6 patients, 10 hospitals including all 9 demo hospitals, 28 doctors including all 27 demo doctors, and 4 appointments. No synthetic application or upload remained. The migration makes no changes to appointment, history or queue rows.

The [local integration harness](../../frontend/e2e/hospital-applications.cjs) uses randomly scoped synthetic accounts and deletes only its fixtures. It substitutes a test token digest for the mock provider’s discarded link and calls the normal authenticated confirmation API. A synthetic doctor account was associated through the existing endpoint and marked as a demo fixture to satisfy Day 18 reserved-domain filtering. No hospital was manually seeded. Infrastructure dependencies are local PostgreSQL 17, Chrome, Playwright and bcryptjs. Run this harness only after starting the backend with `StartMock`, setting `DAY19_PROVIDER=mock` and making the two Node modules available via `NODE_PATH`. The rate-limit check consumes the local registration window. Restart the original launcher when finished.

## Screenshots

[Registration](registration.png) · [Mobile document upload](documents-mobile.png) · [Mobile status](status-mobile.png) · [Applications](applications.png) · [Review](review.png) · [Activated dashboard](activated.png) · [No doctors](no-doctors.png) · [Patient discovery](discovery.png) · [Confirmed booking](booked.png)

## File inventory

New files

- `database/migrations/13_local_hospital_applications.sql`
- Under `backend/src/main/java/com/mediqueue/` — `controller/HospitalApplicationController.java`, `service/HospitalApplications.java`, `service/HospitalDocument.java`
- `backend/src/test/java/com/mediqueue/service/HospitalApplicationsTest.java`
- `frontend/src/account/HospitalApplications.jsx`, `frontend/tests/hospitalApplications.test.mjs`, `frontend/e2e/hospital-applications.cjs`
- `docs/day-19/REPORT.md` and the nine screenshots above

Modified files

- `backend/pom.xml` adds Apache PDFBox 3.0.7. `backend/src/main/resources/application-local.properties` sets upload limits. A fresh machine must populate the Maven cache before using the offline launcher.
- Under `backend/src/main/java/com/mediqueue/` — `account/EmailVerification.java`, `account/RegistrationThrottle.java`, `controller/DoctorController.java`, `controller/HospitalController.java`, `controller/NotificationController.java`, `controller/UserController.java`, `dto/HospitalResponse.java`, `exception/GlobalExceptionHandler.java`, `security/AccessControlService.java`, `security/LiveSocket.java`, `security/SecurityConfig.java`, `service/DiscoveryService.java`, `service/LiveUpdates.java`, `service/impl/HospitalServiceImpl.java`, `service/impl/HospitalServiceManagementServiceImpl.java`
- Under `frontend/src/` — `App.jsx`, `account/Verification.jsx`, `pages/Discovery.jsx`, `pages/Login.jsx`, `pages/dashboards/HospitalAdminDashboard.jsx`, `pages/dashboards/SystemAdminDashboard.jsx`, `services/apiClient.js`
- `PROJECT_STATUS.md`, `API_ENDPOINTS.md`, `DATABASE_MIGRATION_GUIDE.md`, `README.md`
