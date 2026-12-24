# MADEASI Day 21 · Patient Medical History and Consultation Records

Verified 23 December 2026 · [Local application](http://localhost:5173) · [API](../../API_ENDPOINTS.md) · [Migration](../../DATABASE_MIGRATION_GUIDE.md)

## Scope and baseline

The existing React/Vite dashboards, Spring Boot local accounts services, PostgreSQL database and private WebSocket channels remain in use. The FastAPI service still handles preliminary triage and wait-time estimation. No AI output is copied to clinical fields. No prescription, external record integration or public deployment is included.

The immediately preceding Day 20 run passed 180 backend, 35 frontend and 5 AI tests. It also covered self-registration and invited doctors, matching-account email confirmation, the fresh Doctor / Admin login, saved onboarding steps, correction, approval and operational access. Day 18 discovery returns eligible listings. Day 19 requires hospital review. Day 20 requires an active association and separate professional approval. The test harness creates disposable approved facilities because none of the retained hospitals currently accepts new associations.

## Patient experience

Open **Medical History** in Patient Dashboard. The existing Health ID identifies the signed-in patient. Self-reported blood group, allergies, chronic conditions, medications, prior surgeries and family history are optional and editable through **Manage medical profile**. None affects booking. Doctors can see these current disclosures during an eligible consultation. Only the patient can edit them.

The timeline lists completed summaries across hospitals in reverse order. Search covers provider, hospital, specialty, diagnosis, treatment and correction text. Hospital, doctor, specialty and inclusive IST dates can be combined. Expand a summary to see recorded observations, optional measurements with units, assessment, recommendations and patient-facing notes. Corrections remain alongside the original. Empty histories and empty searches have separate messages.

## Consultation and integrity

| Display state | Existing appointment status | Permitted action |
| --- | --- | --- |
| Not started | BOOKED or WAITING today in IST | The assigned verified doctor can start or call next if the queue is running |
| In progress | IN_CONSULTATION | Save, close and resume, request history, review and finalize |
| Completed | COMPLETED | Patient can view the summary. The original active doctor can append a correction |

Cancelled, no-show and emergency-leave appointments cannot start. A current consultation must finish before the doctor starts another. The previous generic appointment status route cannot bypass clinical completion. Existing booking locks serialize changes to listings and visits. The service checks that the authenticated doctor, selected operational listing, approved application and appointment match. Hospital and patient IDs come from the booking. Changing the site header cannot authorize another doctor's visit.

**Save draft** stores the current revision on the server. **Review summary** saves a new revision. **Complete consultation** finalizes that exact version with a chief complaint, diagnosis and treatment summary. Measurements are optional numeric entries with server-side bounds and explicit units. Blood pressure requires two readings. These checks are input constraints, not diagnostic guidance. Clinical decisions remain with the doctor.

One transaction creates the existing health record with unique appointment ID, clears the draft, saves the summary and provider snapshot, updates the appointment, writes audit metadata and creates in-app notices. The existing after-commit listener sends only a refresh signal. Completion and summary availability share one notification. Next steps generate an additional generic notice. A rollback releases no completed record or queue event.

Final health records are insert-only in Hibernate. PostgreSQL blocks updates to final records, final session rows and amendments. The application exposes no clinical deletion operation. Privileged database deletion emits an audit entry. An amendment records the author account, displayed author, time, reason and correction. The original is retained. The latest amendment timestamp represents the latest correction. It does not replace structured values such as the original follow-up date.

## Sharing and access

- A patient can approve or withdraw access for the assigned doctor during an in-progress appointment. The doctor can request access once. The patient can decline. Decisions and requests create metadata and private in-app notices.
- A grant covers prior patient-visible summaries across hospitals, including corrections. It expires after one hour, on revocation or at visit closure, whichever comes first. The API checks the live appointment, current listing and grant on each read. Existing hospital-wide consents cannot authorize this endpoint. The visit grant cannot authorize older hospital-wide resources.
- The patient-facing projection excludes drafts and private clinical notes. In the local accounts app, the older raw health-record routes are closed. General patient profile endpoints are limited to the patient role with existing owner checks. Operational queues omit the complaint outside patient responses. Hospital administrators retain operational appointment access. System administrators can inspect audit metadata through the existing audit API. Neither role can read the new clinical chart or timeline.
- Access events use the existing audit log. They contain event names and identifiers. The timeline is not sent to notifications, JWT claims, public search, autocomplete or broadcast topics. Tests use the existing mock provider and substitute one-time token digests only for disposable test identities.

## Manual verification

1. Open [MADEASI](http://localhost:5173) in separate browser profiles for a patient and two approved doctors at different approved hospitals. Use synthetic accounts and records only. Follow the [hospital](../day-19/REPORT.md) and [doctor](../day-20/REPORT.md) setup if required. The normal launcher has a paired Resend mailbox. Use mock mode for automated checks.
2. As the patient, edit the optional medical profile, search for a hospital, choose an eligible doctor and book an available slot today. Check the live queue. A second booking for the same occupied slot must fail.
3. As the assigned doctor, select the matching working hospital. Click **Start Consultation** or **Call next**. Confirm patient identity and booking. Add synthetic observations, save a draft, reload and resume. Check that incomplete blood pressure entries fail and empty optional vitals are accepted.
4. Enter a synthetic diagnosis, treatment, patient-facing note and a distinct private note. Review the summary and confirm completion. Check the queue, patient notification, latest timeline entry and absence of the private note.
5. From the completed queue row, append a correction with a reason. Check that both the correction and original remain visible. Try the history filters and clear them.
6. Start a second visit at the other hospital. Request history access, approve it in the patient's Medical History, then open shared history. Withdraw access and check that the previous records disappear and a fresh history request is rejected. Confirm the second visit can finish without history access.
7. Verify that another patient, unassigned doctor and both administrator roles cannot read the chart. Inspect the System Admin audit metadata. Use synthetic data for all captures.

## Verification

| Regression | Result |
| --- | --- |
| Spring Boot · Maven offline | 184 passed, including four new clinical validation and privacy tests |
| React · Node test runner | 38 passed, including three new history, sharing and vital sign tests |
| FastAPI · unittest | 5 passed |
| Frontend lint and local accounts production build | Passed |
| Migration 16 on original PostgreSQL | Applied twice with no row replacement |
| Hospital onboarding and login navigation | Passed, including suspension, recovery and email/mobile routing |

Cleanup retained the original 47 users, 28 listings, 2 doctor drafts, 10 hospitals, 4 appointments and 2 notifications. No consultation sessions, amendments or final test records remained. Database removal audit metadata was retained.

The integrated [Chrome and API test](../../frontend/e2e/consultations.cjs) ran with the [Day 20 fixtures](../../frontend/e2e/doctor-applications.cjs). It exercised both registration paths, verification, approval, conflicts and double-booking, patient profile edits, search, same-day booking, live queue and two consultations at different facilities. Draft reload, stale writes, incomplete pressure readings, invalid measurements, markup, injected patient IDs, direct status changes, duplicate completion, closed appointment restrictions and amendment permissions were checked. Two summary entries appeared newest first. The suite checked search, provider filters, date boundaries and responsive widths of 390, 820 and 1280 pixels.

The suite confirmed isolation from another patient, another doctor, a mismatched listing and administrative roles. A suspended doctor could not amend. The second doctor saw the first summary only with consent. Revocation cleared it in the connected UI and denied the next API read. Moving the synthetic grant timestamps into the past also prevented access. The patient timeline and consented view excluded the private note. Notices persisted, the authorized audit response omitted clinical content and the final queue reflected completion.

During testing, Hibernate tried to update an inserted record during dirty checking. The database rejected the update and rolled back completion. Marking the JPA record immutable eliminated the extra write. The successful rerun retained the database protection.

### Synthetic screenshots

[Medical profile](profile.png) · [Doctor workspace](consultation.png) · [Mobile workspace](consultation-mobile.png) · [Review](review.png) · [Correction](amendment.png) · [Consent](consent.png) · [Desktop timeline](timeline.png) · [Tablet timeline](timeline-tablet.png) · [Mobile timeline](timeline-mobile.png)

## Changed files

| Area | Files |
| --- | --- |
| Database | New `database/migrations/16_local_consultations.sql` |
| New Spring classes under `backend/src/main/java/com/mediqueue/` | `controller/ConsultationController.java`, `dto/ClinicalNote.java`, `service/Consultations.java` |
| Updated Spring classes under the same root | `controller/AppointmentController.java`, `controller/PatientEmergencyController.java`, `controller/PatientProfileController.java`, `dto/AppointmentResponse.java`, `entity/HealthRecord.java`, `security/SecurityConfig.java`, `service/impl/AppointmentServiceImpl.java` |
| New React files under `frontend/src/account/` | `Consultation.jsx`, `MedicalHistory.jsx`, `medical.js` |
| Updated React files under `frontend/src/` | `account/PatientProfile.jsx`, `account/profile.js`, `pages/Register.jsx`, `pages/dashboards/PatientDashboard.jsx`, `pages/dashboards/DoctorDashboard.jsx`, `services/dashboardService.js` |
| New tests | `backend/src/test/java/com/mediqueue/dto/ClinicalNoteTest.java`, `frontend/tests/medical.test.mjs`, `frontend/e2e/consultations.cjs` |
| Updated test | `frontend/e2e/doctor-applications.cjs` |
| Documentation | `PROJECT_STATUS.md`, `API_ENDPOINTS.md`, `DATABASE_MIGRATION_GUIDE.md`, this report and captured PNGs |

## Limitations

- This local implementation has not undergone an independent security, privacy or clinical assessment. It makes no production-readiness or compliance claim. Privileged database operators still require appropriate access restrictions, encrypted backups and independent audit retention.
- Revocation blocks subsequent API reads. A refresh signal clears the open shared history on connected clients. Revocation cannot retrieve information a recipient has already seen or copied.
- Filtering runs in the browser over the authorized timeline. Large histories may eventually need server pagination. Only completed patient-visible summaries are shared. Private notes are retained for record integrity and have no general retrieval endpoint.
- The demo and unverified legacy listings cannot author clinical records. A verified doctor with an approved application and active association is required. No existing account is silently upgraded.
- The existing appointment and final record IDs provide references for future document, lab, reminder and prescription work.
