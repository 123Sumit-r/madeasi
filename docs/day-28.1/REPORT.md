# MADEASI V1.1 · Virtual queue and smart arrival

27 December 2026 · [Original local application](http://localhost:5173) · Day 28.1 acceptance passed

## Follow-up · Scheduled cards for future appointments

The patient dashboard now uses the same queue card for today's visits and confirmed future appointments. Scheduled cards show the real token, clinic date and time, “Not Started” for the serving token and pending fields for estimates. Patients can save or clear travel minutes in advance. Hospital arrival guidance appears separately. The existing arrival buffer is the available hospital instruction. It does not create a forecast from the booked slot.

The patient snapshot includes only authorized future plans in `scheduled`. Today's `positions` and reception eligibility are unchanged. The client refreshes at the next Asia/Kolkata midnight supplied by the server and on return to a hidden tab. It matches by appointment ID, so the card retains its token and travel minutes when it becomes live. No migration was needed.

**Original app verification.** In the signed-in Edge session at [My Appointments](http://localhost:5173/dashboard/patient#my-appointments), two existing bookings with different doctors for 28 December showed separate scheduled cards. Both had their assigned token, date, live connection, pending estimates and travel control. Verification was read-only. No real visits were created or edited. There were no same-day appointments in that database during the check.

**Isolated verification.** The [updated test results](scheduled/test-results.txt) show 222 Maven, 65 Node and 5 FastAPI tests passed. Lint, the production build, the six-visit queue journey, reception, doctor, family, records and lab regressions also passed. The queue test confirmed new bookings for today, tomorrow and a week later, persisted travel across reload, authorization, separate doctors, WebSocket recovery and position updates. It simulated midnight by shortening the client timer and moving only the isolated fixture date. The live data came from the backend. A separate projection test checks immediately before and at the clinic day boundary.

The following screenshots use QA records for privacy. Both card types passed the viewport and horizontal overflow checks.

| Viewport | Same day | Future |
|---|---|---|
| Desktop · 1366 px | [Live](scheduled/tracking-1366.png) | [Scheduled](scheduled/scheduled-1366.png) |
| Tablet · 820 px | [Live](scheduled/tracking-820.png) | [Scheduled](scheduled/scheduled-820.png) |
| Mobile · 390 px | [Live](scheduled/tracking-390.png) | [Scheduled](scheduled/scheduled-390.png) |

## From booking to consultation

1. Book an available time for yourself or an authorized family member. Confirmation creates a virtual token for the actual patient. The hospital, doctor and IST service date define the queue. Tomorrow’s booking has a token and stays outside today’s live positions.
2. Open **Patient Portal → My Appointments**. The visit card shows the provider, hospital, date, time, appointment ID, token, serving token, estimated patients ahead, wait range, consultation estimate, arrival status, queue status and last update. The connection label distinguishes live messages, periodic updates and a stale snapshot.
3. In **Hospital Administration → Reception & queue → Queue settings**, the hospital can set an arrival buffer and reminder thresholds. Recommended arrival equals estimated consultation minus the buffer. An optional patient travel duration subtracts a further interval for departure. No location permission is needed. Blank buffers leave arrival and departure unset.
4. At reception, search the appointment and match the registered phone and actual patient. Confirm identity and record the required review for a late arrival. Check-in activates the existing number. Only authorized reception staff can record physical presence. Verified walk-ins receive an available appointment and enter the same queue.
5. **Call next** selects a verified waiting patient during open hours. The doctor dashboard automatically opens that patient’s checkup. Clinical completion saves the record and any prescription, diagnostic requests and follow-up in the existing transaction. Reception sees the completed consultation and confirms departure before calling another patient.

## How positions and waiting times work

The [queue projection](../../backend/src/main/java/com/mediqueue/service/QueueBoard.java) uses the effective doctor schedule. The clinic setting supplies a default duration for a doctor without a schedule. Otherwise the existing application schedule defaults apply.

- Consider up to 20 completed consultations from the last 90 days for that doctor. Discard durations under two minutes or over three hours. With at least five samples, clamp the middle sorted value to half through twice the configured duration and average it with that duration. With fewer samples, use the configured duration.
- Begin with the remaining time of the called or active visit. A call without a start reserves one duration. Elapsed consultation time reduces the remainder down to one minute. The currently serving patient is displayed separately from those waiting ahead.
- Process staff-authorized priority first. Respect late reinsertion, the hospital’s walk-in rule, slot time and creation order. Numbers identify visits. A checked-in patient can be called early when the clinic is open and earlier patients have yet to arrive. Estimates remain anchored to booked times.
- The remote forecast includes verified bookings and expected arrivals through their check-in grace period. The active forecast counts verified waiting patients only. A missed slot can stop contributing to the estimate without changing the appointment. Skips, cancellations, no-shows, emergency leave and completed visits add no waiting time.
- Fit each projected visit after its appointment time or the prior projected finish, whichever is later. Move a visit past any overlapping break or partial emergency closure. A paused queue, unavailable doctor or insufficient clinic time leaves timing unavailable. The displayed range runs from the estimated wait rounded up in minutes to that wait plus half a consultation, at least one extra minute. This is a planning range, not a statistical confidence interval.

## Arrival review and reminders

Check-in grace limits when reception may skip an absent patient. A temporary skip preserves the appointment and token. Restoring it still requires identity verification. Separate late-arrival grace and allow-late rules determine whether staff can accept the patient or must request rescheduling. ORIGINAL_SLOT resumes slot order. AFTER_WAITING puts the reviewed patient behind existing bookings without letting later registrations continually displace them. Walk-ins can use available slots, follow online patients first or be closed.

Unconfigured policies permit staff review. No timer automatically cancels bookings or creates no-shows. A no-show requires a reason and the applicable cutoff. The hospital can hold or release that slot. A move resets arrival and skip information, preserves the old history and allocates a destination token. Repeating the same confirmed move is idempotent.

The [alert service](../../backend/src/main/java/com/mediqueue/service/QueueAlerts.java) evaluates changes before commit and refreshes active queues about once per minute. Confirmation includes the virtual token. The closest configured count and minute thresholds, arrival and departure reminders, check-in prompts, delay, skip, no-show and cancellation messages use persistent event claims per issuance. Availability transitions use stored observations. Significant changes compare the predicted start to the saved baseline and are limited to one per 15-minute time bucket per issuance. Emergency leave and withdrawal use the existing emergency notices. In-app history remains available to the patient and booking account. Optional mail uses the existing post-commit delivery service.

## Data and access

The original Day 28 source, migration 24 and all ten laboratory tables were present before work. The existing partial queue implementation and sequential [migration 25](../../database/migrations/25_local_virtual_queue.sql) were extended in place. The [migration guide](../../DATABASE_MIGRATION_GUIDE.md) covers the changes and verification query.

- Doctor and visit locks serialize confirmations, moves, activation, Call Next and clinical transitions. Unique daily number and label indexes and reserved doctor and patient slots protect concurrent writes. The allocator checks both live numbers and retired history.
- The token history records actual patient, Health ID, provider, service slot, issuance, appointment and queue state, check-in, policy and available actor and review information. This history is internal. Travel duration is optional. No change was made to medical consent.
- Authenticated STOMP sends a refresh signal after commit. Patient responses expose their own or booked visits and a serving label without the unrelated patient’s identity. Reception is scoped to the active staff hospital. Reconnect renews subscriptions and reloads current data. Disconnected visible tabs use a 20-second REST fallback.
- Date and report recommendations receive a token only when booked. Lab processing, release, verification and clinical access remain independent. [BookingGate](../../backend/src/main/java/com/mediqueue/service/BookingGate.java) is the future transaction hook before online confirmation. Day 29 must implement reservation and verified fee handling, including server-authorized free visits. Day 28.1 performs no payment or automatic check-in.

## Initial Day 28.1 test evidence

Tests ran with synthetic data, PostgreSQL 17 schema-only databases, mock mail and local Chrome. [Recorded results](test-results.txt) include class and frontend test counts. The three automated suites passed 287 tests in total.

| Suite | Outcome |
|---|---|
| Maven offline, default tests plus AccountEmailIT and LocalAccountsIT | 220 passed in 52 classes, including 12 queue projection tests |
| Node frontend | 62 passed |
| FastAPI unittest | 5 passed |
| Frontend lint and accounts production build | Clean, 2,274 modules transformed |
| [Reception API and Chrome](../../frontend/e2e/reception.cjs) | Passed concurrent requests, foreign hospital denial and socket isolation, manual and configured policies, responsive walk-in, PDF handoff and departure |
| [Doctor](../../frontend/e2e/doctor-checkup-first.cjs) and [family](../../frontend/e2e/family-booking.cjs) | Passed automatic assignment, independent verification, consent, withdrawal and medical isolation |
| [Health records](../../frontend/e2e/day27-health-records-followup.cjs) and [laboratory](../../frontend/e2e/day28-lab.cjs) | Passed prescription and report access, verification, release, date-based and report-based booking and dual-account queue access |
| [Virtual queue](../../frontend/e2e/day281-queue.cjs) | Passed the six-visit scenario twice. The final run also changed the arrival buffer from 15 to 18 minutes and back through the policy workflow. The open patient tab received the updated recommendation. |

### Six-visit acceptance

Five online patients A through E received distinct tokens and one personal remote position each. A second, future queue stayed separate. The test rejected unauthorized travel updates, patient check-in and consultation before assignment. A concurrent pair of Call Next requests produced one assignment. The doctor screen opened automatically. The patient tab reconnected with a single dashboard subscription. A pause suppressed estimates. The test simulated slower visits and verified a longer estimate after resume, plus approach, departure and significant-change notices without repeated delivery.

Reception verified A, B and D. C stayed absent, was skipped, restored for review and skipped again. D proceeded. C arrived late and kept the original token behind E. A new accountless walk-in joined before D finished. The observed consultation order was **A → B → D → E → C → walk-in**. Each had one distinct token in history, one call and one completed clinical session. Duplicate completion was rejected. Further checks covered no-show cutoff, delay and arrival reminders, audited review, rescheduling, cancellation, emergency leave and withdrawal. Database checks found no duplicate daily tokens, duplicate sessions or payment rows.

To repeat, use a disposable schema-only database named `madeasi_reception_qa_<digits>`, pgcrypto and migration 25. Point the local mock-mail backend and `RECEPTION_QA_DB` at that same copy, set `QA_BACKEND_PORT`, build with accounts enabled and make Playwright and Chrome available. Run the queue harness from a separate evidence directory with the IPv4 preview port 5173 free. Allow enough remaining clinic time for the future slots and simulated slower visits. Slot and schedule changes used to simulate time passing occur only in the disposable fixtures.

### Responsive evidence

The browser asserted no horizontal document overflow and checked the entire queue card was inside the viewport. All captures use synthetic records.

[Desktop patient view](tracking-1366.png) · [Tablet patient view](tracking-820.png) · [Mobile patient view](tracking-390.png) · [Reception](reception.png) · [Admin policy](policy.png)

![Patient dashboard at 1366 pixels](tracking-1366.png)

<img src="tracking-820.png" width="520" alt="Tablet queue and next-day booking"> <img src="tracking-390.png" width="260" alt="Mobile live queue with arrival and departure">

![Reception managing an absent patient](reception.png)

## Local verification and limitations

Migration 25 preserved existing numbers and generated no extra history on repeated QA application. In the original database, all seven appointments present at migration retained their IDs, patient, provider, slot, status and physical arrival fields. One upcoming booking received its missing token. The original launcher restarted the backend with the existing provider configuration. The frontend returned 200, backend health reported UP, FastAPI reported ok and the unauthenticated patient snapshot returned 401. Only the two QA databases created for this run were removed.

No real email was sent by QA. Mobile push and payment verification are unavailable. Forecasts cannot predict actual examination length, traffic or an unscheduled interruption. The family browser suite logged a proxy socket reset after its final passing assertion. An extra legacy login-navigation test timed out on its outdated exact staff tab name. A disposable copy using the current label passed every routing check. The original test and login UI were left unchanged. Historical Docker, Mailpit and separate-cluster provisioning harnesses were outside the local queue acceptance run.

See [API details](../../API_ENDPOINTS.md) and [remaining work](../../REMAINING_TASKS.md).
