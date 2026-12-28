# Patient dashboard follow-up

28 December 2026 · Local verification with synthetic patients

The patient dashboard shows today's active queue first. Future visits show the token and an expandable **View Queue Tracking** control. A clinic-day change opens tracking automatically. The header contains the connection status, notifications and profile menu.

[Booking and search on tablet](booked.png) · [Multiple visits on desktop](multiple.png) · [Live queue on phone](tracking-390.png)

## Changes and checks

- The hospital registration preview needs an accounts-enabled build. The prior bundle omitted **Join MADEASI**. The test now locates the hospital input by its accessible label because a suggestion list changes its browser role. It verifies that the selected location survives the return from search.
- The queue test exercises collapsed future visits, the new time labels, header status, travel edits, cancellation and sign-out. A future test booking now avoids the simulated partial closure at every run time.
- **Copy Arrival Instructions** reports success only after the clipboard write succeeds. The copied message includes the appointment ID and the reminder to give reception the registered mobile number. The test simulates permission denial and success without writing to the system clipboard.
- Appointment, family and record links leave room for the sticky mobile header. The 320 px check verifies the final position after scrolling, notification controls and keyboard dismissal of the profile menu.
- Loading the doctor visit page on demand reduced the minified entry bundle from 507.95 kB to 488.83 kB. The Vite size warning cleared.

## Results

All 78 frontend unit tests passed. Lint and the accounts build passed. Five Chrome suites passed across the verification runs.

| Suite in frontend/e2e | Coverage |
| --- | --- |
| login-navigation.cjs | Keyboard and mobile navigation, six widths, email and phone routing with mocked API responses |
| hospital-applications.cjs | Registration, hospital approval, location search, doctor booking, saved travel time, suspension and reactivation |
| day281-queue.cjs | 20 checks including simultaneous bookings, two patient sessions, connection loss, polling, recovery, simulated midnight, completion and cancellation |
| family-booking.cjs | Family booking, clipboard feedback, mobile navigation, arrival, record access and consent withdrawal |
| day27-health-records-followup.cjs | Record tabs, prescription download, family isolation, reminders and follow-up booking |

The queue suite measured 211 requests. Six concurrent booking races each produced one success. The other 54 attempts returned the expected conflict. First-race p95 was 416.86 ms, above the provisional 300 ms target. Warmed races reached 272.19 ms p95.

The booking and queue checks ran before the final clipboard and scroll adjustments. Family booking and records passed on the final build. The four integrated suites used isolated PostgreSQL fixtures and mock mail. The temporary servers were stopped. No real delivery, deployment, original database changes or full backend test run was part of this follow-up.

## Rebuild the accounts preview

Run in a fresh PowerShell session from the repository root before running the browser suites. The preview reads the built files. Development environment settings alone do not configure that build.

```powershell
Set-Location frontend
$env:VITE_ACCOUNTS = 'true'
$env:VITE_BETA = 'false'
$env:VITE_API_BASE_URL = '/api'
npm.cmd run build
npm.cmd run lint
node --test tests/*.test.mjs
```
