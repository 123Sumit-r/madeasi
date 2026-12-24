# MADEASI Day 22.1 · Hospital eligibility and doctor association

23 December 2026 · [Original local application](http://localhost:5173) · [API](../../API_ENDPOINTS.md) · [Database guide](../../DATABASE_MIGRATION_GUIDE.md)

## Diagnosis

The Day 18 directory was intact. The original seed supplied nine active demonstration hospitals and 27 demo doctor listings. It intentionally disabled their login passwords. Migration 13 introduced hospital applications and kept previously provisioned facilities at a null application status. No registration review, email confirmation, supporting documents or registered departments were backfilled. The Day 20 association query correctly required active, verified, approved facilities. It returned zero rows. Patient search could still show the old directory through the separate legacy listing rule. The initial empty selector came from those stored states.

A second issue was that the old association query checked hospital flags without rechecking the administrator's current role, email confirmation and account activity. The browser could also add a stale saved option back into its list. Both issues are fixed. The original directory seed remains unchanged.

## Retained data

| Location | Hospital IDs | Hospitals | Original demo doctors | Eligible before | Eligible after |
| --- | --- | ---: | ---: | ---: | ---: |
| Noida | 86, 87, 88 | 3 | 9 | 0 | 3 |
| Delhi | 89, 90, 91 | 3 | 9 | 0 | 3 |
| Ghaziabad | 92, 93, 94 | 3 | 9 | 0 | 3 |
| Test City | 25 | 1 | 0 | 0 | 0 |
| **Total** | | **10** | **27** | **0** | **9** |

In each of the first three cities the original demonstration hospitals are Riverleaf Hospital, Orchid Family Clinic and Meadow Care Hospital, respectively, in the ID order above. Each has its own active Hospital Admin and three original demo doctors. The tenth hospital is a non-demo legacy record with its own active Hospital Admin and one doctor. It was left unchanged.

| Check | Before | After |
| --- | ---: | ---: |
| Active / inactive hospitals | 10 / 0 | 10 / 0 |
| Approved / unclassified | 0 / 10 | 9 demo / 1 |
| Draft, pending, under review, corrections, rejected or suspended | 0 | 0 |
| Distinct active Hospital Admin owners | 10 | 10 |
| Email-confirmed administrator accounts | 0 | 9 simulated |
| Hospital verification flag set | 0 | 9 demo |
| Doctor listings | 28 | 28 |

The verified identity is the account of the authorized representative. The hospital's public reception address is separate. Synthetic confirmation is a fixture value. No email was delivered to a reserved demo domain. The remaining legacy account has no confirmation timestamp. No non-demo hospital was approved.

## Changes

- [Migration 18](../../database/migrations/18_local_hospital_eligibility.sql) defines the shared eligibility policy and updates the operational listing view. It changes no stored application statuses. The existing legacy exception preserves existing listings and cannot authorize new associations.
- The [standalone importer](../../verification/LocalDemoHospitals.java) and [Windows launcher](../../verification/local-demo-hospitals.ps1) reconcile the nine original facilities in place. They run outside the app and require explicit opt-in, Windows, the original checkout, the local accounts profile, loopback PostgreSQL and this development cluster's identifier. The importer checks seed identities, original owner accounts and original doctor listings. It skips classified rows and rolls back on identity mismatch. The first run reconciled nine rows and the replay changed zero.
- Each demo site has three available department records, three clearly labelled PDF placeholders, import history and a synthetic audit event. These placeholders are not credentials. The importer supplies a labelled demonstration state without attributing a review to a real person. It does not change doctor credentials or grant professional approval. Windows protects the individual demo admin credentials under the local user's profile. No shared password or login bypass was introduced.
- Updated Spring files under `backend/src/main/java/com/mediqueue/` include `service/DoctorApplications.java`, `controller/DoctorApplicationController.java`, `service/DiscoveryService.java` and `account/EmailVerification.java`. Existing doctor, owner and patient routes use the shared database policy. Doctor search and booking still require the appropriate active association, approved professional application, confirmed email and availability for newly registered doctors.
- Updated `frontend/src/account/DoctorApplications.jsx` and `doctorApplication.js`. The directory comes from the authenticated API. Both the initial application and additional association form support location, name, locality, address and PIN searches. The selected card includes address, departments, type and hours. An unavailable saved choice returns to selection. Invitations remain bound to the inviting hospital.
- Updated `frontend/tests/doctorApplication.test.mjs`, `frontend/e2e/doctor-applications.cjs` and `frontend/e2e/prescriptions.cjs`. Added [hospital eligibility checks](../../frontend/e2e/hospital-eligibility.cjs). Day 22 samples remain separate from rerun artifacts. Updated `PROJECT_STATUS.md`, `DATABASE_MIGRATION_GUIDE.md`, `API_ENDPOINTS.md` and this report.
- The [Day 22 limitation](../day-22/REPORT.md#limitations) now links to this resolution.

## Verification

| Regression suite | Day 22 baseline | Day 22.1 passed |
| --- | ---: | ---: |
| Spring Boot / Maven | 187 | 187 |
| Frontend / Node | 42 | 44 |
| AI service / Python | 5 | 5 |
| **Total** | **234** | **236** |

All counted tests passed. Frontend lint and the accounts production build also passed. The separate browser and live API checks below are additional to those counts.

1. **Retained sites.** All nine original Hospital Admin identities signed in through local JWT authentication, had verified owner status and could open their own doctor rosters. A different hospital's roster returned 403. All nine sites appeared through the doctor directory and patient search APIs. A new synthetic applicant selected a retained Noida hospital, saved the step and resumed the same selection after reload.
2. **Search and authorization.** Chrome exercised Noida, Delhi and Ghaziabad, name search, a no-match result and responsive layouts. Direct draft writes were denied for the unapproved legacy hospital and for a disposable suspended hospital. Removing the test owner's confirmation, disabling the account or assigning the wrong role each excluded the hospital and blocked a direct draft save. Restoring the owner restored eligibility. A patient could not call the doctor-only selector.
3. **Registration to booking.** Separate disposable facilities exercised the complete write workflow. The run covered invited and self-registered doctors, verified sign-in, draft resume, documents, independent reviews in either order, changes requested, resubmission, rejection and suspension. The owning Hospital Admin saw the association request and a foreign admin could not approve it. One approval alone did not enable booking. After both reviews and availability configuration, the new doctor appeared in the correct hospital. A patient found that hospital, opened the doctor profile and confirmed a booking. A concurrent request for an occupied slot was rejected.
4. **Continuity.** Hospital registration, pending exclusion, correction, approval, suspension, reactivation and retention passed. The integrated run also passed live queue synchronization, consultation completion with and without prescribing, consent withdrawal and expiry, history isolation, authenticated PDF download, prescription revisions, cancellation, notifications and audit metadata checks.
5. **Replay and cleanup.** Migration 18 ran twice. The standalone tool changed nine sites on its first run and zero on replay. A simulated production profile was rejected before connecting. All five pre-existing appointments remained. The final database contained 47 users, 6 patient profiles, 28 doctors, 2 doctor applications, 10 hospitals and 3 notifications. There were zero consultation sessions, health records, amendments or prescription versions before and after testing. Synthetic fixture cleanup retained audit metadata.

All delivery-dependent tests used mock mode. No real messages were sent. The normal launcher restored restricted Resend. The original React, Spring and FastAPI services are local only.

## Screenshots

- [Retained Noida selection](retained-noida.png) · [Delhi](selection-delhi.png) · [Ghaziabad](selection-ghaziabad.png)
- [Mobile name search](selection-mobile.png) · [Tablet](selection-tablet.png) · [No matching hospitals](empty.png)
- [Hospital Admin association review](association-review.png) · [Noida during the integrated test](selection-noida.png)

The integrated test temporarily added two approved facilities in Noida. Its screenshot shows five choices. The retained-directory screenshot was taken after cleanup and shows three.

## How to check locally

1. Open **Join MADEASI** and **Register as Doctor**. Verify the account and sign in through **Doctor / Admin**. After saving the professional profile, choose a city, search for a facility, inspect the departments, set the schedule and save. Use synthetic information only for demo applications.
2. Submit the required evidence. Check that the applicant sees pending status. Use separate administrator sessions for professional review and **Doctors Management → Approve association** at the selected hospital. Confirm that booking remains unavailable until both approvals and a valid schedule exist.
3. Sign in as a patient and check the selected hospital's doctor list and available slots. For automated reruns use only local mock delivery. Set `DAY221_CHECKS` to include directory tests in the existing doctor harness. Use `DAY221_DIRECTORY_ONLY` in a separate clean mock run for the retained-site draft check.

## Limitations

The nine approvals are local demonstrations. They carry no real-world verification. The remaining legacy hospital needs independent verification before accepting new associations. Existing demo doctors remain demonstration listings without newly granted professional credentials. The encrypted admin profiles are bound to the Windows account and machine used for setup. Preserve them privately. The importer skips existing applications and never rotates a password on replay. Directory filtering currently loads the full eligible directory, which is appropriate for this local dataset. No public deployment or Day 23 work was performed.
