# MADEASI Day 22 · Digital prescriptions

23 December 2026 · [Original local app](http://localhost:5173) · [API reference](../../API_ENDPOINTS.md) · [Migration guide](../../DATABASE_MIGRATION_GUIDE.md)

## Implementation

Day 22 extends the existing [Day 21 consultation](../day-21/REPORT.md). It uses the same appointment, session, health record, patient Health ID, doctor listing, hospital, JWT and live queue. Day 20 email confirmation, approved professional credentials and active hospital membership remain prerequisites. The FastAPI application does not provide medicine, dose or treatment recommendations.

**Doctor workflow.** Open today's OPD queue, select the correct working hospital and choose **Call next** or **Start Consultation**. Document the visit. In **Digital Prescription**, choose **Create prescription** to include a plan. The server supplies patient identity and age, doctor identity, qualification, registration, specialization, hospital and address, date and appointment reference. The consultation session uses the appointment ID as its primary key.

The doctor enters each medicine manually. Rows support name, strength, form, dose, frequency, separate morning, afternoon and evening directions, duration and unit, food instructions and free-text instructions. Rows can be edited or removed. Up to 30 rows are supported. The consultation diagnosis, general advice and follow-up date carry over when the corresponding prescription fields are blank. The doctor can enter separate tests, lifestyle recommendations, precautions and instructions. The visit can close without a prescription. An advice-only plan with no medicines is also supported.

**Save draft** stores the optional plan with the current consultation revision. Reopening the consultation restores it. **Review summary** saves and previews the draft. The doctor can edit it again or explicitly issue it while completing the consultation. The backend reads the reviewed revision and rechecks authorization. Final record creation, prescription issuance, appointment completion and in-app notices share a transaction. The existing after-commit event invalidates dashboard data without broadcasting medical content.

**Patient workflow.** Open **My Prescriptions** in Patient Dashboard or follow the in-app link. Search by reference, medicine, doctor, hospital or diagnosis. Combine doctor, hospital and inclusive issue-date filters. Expand a version to see instructions, status and the associated consultation. Medical History also shows the versions under each visit. Download or print through the authenticated PDF endpoint. A superseded or cancelled version is labelled **Do not use** and includes the reason. Always check the latest status before using a saved PDF.

## Lifecycle and authorization

| State | Storage and transitions |
| --- | --- |
| DRAFT | Private embedded plan in the versioned consultation draft. The assigned doctor can edit it before completion. |
| ISSUED | The final health record references the initial prescription. A separate immutable version snapshot stores the ordered medicines, directions and attributed provider information. |
| SUPERSEDED | The original verified author supplies a full replacement and reason. The server retires the previous version and issues the next in the same transaction. |
| CANCELLED | The original verified author retires the current version with a reason. A cancelled version cannot be reissued or edited. |

Each visit can have at most one current version. A database trigger protects the content, version, original issue time and author against updates. The retirement actor, timestamp and reason stay with the previous version. A stale version number fails. No clinical delete endpoint is provided. The previous status and reason remain available to the patient.

The completed queue row exposes **Manage prescription** to the treating doctor. This route returns status and version metadata only. A correction is a complete replacement. It does not silently prefill historical content. Reading a prior prescription, including at another hospital, requires a new eligible consultation and the patient's live sharing grant. The clinician must be authenticated, verified and operating under the selected treatment listing. A grant ends on withdrawal, expiry after one hour or visit closure. Patient ID, Health ID and version ID alone confer no access. Only the owning patient can download the PDF. Hospital and System Admin roles have no prescription-content access.

Generic notices announce issuance, revision and cancellation. A protected dashboard link opens My Prescriptions. Issue, retirement, authorized timeline views and PDF export use the existing audit service tables. The PDF renderer receives a typed snapshot without private clinical notes. PDFBox generates an A4 document in memory with repeated headers, version status, page numbers, wrapped medicine rows, care instructions and doctor attribution. There is no drawn signature, certified digital signature or claim of legal certification.

## Files

| Area | New and modified files |
| --- | --- |
| Database | New `database/migrations/17_local_prescriptions.sql` |
| Spring additions under `backend/src/main/java/com/mediqueue/` | `dto/PrescriptionPlan.java`, `service/Prescriptions.java`, `service/PrescriptionPdf.java` |
| Updated Spring classes under the same root | `dto/ClinicalNote.java`, `controller/ConsultationController.java`, `controller/PatientEmergencyController.java`, `service/Consultations.java` |
| New React files | `frontend/src/account/Prescriptions.jsx`, `frontend/src/account/prescription.js` |
| Updated React files under `frontend/src/` | `account/Consultation.jsx`, `account/MedicalHistory.jsx`, `pages/dashboards/DoctorDashboard.jsx`, `pages/dashboards/PatientDashboard.jsx`, `services/apiClient.js` |
| New tests | `backend/src/test/java/com/mediqueue/service/PrescriptionTest.java`, `frontend/tests/prescription.test.mjs`, `frontend/e2e/prescriptions.cjs` |
| Updated tests | `backend/src/test/java/com/mediqueue/dto/ClinicalNoteTest.java`, `frontend/e2e/consultations.cjs`, `frontend/e2e/doctor-applications.cjs` |
| Documentation | `PROJECT_STATUS.md`, `API_ENDPOINTS.md`, `DATABASE_MIGRATION_GUIDE.md`, this report and its synthetic examples |

## Storage and API changes

[Migration 17](../../database/migrations/17_local_prescriptions.sql) adds `prescription_versions` linked to the consultation session and author. Each immutable JSONB snapshot contains the visit context, a typed plan and ordered medicine rows. The version key and appointment/version pair are unique. A partial unique index enforces one issued version per appointment. A separate author/time index supports provider lookups. The consultation draft and existing audit log hold provisional content and access metadata respectively. No migration copies an old treatment note into a prescription. The stable consultation and version keys can link future reports or reminders.

The [endpoint reference](../../API_ENDPOINTS.md#day-22--digital-prescriptions) describes the request bodies and permissions. Under `/api/v1/consultations`, the existing chart, draft, completion, own timeline and consented history routes now handle prescription data. New operations are `GET /{id}/prescription-status`, `POST /{id}/prescription/revise?version=N`, `POST /{id}/prescription/cancel?version=N` and `GET /prescriptions/{key}/pdf`. The browser sends credentials through the existing API client. Printed copies open in a separate PDF viewer tab using a temporary browser object URL. Use the viewer's print control.

## Regression checks

The Day 21 baseline was 227 passing tests. With Day 22 in place, all **234 tests passed**.

| Check | Result |
| --- | --- |
| Spring Boot / Maven | 187 passed, zero skipped |
| React / Node | 42 passed |
| FastAPI / unittest | 5 passed |
| Frontend lint and accounts production build | Passed |

### Browser, API and database verification

The [doctor onboarding](../../frontend/e2e/doctor-applications.cjs), [consultation](../../frontend/e2e/consultations.cjs) and [prescription](../../frontend/e2e/prescriptions.cjs) tests passed together in local Chrome using PostgreSQL and mock delivery. The run covered invited and self-registered doctors, email verification followed by sign-in, saved onboarding, correction, approval, duplicate credentials, scheduling conflicts, suspension, patient booking, live queue changes, patient tracking and completion. It also checked the following behavior.

- The doctor added two synthetic entries, edited one, removed a third, saved the draft, reloaded it, reviewed the prescription and completed the consultation. The patient's Health ID, appointment, prescriber and facility matched. Another consultation completed without a prescription.
- Invalid medicine fields failed validation. A stale draft or repeat completion failed. Two revisions preserved the original document. A stale version could not replace the current one. Duplicate cancellation and reissuing a cancelled version failed.
- The patient viewed the associated visit, searched, filtered by facility, doctor and date, downloaded a PDF and opened the separate print viewer. The PDF response carried a no-store directive. Printing stopped at the browser viewer. No physical printing took place.
- An unauthenticated request, another patient, both admin roles and doctors could not download the PDF. A suspended doctor could not complete or revise. Unauthorized users could not save, issue, revise or cancel. At the second hospital, the assigned doctor saw historical prescriptions only while the visit and sharing grant were active. Withdrawal cleared the connected view. Expiry blocked access.
- The patient received generic notices for issue, revision and cancellation. Clinical details stayed out of alerts, general queue updates and audit responses. A live update refreshed the patient's version history.

Migration 17 ran twice. A failed revision rolled back and left the original version active. Test fixtures were synthetic. Test delivery did not use a real email or SMS provider.

The [hospital suite](../../frontend/e2e/hospital-applications.cjs) passed registration, document upload, verification, correction, approval, activation, booking, suspension and reactivation. Two browser issues surfaced during development. The shared client requested JSON for PDFs and Chrome crashed after printing in a hidden frame and resizing the dashboard. Downloads now accept binary responses. The final test confirmed separate viewer navigation and continued dashboard operation across 390, 820 and 1280 pixel widths.

After cleanup the database contained 47 users, 28 doctor listings, 2 existing doctor applications, 10 hospitals, 5 appointments and 3 notifications. During testing an existing account made one additional booking outside the fixtures. That appointment and its related notice were preserved. No health records, clinical sessions, amendments or prescription versions remained from testing. Cleanup retained the privileged deletion audit metadata. The original launcher restored the restricted Resend configuration. The web app, Spring Boot and FastAPI responded successfully on loopback only.

The [navigation suite](../../frontend/e2e/login-navigation.cjs) reached both registration routes at 320, 390, 820, 1024, 1280 and 1440 pixels. Keyboard navigation, dismissal, patient registration, password visibility and reset navigation passed. Intercepted email and mobile login responses exercised failure, patient, doctor onboarding, doctor dashboard, verification pending and both administrator destinations. The separate onboarding and consultation tests used real local JWTs with mock delivery.

### Synthetic examples

| Doctor | Patient |
| --- | --- |
| [Desktop editor](prescription-editor.png) | [Desktop dashboard](patient-prescriptions.png) |
| [Mobile editor](editor-mobile.png) | [Mobile dashboard](patient-mobile.png) |
| [Review before issue](preview.png) | [Tablet dashboard](patient-tablet.png) |
| | [Superseded and cancelled versions](versions.png) |

The [one-page prescription](synthetic-prescription.pdf) and [four-page prescription](synthetic-multipage.pdf) were captured through the patient endpoint while versions 1 and 3 were current. The test subsequently superseded the first and cancelled the third. All people, credentials and medicines in these examples are test fixtures. The PDFs have no clinical use. Both files were rendered and visually inspected. Text extraction confirmed the patient label and version status and excluded the internal observation and unrelated symptoms.

## Manual checks

1. Use only synthetic identities in separate browser profiles. Approve a test hospital through the existing hospital workflow, then verify, review and activate a test doctor. Existing demo listings are insufficient for prescribing.
2. Sign in as a patient and book a same-day appointment. As the assigned doctor, select the correct hospital, start the consultation, add two fictional medicine entries and instructions, edit one, add and remove a third, save and refresh. Confirm that the patient cannot see the draft.
3. Resume, preview and complete. Check that the queue updates and that a single current version appears on the patient's dashboard. Compare the Health ID, visit, prescriber and diagnosis with the consultation. Check that private notes are absent. Download and print the PDF.
4. On the completed appointment, select **Manage prescription**, revise with a reason and confirm the replacement. Inspect both versions as the patient. Cancel the replacement with a reason and refresh the patient's dashboard. Retired PDFs should show the retired status when downloaded again.
5. Book a visit with a different active doctor. Verify that prior prescriptions appear only after granting history access. Revoke access and check that the prior summaries disappear. Complete this second visit without prescribing.
6. Check with another patient and both administrator roles. Their credentials must not permit reading the first patient's prescription or downloading its PDF.

## Limitations

- At the end of Day 22, no retained hospital qualified for new associations. [Day 22.1](../day-22.1/REPORT.md) subsequently reconciled the nine local demonstration hospitals.

- For this local build, PDFBox embeds the local Arial fonts, with DejaVu Sans as a fallback when Arial is absent. PDF generation returns a generic failure if the installed fonts cannot safely encode the text. Complex-script shaping and multilingual support need separate validation.
- The downloadable PDF is a snapshot. Status changes are visible in the dashboard and newly generated copies. Existing downloaded copies cannot be recalled. Printing depends on the browser's PDF viewer and printer settings.
- Plans and history are loaded with the authorized timeline. Large histories may need pagination. Legacy consultations without a Day 22 issued plan do not acquire one on upgrade.
- Medicine entry is manual. The system checks required fields, bounds and allowed units. It performs no medicine lookup, dose recommendation, interaction screening or external verification. No integration with pharmacies, payments, external providers or public infrastructure is included.
- This is a private development build. It makes no claim of independent clinical validation, regulatory compliance, legal signing or production readiness.
