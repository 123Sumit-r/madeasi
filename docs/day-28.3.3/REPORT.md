# MADEASI V1.1 · Patient-friendly virtual queue

28 December 2026 · Local verification

Patients now see what to do next, whether reception has confirmed their arrival, and when the queue was last updated. A booking alone never shows a successful check-in. A first call triggers a short on-page announcement for patients who were waiting on the open dashboard. No email, SMS or background notification was added.

![Two appointments with the same token number, different patients, doctors, wait ranges and check-in states](family-desktop.png)

## Results

| Check | Observed result |
| --- | --- |
| Frontend unit tests | 82 passed, 0 failed, 0 skipped |
| Backend QueueBoardTest | 18 passed, 0 failures, errors or skips |
| Lint | npm run lint exited 0 |
| Accounts production build | npm run build exited 0. Minified entry bundle 491.01 kB, 144.24 kB gzip. |
| Browser presentation suite | 21 checks passed in headless Chrome with synthetic HTTP and live connection responses. Covered all 12 requested scenarios. |
| Integrated queue suite | 20 checks passed with the local Spring backend, isolated PostgreSQL, mock mail and Chrome. See [captured results and timings](integration-results.txt). |

The browser suites are separate from the unit test counts. The integrated run exercised actual token issuance, reception, doctor calls, pause and resume, clinical completion, travel edits, hospital policy changes, connection interruption, periodic refresh, recovery, cancellation and logout. Six simultaneous booking races produced six successful bookings and 54 expected conflicts. Clinic midnight was simulated.

## Patient scenarios

| Scenario | Verified behavior and screenshot |
| --- | --- |
| 1. Doctor has not started | [Before the first call](before-first-call.png) shows the confirmation, the on-page update reminder and no timer. A separate before-hours check verified the start-soon message. |
| 2. Doctor serving a patient | [Active queue](active-desktop.png) names the serving token separately from the patient's token and announces the first call. |
| 3. Paused | [Paused queue](paused-tablet.png) explains the interruption and hides the old serving token and estimate. |
| 4. Nobody ahead | [Zero ahead](checked-in-mobile.png) asks the patient to wait for a call. The 0–15 minute range came from the fixture, independently of the count. |
| 5. Estimate available | [Approximate wait](active-820.png) explains that the range can change. [Integrated delay](live-delay-390.png) shows the hospital's arrival deadline and adjusted forecast. |
| 6. Estimate unavailable | [Missing estimate](unavailable-tablet.png) and [elapsed estimate](updating-tablet.png) show no countdown. The suite also verified the calculation message. |
| 7. Awaiting check-in | [Reception instructions](active-390.png) explain what to do with a confirmed appointment. |
| 8. Checked in | [Arrival confirmed](checked-in-mobile.png) shows the hospital queue after verification. |
| 9. Called | [Your turn](called-mobile.png) directs the patient to the consultation room. [In consultation](consultation-mobile.png) shows the next stage. |
| 10. Completed | [Appointment history](completed-mobile.png) links to health records. The end of the clinic day has a separate message. |
| 11. Connection lost | [Connection warning](connection-lost.png) keeps the last update time and token, hides stale directions, counts and forecasts, and offers refresh. |
| 12. Multiple appointments | [Family dashboard](family-desktop.png) keeps visits separate by appointment ID. One position expired during testing while the other stayed current. |

Screenshots use only synthetic data. The presentation suite checked 1366, 820, 390 and [320 px](active-320.png) widths for overflow. The serving token stayed on one line at the three narrower widths. The integrated suite also checked live and scheduled card bounds at 1366, 820 and 390 px. These were browser viewports. Physical devices and assistive technologies were not tested.

## Accuracy and scope

- An empty serving token used to cover both the first visit and gaps between visits. The only backend change adds [consultationsStarted](../../API_ENDPOINTS.md) to queue views using the doctor-day rows already loaded. It adds no query or write. An older server without the flag gets neutral wording when the distinction is unknown.
- The dashboard uses the supplied range and patient count. It never subtracts token numbers or derives waiting minutes from the number ahead. A zero lower bound can appear in a valid range. A countdown requires a current, positive estimate and stops when that estimate expires.
- A failed refresh, an unconfirmed reconnection or a position aged 90 seconds hides time-sensitive guidance for that visit. Successful periodic refreshes are identified separately from live updates. Scheduled visits retain their date and travel controls without a live position.
- Token generation, queue calculations, hospital rules, clinical actions, booking, travel calculations, subscriptions, polling, authentication and startup settings were unchanged. The temporary QA server was stopped and its database removed. The original database was not used for testing.

## Reproduction

From the repository root in PowerShell, with the project's local dependencies, Playwright and Chrome available, run the following in a fresh shell. The production preview needs the accounts flag.

```powershell
Set-Location frontend
$env:VITE_ACCOUNTS = 'true'
$env:VITE_BETA = 'false'
$env:VITE_API_BASE_URL = '/api'
node --test tests/*.test.mjs
npm.cmd run lint
npm.cmd run build
$env:NODE_PATH = (Resolve-Path ../.verification-logs/qa/node_modules).Path
node e2e/patient-queue-language.cjs
Set-Location ../backend
mvn.cmd -o "-Dmaven.repo.local=C:\mediqueue\.m2\repository" "-Dtest=QueueBoardTest" test
```

The separate [integrated test](../../frontend/e2e/day281-queue.cjs) writes synthetic fixtures. It ran from an isolated working directory with a schema-only QA database, pgcrypto, a matching local backend on port 18144, mock mail and a preview on 5173. Its output directory was kept separate from previous milestone screenshots. The full backend and FastAPI suites were outside this run.
