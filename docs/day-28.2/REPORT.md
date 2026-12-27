# Day 28.2 · Patient dashboard and smart queue

Verified 27 December 2026, Asia/Kolkata, in the original MADEASI V1.1 workspace at `C:\mediqueue`.

## Original application

The existing signed-in patient session in Edge showed two confirmed appointments for 28 December with different doctors at [My Appointments](http://localhost:5173/dashboard/patient#my-appointments). I inspected the rendered accessibility tree after reloading the backend. Both cards showed a token, a scheduled date and time, a progress list, Live Updates Connected, Not Started, Not Checked In, four Pending values, appointment-day guidance and separate travel and detail controls. I opened the first travel editor, verified the 15, 30, 45 and 60 minute choices and custom field, then closed it without saving.

All three services were left running on loopback. The frontend returned HTTP 200 on port 5173, Spring Boot reported UP on 8080 and FastAPI reported ok on 8000. An unauthenticated request for the personal snapshot through the frontend returned HTTP 401. The original launcher was used unchanged. Automatic startup, Task Scheduler, authentication and proxy configuration were left alone.

No migration was required. Day 28.2 uses the existing appointment travel field, queue policy settings, observations, alert claims and notification table. Original database checks were read-only. Counts before and after the restart were eight appointments, six patient profiles and two upcoming confirmed visits with two assigned tokens across two doctors. No QA rows were added to `mediqueue_db`. No existing records were deleted or rebooked. No workspace reset, checkout or clean was used.

## Changes patients will see

- Upcoming appointments appear before search and dashboard statistics. Cards identify the actual patient, doctor, specialty, hospital, booking, type and status. Expandable sections contain authorized identity details, reporting rules, hospital address and phone. Existing reschedule and cancellation rules remain in force.
- One blue and teal card handles future and live visits. Progress uses the backend visit stage. Patients ahead comes from the queue projection, which accounts for eligibility, priority, active consultations, arrival, skip state and session availability. The token is a label. Each card uses its appointment ID.
- Future visits keep their assigned token and show pending estimates. The server supplies clinic time and the next Asia/Kolkata midnight. The page reloads the snapshot at the boundary, on focus, when visible again and after reconnection. Transitioning to live tracking preserves the booking and its travel duration.
- The server selects patient guidance based on the visit, forecast, reporting rules and reminder thresholds. The estimated countdown runs locally from a server instant and snapshot timestamp. It resets with the forecast, stops at zero and disappears for paused, unreliable and non-waiting states.
- Arrival uses the forecast minus the configured hospital buffer. The earlier applicable hard late limit or no-show review caps the recommendation. Departure subtracts the patient's own travel duration. Missing travel stays unset. The editor accepts whole minutes from 0 through 1,440, or blank to clear, before arrival. Overdue guidance directs the patient to reception when appropriate.
- Notices include readable messages and icons with blue information, green confirmation, yellow approach, orange action and red interruption categories. Existing alert claims and change thresholds limit duplicate delivery. A separate completion notice to an authorized family booker contains no clinical summary.
- The authenticated STOMP dashboard subscription still signals a REST refresh. Connection state and the last successful update are shown per card. A lost connection retains the previous values with a warning. The visible-page fallback runs every 20 seconds. A fresh snapshot is required after reconnection. Request ordering, patient scope and authorization errors guard against stale results.

## Verification

See [test-results.txt](test-results.txt) for the captured summaries. Automated checks used two disposable schema-only PostgreSQL copies, mock email and a separate local QA backend on port 18138. Both copies were removed and the QA server was stopped after verification. Terminating that server ended its Maven run process with a termination message. The separate Maven test command succeeded.

| Check | Result |
|---|---|
| Spring Boot offline Maven tests, including integration tests | 225 passed, zero failures, errors or skips. Includes 17 queue projection tests. |
| Frontend Node tests | 70 passed, zero failures or skips |
| FastAPI unittest discovery | 5 passed |
| Frontend lint and production build | Both exited 0. Vite transformed 2,274 modules. |
| Reception API and Chrome | Passed concurrent slot and token allocation, staff and hospital isolation, verification, walk-ins, call, skip, late and no-show handling, departure and audit checks. |
| Doctor and family Chrome | Passed current patient assignment, completion, prescription and no-prescription flows, independent arrival, consent and family privacy. |
| Health records, follow-ups and laboratory | Passed record access, report verification, revisions, downloads, release, family permissions and follow-up booking and completion. |
| Queue Chrome and API | Passed future and same-day tracking, move replay, cancellation, policy edits, outage recovery, delay, six completed visits, midnight transition and logout. |

### Acceptance scenarios

| Scenario | Evidence |
|---|---|
| A · Morning booking | A fixed-clock Java projection covered 08:00 for an 11:00 appointment before clinic hours. Separate browser and API tests confirmed same-day booking, immediate token assignment, travel and updated recommendations. |
| B · Tomorrow and later | Tomorrow and seven days ahead had real QA tokens with pending estimates. Custom travel survived reload. A shortened server-clock boundary and a date change confined to the QA fixture exercised automatic rollover. The same token and 12-minute travel value remained. The later card stayed scheduled. |
| C · Delay | Changing the simulated visit duration and resuming the queue increased the wait and countdown, moved both travel recommendations and produced one significant-change notice. Pausing hid the countdown. |
| D · Reception | Patient self-check-in and status mutation were denied. Verified arrival activated the existing token. Concurrent Call Next requests assigned one patient. The patient and doctor views updated. The completed visit had one completion notice. |
| E · Family and multiple sessions | The booker received distinct patient identities and independent 15 and 45 minute journeys. An unrelated account could neither read the family position nor change travel. Additional checks used different doctors, matching token labels and independent dates. |
| F · Connection | The browser blocked the queue socket. The warning and timestamp remained visible. An authenticated REST refresh picked up a changed journey. Recovery established one dashboard subscription. Logout closed the socket and hid tracking. |
| G · Compatibility | The existing original visits rendered without rebooking. Destructive and operational scenarios ran exclusively on synthetic accounts. |
| H · Layout | Chrome verified no horizontal page overflow and that each closed scheduled and live card fit within a 960 pixel high viewport at widths of 390, 820 and 1366 pixels. Family booking also exercised the dashboard at 390 and 820 pixels. |

### Screenshots

All saved screenshots use synthetic accounts to keep original patient details out of the evidence.

[Same day](same-day.png) · [Future](future.png) · [Multiple appointments](multiple.png) · [Doctor delay](doctor-delay.png) · [Mobile dashboard](mobile-dashboard.png) · [Family confirmation](family-confirmation.png)

[Connection lost](connection-lost.png) · [REST fallback](fallback.png) · [Recovery](connection-recovery.png) · [Hospital policy](policy.png) · [Reception](reception.png)

| Width | Live | Scheduled |
|---|---|---|
| 390 | [Mobile](tracking-390.png) | [Mobile](scheduled-390.png) |
| 820 | [Tablet](tracking-820.png) | [Tablet](scheduled-820.png) |
| 1366 | [Desktop](tracking-1366.png) | [Desktop](scheduled-1366.png) |

## Files changed for Day 28.2

| Directory | Files |
|---|---|
| `backend/src/main/java/com/mediqueue/service` | `QueueBoard.java`, `QueueAlerts.java`, `Consultations.java` |
| `backend/src/main/java/com/mediqueue/controller` | `PatientEmergencyController.java` |
| `backend/src/test/java/com/mediqueue/service` | `QueueBoardTest.java` |
| `frontend/src/account` | `QueueCard.jsx`, `queue.js`, `usePatientCalendar.js` |
| `frontend/src/pages/dashboards` | `PatientDashboard.jsx` |
| `frontend/src/services` | `live.js` |
| `frontend/tests` | `queue.test.mjs`, `live.test.mjs` |
| `frontend/e2e` | `day281-queue.cjs`, `reception.cjs` |
| Documentation | [API_ENDPOINTS.md](../../API_ENDPOINTS.md), this report, test summaries and captures in `docs/day-28.2` |

## Limits and Day 29

The original account had future appointments only. The morning projection used a fixed clock and the overnight case was accelerated. No real patient arrival, delay or cancellation was induced. Device widths were emulated in Chrome. Forecasts depend on hospital configuration and session data. Traffic is patient-estimated. In-app alerts require an open website. External email delivery was not tested.

The verified booking and queue workflows provide a baseline for Day 29 planning. The existing `BookingGate` remains unchanged. Billing, mandatory payment, payment verification, QR codes and external messaging were not implemented or tested as part of this milestone.
