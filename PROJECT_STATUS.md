# MADEASI / MediQueue V1.1 status

## Day 28.1 · Virtual queue and smart arrival · 27 December 2026

The original local app issues a virtual token on confirmation. Patients and authorized family bookers can follow today's queue, add travel time and see changing estimates. Hospital admins can configure arrival and alert rules under **Reception & queue**. Reception verifies the actual patient, activates the same token and calls the next available patient. The doctor continues to work in the existing checkup workspace.

[Migration 25](database/migrations/25_local_virtual_queue.sql) is applied to `mediqueue_db`. The five online patients and one walk-in passed the [acceptance journey](docs/day-28.1/REPORT.md), including a skipped patient returning late. The original app is running at [localhost:5173](http://localhost:5173). The [test report](TEST_REPORT.md) records a separate legacy login selector mismatch. Day 29 payment verification remains pending.

## Day 28 · Internal diagnostics and report-based follow-up · 26 December 2026

Hospital administrators can configure their laboratory, test availability and staff. Doctors can order multiple tests while completing a consultation. The independent laboratory workflow handles identity checks, sample collection or procedures, estimates, delay alerts, structured observations, protected attachments, verification, versioned release and urgent communication. My Health Records now has five tabs, including My Prescriptions and Lab Reports. Consent-checked family records and follow-up appointments retain the actual patient's Health ID.

Use [migration 24](database/migrations/24_local_laboratory.sql) and configure each laboratory through the hospital dashboard. See the [Day 28 report](docs/day-28/REPORT.md) for the verification results, setup, limitations and screenshots.

## Day 27.1 · Tabbed My Health Records, Independent My Prescriptions & Age Fix · 25 December 2026

Reorganized **My Health Records** (`MyHealthRecords.jsx`) into four responsive tabs (**Health Summary**, **Consultation History**, **My Prescriptions**, **Follow-up Appointments**) without adding top-level dashboard nav items, keeping **My Prescriptions** always accessible and independent (with `"No prescriptions available yet."` empty state, filters, revision/cancellation status, View Prescription, Download PDF, and Print), fixed misleading `0 yrs` age displays (`profile.js`, `Consultations.java`, `FamilyMemberService.java`, `Prescriptions.jsx`), and reused the tabbed interface for consent-protected family health records. See [Day 27.1 report](docs/day-27.1/REPORT.md).

Automated & E2E verification passed: **203** backend tests (`madeasi_maven_qa_271`), **52** frontend Node tests + lint (`0` warnings/errors on 89 files) + production build (2,264 modules), **5** FastAPI tests, plus Day 27.1 (`day27-health-records-followup.cjs`), Day 25 (`doctor-checkup-first.cjs`), and Day 26 (`family-booking.cjs`) live Chrome & WebSocket suites.

## Day 27 · Unified My Health Records, Follow-up Appointments & Reminders · 25 December 2026

Replaced the separate patient Medical History and My Prescriptions navigation items with unified **My Health Records** (`MyHealthRecords.jsx`, `GET /api/v1/consultations/mine`, `GET /api/v1/family-members/{linkId}/health-records`) displaying the Health Summary, Follow-up Recommendations, Consultation Records (with and without prescriptions), embedded Prescription viewers + PDF downloads, and search/hospital/doctor/date filters, while keeping family records strictly isolated by existing Day 26 consent rules. Extended the Doctor **Patient Checkup First** workspace (`Consultation.jsx`) with optional structured **Follow-up Recommendation** inputs (`No follow-up` / `Follow-up required (Yes)` with days-to-date sync and reason), pre-populated patient **Book Follow-up** flows (`DoctorVisit.jsx`, `FollowUpController.java`, alternate-doctor same-hospital fallback), persistent PostgreSQL-deduplicated follow-up reminders (`RECOMMENDED`, `BEFORE_3_DAYS`, `BEFORE_1_DAY`, `DUE_TODAY`, `OVERDUE` in `FollowUpService.java`), **Follow-up Visit** badges at reception & checkup room (`Previous Consultation #...`), and automatic follow-up completion upon visit sign-off. See [Day 27 report](docs/day-27/REPORT.md) and [Migration 23](DATABASE_MIGRATION_GUIDE.md).

Automated & E2E verification passed: **203** backend tests (`madeasi_maven_qa_27`), **51** frontend Node tests + lint (`0` warnings/errors on 89 files) + production build (2,264 modules), **5** FastAPI tests, plus Day 27 (`day27-health-records-followup.cjs`), Day 25 (`doctor-checkup-first.cjs`), and Day 26 (`family-booking.cjs`) live Chrome & WebSocket suites.

## Day 26 · Family members & dependent appointment booking · 25 December 2026

Patients can now manage **My Family Members** (`Mother`, `Father`, `Spouse`, `Son`, `Daughter`, `Brother`, `Sister`, `Other`) from their Patient Dashboard—either by creating a dependent identity without a login account or by linking an existing patient via Health ID + Date of Birth + Mobile + explicit approval. Booking a family appointment (`Myself` / `Family member`) creates the appointment for the actual patient while tracking the booking account separately, prevents double booking across accounts (`uq_active_patient_appointment_slot`), supports independent arrival lookup and check-in by reception (`POST /api/v1/reception/online-search`), routes the actual patient to the Doctor Checkup-First workspace via STOMP, saves clinical records and prescriptions strictly under the actual patient's identity, enforces explicit patient/guardian consent before any family medical record or prescription viewing, and preserves all medical history upon unlink. See [Day 26 report](docs/day-26/REPORT.md) and [Migration 22](DATABASE_MIGRATION_GUIDE.md).

Automated & E2E verification passed: **199** backend tests (`madeasi_maven_qa_26`), **50** frontend Node tests + lint + production build, **5** FastAPI tests, plus Day 26 (`family-booking.cjs`), Day 25 (`doctor-checkup-first.cjs`), and Day 24 (`reception.cjs`) live Chrome & WebSocket suites.

## Day 25 · Doctor dashboard patient checkup first · 24 December 2026

Redesigned the Doctor Portal around a live **Patient Checkup** workspace paired with a separate **Schedule & Settings** tab. When reception calls a patient via **Call next**, STOMP synchronization pushes `GET /api/v1/consultations/current` to display the assigned patient's name, age, Health ID, reason for visit, allergies, medical conditions, authorized history (on demand), clinical entry fields, optional prescription, and single-click **Complete Consultation**, which finalizes records, notifies reception, prevents duplicate completion, and returns the screen to a waiting state. Removed `Call next`, queue pause/resume (`POST /api/v1/reception/doctors/{doctor}/queue-paused`), and no-show controls from Doctor views.

## Day 24 · MADEASI V1.1 hospital acceptance · 24 December 2026

The original application now supports authorized family reuse, same-hospital duplicate review, in-person consent for accountless history and audited prescription handoff. Registration, calling and departure stay with reception. Only clinicians edit clinical content. Migration 21 committed twice in QA and twice on the original database, with unchanged original rows.

The local automated suites passed 194 backend, 49 frontend and 5 FastAPI tests. Synthetic Chrome and live API checks covered five roles, mixed queues, two hospital visits, identity separation and private PDF access. See the [report and limitations](docs/day-24/REPORT.md), [workflow and security guide](docs/day-24/WORKFLOW.md) and [browser tests](docs/day-24/BROWSER_TESTS.md). Temporary password expiry remains unset pending approval.

## Day 23 · Receptionist-controlled visits · 24 December 2026

The original local app now separates online booking, patient verification, queue entry, clinical completion and departure. Hospital Admins manage staff and optional policies. Migration 19 was present and 20 ran twice. The final suites passed 187 backend, 47 frontend and 5 AI tests, plus lint, build, isolated API and STOMP checks, and a Chrome workflow. See the [handoff, verification and limitations](docs/day-23/REPORT.md).

## Day 22.1 · Hospital eligibility restored · 23 December 2026

**9 of 10 hospitals now qualify for new doctor associations**, with three demonstration sites each in Noida, Delhi and Ghaziabad. The original directory predated hospital review, leaving application status and administrator confirmation unset. [Migration 18](database/migrations/18_local_hospital_eligibility.sql) centralizes the approval and active verified owner checks. The development-only import updated nine original demo sites and zero on replay. The non-demo hospital remains unapproved. All 28 original doctor listings and five appointments were preserved.

All **236 tests passed** (187 backend, 44 frontend, 5 AI), plus lint, production build and local browser/API checks for eligibility, admin isolation, both approval orders, booking, consultations, prescriptions and live updates. Restricted Resend was restored. See the [Day 22.1 report and screenshots](docs/day-22.1/REPORT.md).

## Day 22 · Digital prescriptions · 23 December 2026

The existing consultation now supports optional prescription drafts, preview, manual medicine entry and issue during completion. Patients can search their prescriptions and open authenticated A4 PDFs. Replacements and cancellations preserve earlier versions. Historical sharing follows the Day 21 visit and consent checks. [Migration 17](database/migrations/17_local_prescriptions.sql) ran twice.

All **234 tests passed** (187 backend, 42 frontend, 5 AI), plus lint, the accounts production build and mock-delivery browser suites for hospital approval, doctor onboarding, booking, consultation, consent, prescriptions and live updates. The [Day 22 report](docs/day-22/REPORT.md) contains screenshots, sample PDFs, security results, changed files and manual checks.

At the end of Day 22, the local database retained 47 users, 28 doctor listings, 2 doctor applications, 10 hospitals, 5 appointments and 3 notifications. One new booking and its notice were outside the test fixtures. No synthetic clinical records remained. The eligibility gap was addressed on Day 22.1.

## Day 21 · Consultation records and medical history · 23 December 2026

The original local dashboards now support clinical drafts, reviewed consultation completion, patient-visible summaries, visit-specific consent across hospitals and append-only corrections. Patient profiles include optional surgery and family history. [Migration 16](database/migrations/16_local_consultations.sql) ran twice. The existing Health ID, appointment, queue, notification and audit services remain in use.

All **227 regression tests** passed (184 backend, 38 frontend, 5 AI), along with lint, production build, role navigation and the hospital, doctor and consultation Chrome/API suites. Tests used mock delivery. Cleanup retained 47 users, 28 listings, 2 doctor drafts, 10 hospitals, 4 appointments and 2 notifications, with no synthetic clinical rows left. Privileged fixture deletion leaves audit metadata. See the [Day 21 report and screenshots](docs/day-21/REPORT.md).

## Doctor sign-in and resumable onboarding · 22 December 2026

Successful doctor email confirmation returns to Sign In with Doctor / Admin selected. A fresh authenticated lookup routes doctors to [onboarding](http://localhost:5173/doctor/onboarding) or the existing dashboard. [Migration 15](database/migrations/15_local_doctor_onboarding.sql) adds private, revision-checked progress to the existing application. Uploads occur at submission. Pending applicants can see both reviews and doctors can respond to correction requests.

All **220 tests** passed across the backend (180), frontend (35) and AI service (5). Lint and production build passed. Local Chrome checks covered both doctor registration paths, email verification, saved steps, restricted URLs and APIs, correction, both approval orders, login navigation, hospital review, booking, live patient tracking and password reset routing. Mock delivery and synthetic links kept email offline. Separate Resend input and file checks passed.

After cleanup, the original database retained 47 users, 28 doctor listings, 2 existing drafts, 10 hospitals and 4 appointments. No hospital met the approval criteria at that point. A self-registering doctor could save the professional profile and resume once a hospital was approved.

## V1.2 Day 20 · Doctor registration and verification · 22 December 2026

The [original local app](http://localhost:5173) supports [doctor registration](http://localhost:5173/register/doctor), hospital invitations, versioned private evidence, professional review, independent hospital approval, multiple site calendars and automatic patient discovery. Existing listings keep their eligibility. A new association requires a Day 19 approved hospital. The nine demo hospitals first became eligible on Day 22.1.

The baseline passed 209 tests. The final suite passed **217** (180 backend, 32 frontend, 5 AI), plus frontend lint, production build, Day 19 regression and Day 20 Chrome/API checks with mock delivery. Checked concurrent booking, cross-site schedules, suspension, existing visits, emergency leave, call next, live patient updates and consultation completion. After fixture cleanup PostgreSQL retained 45 users, 6 patients, 10 hospitals, 28 doctors and 4 appointments. No external authority verification or real mail testing was performed.

See the [Day 20 report and screenshots](docs/day-20/REPORT.md), [API changes](API_ENDPOINTS.md) and [migration 14](DATABASE_MIGRATION_GUIDE.md).

## V1.1 Day 19 · Hospital registration and approval · 21 December 2026

Implemented and verified on the [original local application](http://localhost:5173). Open **Sign In → Register Your Hospital** or [start an application](http://localhost:5173/register/hospital). The representative can save a draft, submit private evidence, verify their email, track the review and respond to corrections. **System Administration → Hospital Applications** supports filters, document downloads, review notes, history, approval, rejection, suspension, open-visit handling and reactivation.

Approval activates the original hospital dashboard, both Day 18 search paths and autocomplete. Hospitals without eligible doctors show booking as unavailable. Suspension prevents new bookings while retaining appointments. No changes were made to external discovery, Google Maps, payments or Day 20 doctor onboarding.

Migration 13 ran twice. All nine demo hospitals, 27 demo doctors and four original appointments remain. The 202-test baseline passed before changes. The final suite passed 175 backend, 29 frontend and 5 AI tests, plus lint, build and the separate local Chrome/API workflow through appointment confirmation. Synthetic fixtures were removed. Tests used mock email with a synthetic verification token. The normal restricted Resend launcher was restored. Only the configured mailbox can receive Resend messages. Use the optional local inbox for other synthetic addresses.

See the [Day 19 report, limitations and manual test instructions](docs/day-19/REPORT.md), [API reference](API_ENDPOINTS.md), [migration guide](DATABASE_MIGRATION_GUIDE.md), [registration](docs/day-19/registration.png), [review](docs/day-19/review.png) and [booking](docs/day-19/booked.png).

## V1.1 · Patient dashboard and dual hospital discovery · 21 December 2026

Open the [original application](http://localhost:5173) and sign in as a patient. Use **Find Hospital by Location** with `Sector 18` or **Find Hospital by Name** with `Riverleaf` and optional location `Noida`. Both lead to **View Hospital → View Profile → Book Appointment → Confirm Appointment → My Appointments**. Today's queue updates through the existing Day 17 connection. The local dashboard shows upcoming visits and a separate history. The duplicate booking form is gone.

Migration 12 and the local seed are installed. The directory lists nine explicitly labeled demo hospitals and 27 demo doctors across Noida, Delhi and Ghaziabad. Replaying the seed preserved the IDs and counts. Temporary verification accounts and appointments were removed. Use synthetic details for demo visits.

Verified both hospital paths, direct mobile booking, queue movement, concurrent booking protection, inactive registrations, emergency notices, cancellation and rescheduling. Backend 171/171, frontend 26/26 and AI 5/5 passed. Lint and build passed. See the [verification report and full roster](docs/day-16-refinement/REPORT.md), [desktop before](docs/day-16-refinement/before-1440.png) and [after](docs/day-16-refinement/after-1440.png), [doctor calendar](docs/day-16-refinement/doctor-calendar.png) and [patient calendar](docs/day-16-refinement/doctor-profile.png).

## V1.1 Day 17 · Live updates · 21 December 2026

Open [the original app](http://localhost:5173) in separate browser sessions. Sign in as a patient and a doctor. The header shows **Live updates** when connected. Choose **Patient Dashboard → Find doctors & hospitals → Doctors → View Profile** to view the calendar. Use **Book Appointment** to book an open slot for today. For a position change, book a second patient with the same doctor today. Open **Doctor Dashboard → OPD Consultation Queue → Call next**. The first visit enters consultation and the next waiting position advances in **My Appointments**. **Pause queue** stops new consultation starts for today without closing bookings. **Resume queue** enables calls again.

Keep the remaining patient's dashboard and filtered search open in two tabs. Use **Doctor Dashboard → Emergency Leave → Preview affected appointments → Confirm emergency leave**. The patient can choose **My Appointments → Reschedule Appointment → Choose slot → Save Slot** or cancel. Use **Withdraw leave → Confirm withdrawal** to restore unchanged reservations. The hospital owner's **Appointments Overview** also refreshes. For a fallback check, block only the live socket, leave REST available and keep the tab visible. Unblock it to check automatic synchronization.

See [live subscriptions](API_ENDPOINTS.md) and [migration 11](DATABASE_MIGRATION_GUIDE.md). The embedded Spring STOMP broker sends only a four-byte `sync` body after commit. It reuses JWT authentication, the appointment lifecycle, existing booking locks and emergency notifications. The React client shares one connection per signed-in tab and refreshes authorized REST data without replacing form state. The launcher now retains an encrypted local signing key for restart recovery when no JWT secret is configured. Resend settings, startup registration and Docker Beta are unchanged.

Focused verification on the actual original app used synthetic Chrome sessions for two queued patients, a third patient, a doctor and a hospital administrator. At 375, 390 and 1366 pixels the tested pages fit the viewport. Queue joins, pause/resume, call, completion, emergency leave, withdrawal, rescheduling, availability changes, cancellation, notification persistence after sign-out and concurrent booking (201/409) passed. During leave a direct booking returned 400. An unrelated patient received no private event. Invalid authentication and disallowed subscriptions were rejected, and an unlisted origin returned 403.

From the originating browser request to the receiving WebSocket frame and then visible DOM, the waiting position took 45/306 ms, the called patient 44/389 ms, the emergency dashboard alert 63/445 ms and filtered search 67/447 ms. Each measured view received one signal. These are individual local observations, not load-test percentiles.

With the socket interrupted, the existing 20-second fallback made two search requests in 42 idle seconds. A matching connected tab made zero during the same window. Heartbeats and change-triggered reads are separate. The disconnected view picked up a changed status through polling. Reconnection and an actual backend restart restored subscriptions and synchronized state without signing in again. The first launch replacing the former ephemeral key invalidates earlier sessions. During backend downtime REST is also unavailable, so changes appear once the service returns.

Focused tests passed for 21 backend and 9 frontend cases, lint and the local frontend build. Temporary accounts and records were removed. No real email or SMS was sent. No Day 17 blockers remain. Day 18 was not started.

## V1.1 Day 16 · Doctor and hospital search · 21 December 2026

Sign in as a patient and open **Patient Dashboard → Find doctors & hospitals** or [Search](http://localhost:5173/search). Choose **Doctors** or **Hospitals**, enter a partial name or other search term and select **Search**. Use **Filters → Apply filters** to combine criteria. **View Hospital** expands the hospital card. **Find Doctors** limits the doctor list to that hospital. **Clear all filters** removes that restriction too.

**View Profile** opens the existing professional profile and patient calendar. **Back to search results** returns to the previously applied filters, sort and page. **Book Appointment** opens the selected availability date or the next available day. Select an open time, check the visit type, then choose **Confirm Appointment**. The visit appears under **My Appointments**. Times use IST. Search refreshes on focus and every 20 seconds while visible.

The local patient-only endpoints `GET /api/v1/search/doctors` and `GET /api/v1/search/hospitals` use parameterized PostgreSQL queries. The default page has six results, with a maximum of 24. Ordinary sorts page in SQL. Date filtering and earliest-slot ordering run on the server with the Day 15 calendar before slicing results. The service batches reservations and emergency periods for up to 128 doctors at once and fetches photos only for the returned page. No migration or new index was added.

The directory lists active hospitals and doctors with active accounts. Location matches stored city, address, state and pincode. Hospital icons stand in for missing photos. Facility listings use available services and recorded emergency or ICU availability at verified hospitals. There is no independent facility verification field. Ratings require stored feedback linked to a matching completed appointment. No ratings were present in the original installation.

Focused checks passed for 17 backend tests, 7 Node tests, lint and the local Vite build. On the original localhost:5173 application, Chrome verified 375, 820 and 1366 pixel layouts, both tabs, empty results, combined filters, pagination, profile navigation, calendar selection and dashboard booking. Temporary fixtures included 9 doctors, 21 hospitals and 2 patients. Authentication, role restrictions, private fields, date filters, partial leave, full leave, withdrawal, fully booked status and a simultaneous booking race (201 and 409) passed. Full emergency leave appeared after 20 seconds. Temporary records were removed. No email or SMS was sent.

Ten warm local requests through the Vite proxy with nine matching doctor candidates, a date filter and earliest sorting had a median of 212 ms and ranged from 52 to 2,449 ms. These are small-fixture observations. Large-directory performance remains unmeasured. No Day 16 blockers remain.

## V1.1 Day 15.2 · Emergency leave · 20 December 2026

On the [Doctor Dashboard](http://localhost:5173/dashboard/doctor), select **Emergency Leave**, a date and either a full day or start and end times in IST. Enter an optional private reason, then **Preview affected appointments** and **Confirm emergency leave**. A changed appointment list requires a new preview. **Withdraw leave** restores only reservations that still need action. The private reason stays out of response bodies and patient messages.

The [Patient Dashboard](http://localhost:5173/dashboard/patient) refreshes on focus and every 20 seconds while visible. Follow **Review appointment** to **My Appointments**, then **Reschedule Appointment** or **Cancel Appointment**. Rescheduling opens the next available date. The in-app notification remains in **Notifications** after the visit changes.

[Migration 10](database/migrations/10_local_emergency_leave.sql) ran on the original Windows installation. All 19 existing tables matched before and after. Affected BOOKED and WAITING visits retain their IDs, payment links and reserved slots under `EMERGENCY_LEAVE`. A partial closure affects any timed visit overlapping the period. Full days also include unscheduled waiting visits. In-progress and closed visits stay unchanged. The existing doctor lock serializes bookings and leave changes. Leave, prior status, original slot and in-app delivery records commit together.

Focused verification passed for 22 backend tests, 4 frontend tests, lint and the local production build. Chrome exercised the original localhost:5173 application at 1366 and 375 pixels with two synthetic doctors and two synthetic patients. The dashboard showed an alert automatically after 19 seconds. A 20:05–20:40 closure affected the 20:00 visit, blocked 20:20 and left 21:00 unchanged. The patient moved to 20:40. Withdrawal preserved the move. A separate full-day check covered cancellation, restoration and duplicate-slot rejection. Ownership, duplicate notifications, reason privacy and notice persistence across sign-out, sign-in and backend restart passed. Temporary records were removed. No email or SMS was sent. No outstanding Day 15.2 blockers.

## V1.1 Day 15 · Original Windows app · 20 December 2026

### Patient availability

On the [patient dashboard](http://localhost:5173/dashboard/patient), open **Book Outpatient Appointment**, select a hospital and choose a doctor card. The card and profile show today's status. The seven-day calendar uses green for available, red for leave, orange for fully booked and grey for holidays or unavailable days. Choose a date or **Next available**, pick an open time and select **Confirm Appointment**. Times are in IST. The calendar refreshes on focus, every 20 seconds while visible and with **Refresh Slots**.

The patient-only `GET /api/v1/doctors/hospital/{hospitalId}/calendar` accepts optional `doctorId` and `date` parameters. It reuses Day 15 schedules and appointment occupancy. Patients receive open times, consultation hours and daily status. Private schedule details and other patients' records stay out of the response.

Chrome verification on the original localhost:5173 app used temporary synthetic accounts. The doctor selected **Profile & availability → Edit schedule → Override date → Leave → Save schedule**. The patient saw the change without signing in again and booked 09:00 the next day. A second patient saw 09:20 as the next opening. A conflicting leave edit failed, and two concurrent booking attempts yielded one 201 and one 409. Synthetic records were removed afterward.

| View | Desktop | Mobile |
| --- | --- | --- |
| Doctor | [Leave](docs/day-15/doctor-leave.png) · [Week](docs/day-15/doctor-week.png) | [Day](docs/day-15/doctor-mobile.png) |
| Patient | [Leave](docs/day-15/patient-leave.png) · [Next available](docs/day-15/patient-next.png) | [Calendar](docs/day-15/patient-mobile.png) |

### Doctor profile and schedule

Doctors can open **Profile & availability** from the doctor dashboard or [Profile](http://localhost:5173/profile). Edit the biography, spoken languages, consultation fee and photo. The registered name, specialization, qualifications, medical registration, experience, department, hospital and emergency fee remain under administrative control. Completion counts the first five registered fields, hospital, consultation fee, biography, languages and photo equally. Zero fees and zero years count. Patients see professional details when choosing a doctor.

The day and week calendar uses India Standard Time. **Edit schedule** sets visit types, working days, hours, visit length (5–240 minutes) and breaks. One date override replaces that day's weekly hours. Select holiday, leave or custom hours, or restore weekly hours to remove it. Existing doctors start with daily 09:00–17:00 hours and 30-minute visits. Queue estimates stay separate.

The local Spring API adds GET and PUT on `/api/v1/doctors/me/profile`, GET on `/me/calendar?start=YYYY-MM-DD&days=1` (or 7) and PUT on `/me/schedule` under the same doctors prefix. The authenticated patient route is `GET /api/v1/doctors/{id}/profile`. Existing appointment routes use the saved schedule. Patient bookings require a future slot. Staff retain walk-ins. Booking and schedule changes lock the same doctor row. Conflicting edits return 409 and leave confirmed visits intact.

[Migration 09](database/migrations/09_local_doctor_calendar.sql) was applied locally. All 18 prior tables matched before and after. Focused verification passed for 18 backend tests (including concurrent PostgreSQL booking), 7 Node tests and the [doctor and patient browser workflow](frontend/e2e/doctor-calendar.cjs) at 1366 and 375 pixels. The Day 14 patient browser regression also passed. Browser checks use synthetic accounts, a mock email backend on 18084 and disposable PostgreSQL on 15439. The original local launcher retained persistent Resend. No real email was sent.

## V1.1 Day 14 · Original Windows app · 20 December 2026

Verified patients can open **Manage profile** on the patient dashboard or use [Profile](http://localhost:5173/profile). Edit personal, contact, emergency and medical details, then save or cancel. Photo changes are saved with the form. JPEG and PNG uploads are limited to 1 MB, 4096 pixels per side and 12 megapixels. The backend stores a JPEG thumbnail in PostgreSQL. There is no public image URL.

Completion counts name, birth date, gender, registered email, phone, address and the three emergency fields. Partial profiles can be saved. Medical notes, blood group and photos are optional. Age is calculated from the birth date. The registered email and MADEASI Health ID are read-only.

The local `GET` and `PUT` routes at `/api/v1/patients/me/profile` resolve the signed-in patient and reuse the patient service. [Migration 08](database/migrations/08_local_patient_profile.sql) adds only the relationship, current medications and photo. All original user and patient rows matched after migration. The [existing launcher](start-madeasi.cmd) keeps persistent Resend. No real email was sent during Day 14.

Focused checks passed for the patient controller and JWT service (11), profile logic (3), and the [isolated browser and API workflow](frontend/e2e/patient-profile.cjs). The workflow uses synthetic patients, a mock backend on 18084 and disposable PostgreSQL on 15439. It covers access denial, invalid data, completion, editing, photo changes, persistence and sign-in at 1366 and 375 pixels. Never point it at the original database or Beta.

## Historical supervised Resend check | 18 December 2026

[Local authentication](LOCAL_AUTHENTICATION.md) runs on the original React (`http://localhost:5173`), Spring Boot (`127.0.0.1:8080`, profiles `local,accounts`), PostgreSQL (`mediqueue_db`), and FastAPI (`127.0.0.1:8000`). Supervised Resend delivery is now enabled cleanly for `local` + `accounts` via [the local launcher](verification/resend-original.ps1) reusing `.beta-private` credentials without altering the independent V1.1 Docker Beta (`127.0.0.1:18113`):
- Links target `http://localhost:5173` (rejecting Docker Beta port `18113` in `local` mode); local minimum password length remains `8` characters (`PasswordPolicy` + `policy.js`); Mailpit (`1025`/`8025`) remains optional and `mock` remains the default for automated regression tests.
- **Automated Regression Suite Verified:** **175 / 175 passed** (`156` Maven tests including unit, controller, security, Resend, and disposable PostgreSQL integration suites + `14` React/Node tests + `5` FastAPI tests), plus `oxlint` (`0` warnings/errors), Vite production build, and `14` PowerShell Resend credential checks.
- **Live Send Status (`127.0.0.1:8080`):** Armed in `scope=day13` (`Day13 provider=resend supervised=true paired=true scope=day13`) with **0** live emails sent, awaiting explicit user approval before triggering real Gmail deliveries through `http://localhost:5173`.

## Original application | 18 December 2026 (Mailpit Baseline)

[Local authentication](LOCAL_AUTHENTICATION.md) passed on the original React and Spring application. The desktop app uses localhost:5173, Spring on loopback port 8080, local PostgreSQL and FastAPI. Migration 07 preserved all original records and passwords checked. The 174 automated tests passed, plus the four-role Chrome workflow and 40 layout checks. Mailpit captured all six email types. Docker beta remains independent. The following Day 13 notes are historical.

**Day 13 in progress · 18 December 2026.** The [local V1.1 app](http://127.0.0.1:18113) uses supervised Resend with the owner's dashboard key. The owner confirmed Gmail receipt of the password reset, initial verification and replacement verification messages. The first reset expired unused. [Live authentication results](RESEND_REAL_EMAIL_VERIFICATION_REPORT.md) track each outstanding action separately. [165 tests passed](docs/email-integration/dashboard-regression.json). Development has four healthy services and Mailpit is optional. Wider delivery, public access and subsequent days remain on hold.

### Earlier checkpoints

**18 December 2026 · V1.1 mail update** — [Resend integration](RESEND_SETUP_GUIDE.md) is implemented and tested with mocked HTTP. All six transactional messages were checked against local Mailpit. [149 automated cases and four-role browser verification passed](DAY_13_COMPLETION_REPORT.md). Real delivery requires configuration and approval.

**18 December 2026 · V1.1 development** — Password recovery and explicit email verification run in separate local accounts projects. See [Day 12](DAY_12_COMPLETION_REPORT.md), [Day 13](DAY_13_COMPLETION_REPORT.md) and [security limits](AUTHENTICATION_SECURITY_REPORT.md). The existing Day 11 beta continues independently. Public access and external mail remain on hold.

**17 December 2026 · Day 11** — The separate [V1.0.0-beta.1 candidate](DAY_11_COMPLETION_REPORT.md) runs locally on loopback. Verification covered 118 automated tests, 40 viewport checks and 7,355 requests with zero errors. The [security review](BETA_SECURITY_REPORT.md) and owner approval gates apply before any external session. No public URL exists.

## Preserved Day 10 status

**17 December 2026 · Day 10 · Target 15 January 2027**

**Local release candidate for a synthetic demonstration. Production sign-off remains open.** See the [Day 10 report](DAY_10_COMPLETION_REPORT.md) for the optimized build, verification and release limits.

| Area | Status |
| --- | --- |
| Regression | [112/112](TEST_REPORT.md) passed, including 103 backend, 4 frontend and 5 AI tests. Lint and frontend build passed. |
| Browser | Patient, doctor, hospital administrator and system administrator workflows passed in Chrome. 40 layout checks and 21 masked screenshots. |
| Data integrity | Concurrent booking protection, stale conflict, cancellation and reuse, plus persistence across a four-service restart verified locally. |
| Release risk | The [latency investigation](PERFORMANCE_TEST_REPORT.md) found host timing variability. Staff onboarding, cross-hospital access, production operations and external providers still need review. |

[Day 10 results](DAY_10_COMPLETION_REPORT.md) · [Final verdict](FINAL_VERIFICATION_REPORT.md) · [Open work](REMAINING_TASKS.md) · [Changelog](CHANGELOG.md)

<details>
<summary>Historical Day 8 snapshot</summary>

# MADEASI / MediQueue V1.0 status

**16 December 2026 · Day 8 · Target date 15 January 2027**

**Local demonstration flows passed. Container verification is blocked.** The four dashboards, database-backed API and FastAPI integration ran together on loopback with disposable accounts. The [Day 8 report](DAY_8_COMPLETION_REPORT.md) lists the exact workflows, evidence and changes.

| Area | What was verified |
| --- | --- |
| Spring Boot and PostgreSQL 17.11 | Fresh schema plus migration, JWT identity, 401 and 403 handling, four-role API flows, concurrent booking protection |
| React | Lint, production build, 4 Node tests, authenticated browser workflows for patient, doctor, hospital admin and system admin |
| AI service | 5 FastAPI tests and a live patient assessment with no fallback |
| Responsive layout | 40 checks across five viewports including a long account address, forms, navigation, dashboard lists and booking errors |
| Final automated regression | 101 backend + 4 frontend + 5 AI = 110 passing, plus one separate four-role browser scenario |

The hospital dashboard supports capacity, doctor availability, service management and dated appointment review. The system dashboard supports user controls, registry review, summary counts and audit filtering. Hospital queue editing and system-level hospital editing are absent from those views.

**Release limits.** Docker and Compose are unavailable here. Provider-backed payments and notifications, webhooks, TLS, secret management, backup recovery and operational monitoring still require validation. Clinical validation is outside this engineering assessment.

[Verification details](FINAL_VERIFICATION_REPORT.md) · [Test results](TEST_REPORT.md) · [Day 9 checklist](REMAINING_TASKS.md) · [Day 7 history](DAY_7_COMPLETION_REPORT.md)

<details>
<summary>Archived Day 7 snapshot from before these checks</summary>

# MADEASI / MediQueue — Project Status Report

**Last Updated:** 2026-12-16  
**Target Deadline:** 15 January 2027  
**Overall Readiness:** Local frontend, backend, PostgreSQL, and AI service verification is active. Core automated regression and unauthenticated rendered-browser checks pass; authenticated role walkthroughs and responsive evidence remain in progress.

## Day 7 Progress (2026-12-16)

- Restored the FastAPI virtual environment after its Python 3.12 base interpreter was removed from the machine. The replacement is an isolated Python 3.13 environment created from the locally installed pgAdmin Python distribution.
- FastAPI health and critical-symptom assessment endpoints are live on `127.0.0.1:8000`; all 5 AI tests pass.
- A real synthetic-patient Spring Boot `POST /api/v1/ai-triage/assess` request reached FastAPI successfully (`aiServiceAvailable=true`, `fallbackUsed=false`) and returned the required safety disclaimer.
- Fixed a browser-blocking CORS integration defect: the frontend now uses the existing relative `/api` proxy by default rather than hardcoding `localhost:8080`.
- Rendered-browser checks confirm the home page, protected-route redirect, required login-field validation, and backend-generated invalid-login response.
- Fresh regression: frontend lint/build/4 tests, backend 99 tests, and AI 5 tests all pass.

Authenticated PATIENT, DOCTOR, HOSPITAL_ADMIN, and SYSTEM_ADMIN browser workflows, responsive evidence, screenshots, and Compose runtime verification are not yet complete. See `DAY_7_COMPLETION_REPORT.md` for the exact boundary.

## Completed Verification

- PostgreSQL 17.11 authenticated successfully from Spring Boot using the configured environment secret.
- Hibernate schema validation (`ddl-auto=validate`) passed against `mediqueue_db`.
- All 8 existing database integration tests passed.
- The requested 97-test backend suite passed; the final expanded regression suite passed 99/99.
- Applied `database/migrations/02_active_appointment_slot_index.sql` to the existing local database. It now contains `uq_active_doctor_appointment_slot`.
- A real concurrent booking test proved that one of two simultaneous active-slot requests is rejected by PostgreSQL and only one appointment persists.
- A real HTTP E2E test against random-port Tomcat and PostgreSQL passed for PATIENT, DOCTOR, HOSPITAL_ADMIN, and SYSTEM_ADMIN.

## Delivered Safeguards

- `ConcurrentAppointmentBookingIntegrationTest` checks the active-slot index exists and verifies its behavior under concurrent transactions.
- `AuthenticatedRoleE2EIntegrationTest` covers authenticated registration/login/JWT identity and role-authorized patient, hospital, doctor, and system-administration flows.
- Verification-created records are removed after each live test.

## Remaining Environment Work

1. Run Compose and a rendered browser walkthrough when Docker and a browser automation environment are available.
2. Configure real payment, notification, and production TLS integrations before production deployment.
3. Keep applying `database/migrations/02_active_appointment_slot_index.sql` to any existing database created before 2026-12-16; fresh Compose volumes already receive it during initialization.

See `FINAL_VERIFICATION_REPORT.md` and `TEST_REPORT.md` for exact results.

</details>

</details>
