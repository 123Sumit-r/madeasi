# MADEASI V1.1 · Day 28.3 results

**27 December 2026 · Private local application**  
The original [patient dashboard](http://localhost:5173/dashboard/patient) was checked after a restart through the existing launcher. Two existing upcoming appointments with different doctors showed the complete scheduled cards, pending estimates, travel controls and refreshed live timestamps after a browser reload. Same-day and date rollover checks used isolated fixtures. No real patient screenshot was saved.

## Outcome

| Priority | Identified | Fixed | Still open |
|---|---:|---:|---:|
| Critical | 0 | 0 | 0 |
| High | 4 | 4 | 0 |
| Medium | 6 | 6 | 0 |
| Low | 1 | 0 | 1 |
| Total | 11 | 10 | 1 |

Three high-priority application fixes protect verified arrivals, restore lab and follow-up events to the patient feed and stop historical notifications from sending patients out on obsolete instructions. The fourth isolates the hospital registration test harness from the original database. Medium fixes protect clinical drafts, appointment actions, priority transitions and session recovery, clarify due follow-ups and reduce redundant queries. The open item is the 500.51 kB minified entry chunk warning.

[Audit by role and database recovery](AUDIT_REPORT.md) · [Findings and verification](FIXED_ISSUES.md) · [Security review](SECURITY_REVIEW.md) · [Performance](PERFORMANCE_REPORT.md) · [Test evidence](test-results.txt) · [Manual checklist](MANUAL_TESTING_CHECKLIST.md)

## Test results and boundaries

| Check | Result |
|---|---|
| Spring Boot | 226 passed, 0 errors, failures or skips. Offline Maven test with *Test, *Tests and *IT patterns using the local repository and a separate QA schema, including the test-required beta feedback table. |
| Frontend | 72 passed with node --test tests/*.test.mjs |
| FastAPI | 5 passed with python -m unittest discover -v |
| Automated total | **303 passed**, compared with the reported 300 baseline |
| Lint, build | npm run lint and npm run build exited 0. Vite transformed 2,274 modules in 1.46 s with the chunk warning above. |
| Browser and API | Ten selected runs exited 0 across audit checkpoints. These are separate from the 303. The final queue run covered 20 named checks plus six measurement groups. |
| Security | Tested denials and isolation passed, including unrelated patients, family consent, different hospitals, documents, release visibility, expiry, logout and protected snapshots. No certification implied. |
| Concurrency | 211 measured requests, 0 unexpected failures, 54 expected booking conflicts and 6 successful reservations. First race p95 451.93 ms, warmed races 178.68 ms, search 91.88 ms, patient snapshot 137.17 ms, check-in 100.90 ms and completion 87.18 ms. |
| Database | Original aggregate counts unchanged. No original payments or synthetic writes added. Recovery verified on synthetic data only. |
| Local services | Frontend localhost:5173 HTTP 200, Spring Boot 127.0.0.1:8080 UP, FastAPI 127.0.0.1:8000 ok, PostgreSQL original database responsive. Anonymous snapshot returned 401. QA backend stopped. |

### Acceptance evidence

The ten runs covered reception API, reception browser, current doctor examination, family booking, records and follow-up, laboratory, queue, doctor onboarding, hospital onboarding and login navigation. Together they covered registration and discovery through booking, token assignment, arrival, call, examination, completion, patient records, lab release and subsequent follow-up. The workflow was exercised across linked scenarios with multiple synthetic identities. The mock email fixture marked the new QA registration verified before login. Login navigation also used mocked routing responses. No external delivery test was performed.

Early harness runs exposed outdated login and doctor selectors, an unscoped hospital search assumption and a second booking for the same patient/time. Updated the selectors, scoped discovery and now assert the conflict followed by a successful different-date booking. A shared registration throttle also interrupted an early run. Separate QA contexts allowed verification with the rate limit intact. Selected successful output is in test-results.txt. The terminated QA development server's Maven run is separate from the successful Maven test job.

### Exclusions

The current doctor onboarding run used QA_ONBOARDING_ONLY=1. Its older clinical tail expects doctor-operated queue controls that have moved to reception. Current reception, checkup, prescription and lab flows were exercised separately. Legacy Day 8–10 account, profile, calendar and related optional eligibility or mail scenarios tied to separate Docker, PostgreSQL, Mailpit or older fixtures were not run in their original environments. Docker was unavailable. No beta deployment, live mail or historical performance stack was started. A provisioning-only browser fixture was excluded. This is not a claim that every historical harness ran.

Midnight was simulated in QA, with the same appointment token preserved. Device sleep, a physical overnight rollover, exact mid-request refresh timing, exhaustive assistive technology testing and sustained production-scale load remain unverified. The first burst exceeded the provisional latency target. The historical token exception is documented in AUDIT_REPORT.md.

## Privacy-safe screenshots

All images show synthetic fixtures in the isolated preview. No real chart, credential or authentication token is included.

- [Same-day desktop](tracking-1366.png) · [Same-day phone](tracking-390.png)
- [Upcoming desktop](scheduled-1366.png) · [Upcoming tablet](scheduled-820.png) · [Multiple visits](multiple.png)
- [Interrupted connection](connection-lost.png) · [REST fallback](fallback.png) · [Reconnected](connection-recovery.png) · [Delay](doctor-delay.png)
- [Doctor waiting view](doctor-waiting.png) · [Laboratory tablet](laboratory-tablet.png)

## Files changed during this audit

| Relative directory | Files |
|---|---|
| backend/src/main/java/com/mediqueue | controller/PatientEmergencyController.java, service/FollowUpService.java, service/impl/AppointmentServiceImpl.java |
| backend/src/test/java/com/mediqueue/service | FollowUpServiceTest.java |
| frontend/src/account | Consultation.jsx, queue.js, usePatientCalendar.js |
| frontend/src | context/AuthContext.jsx, pages/DoctorVisit.jsx, pages/dashboards/PatientDashboard.jsx, services/apiClient.js |
| frontend/tests | live.test.mjs, queue.test.mjs |
| frontend/e2e | day281-queue.cjs, day28-lab.cjs, doctor-applications.cjs, doctor-checkup-first.cjs, hospital-applications.cjs, login-navigation.cjs, reception.cjs |
| docs/day-28.3 | Six Markdown documents, test-results.txt and eleven PNGs |

The inventory covers edits made for this milestone. Git was unavailable for a repository-wide diff. Existing work was retained. No schema migration, launcher, scheduler, automatic startup, authentication configuration, FastAPI code or external integration was changed.

## Day 29 design readiness

The transaction boundary and fee source are identified. The application is ready for design review. Payment enforcement remains unimplemented and existing bookings keep their current behavior.

1. **Price at the selected site.** The doctor listing's consultation_fee is set through site administration/onboarding and surfaced through discovery. Resolve the site and price server-side for the actual patient, hospital, doctor, visit type and follow-up. Preserve explicit zero separately from an absent fee. Do not infer an emergency surcharge from priority alone.
2. **Reserve before confirmation.** A future short-lived hold should protect doctor-slot and patient-time uniqueness under the same calendar locks. Give it an expiry, booking intent, amount, currency and idempotency key. Recheck eligibility, suspension, closure and authorization on consumption. Keep remote requests outside database locks.
3. **Confirm exactly once.** AppointmentServiceImpl checks availability and conflicts inside the booking transaction. Its optional BookingGate.requireConfirmation hook sits before token issuance. A future verifier should match server-verified provider state or a validated free exemption to the hold, consume it atomically, then create the visit and token. Replays must resolve to the original booking. Never rely on a browser redirect alone. Keep booking owner distinct from patient identity.
4. **Handle expiry and cancellation.** Expire only eligible unpaid holds. Reconcile late successful payments, expired slots and failed confirmations. Record cancellation, emergency leave and rescheduling outcomes separately from an idempotent refund workflow. Preserve existing appointments and clinical history. Never backfill paid status.
5. **Obtain policy approval before enforcement.** Decide explicit free and missing fee handling, follow-up exemptions, hold duration, payment after expiry, transfers on rescheduling and refunds for each cancellation path. No policy was selected during this audit and no new priority rule was necessary.
