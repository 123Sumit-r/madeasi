# Four-role local demonstration

Use [the isolated installation](INSTALLATION_GUIDE.md) and a fresh synthetic project. The default walkthrough runs Chrome headlessly. It submits normal login forms and uses random credentials kept in memory. Do not use an existing clinic database or share browser storage.

```powershell
node frontend/e2e/day8.cjs
```

The shared runner selects Day 10 from `E2E_PROJECT`. It refuses a populated database and validates the project, volume, database URL and published UI before provisioning. It inserts one temporary system administrator with BCrypt and a sample audit event, logs in normally, then provisions the two staff accounts via `POST /api/v1/users`. The patient uses public signup. No default passwords are packaged.

| Step | Show the audience | Evidence |
| --- | --- | --- |
| 1 | Register a synthetic patient. Reload after signing in and search for the test clinic. Choose a future visit. | [Patient](docs/screenshots/day-10/patient-1366.png) |
| 2 | A second session has stale availability. Confirm the conflict, select a new time, cancel and rebook the released time. | [Conflict](docs/screenshots/day-10/conflict-390.png) |
| 3 | Submit the built-in synthetic symptom example. Point out the live indicator and disclaimer. Do not enter personal data or use this as medical advice. | [Mobile patient](docs/screenshots/day-10/patient-390.png) |
| 4 | Hospital administrator changes availability, beds and a service. Review the dated queue. | [Hospital](docs/screenshots/day-10/hospital-1366.png) |
| 5 | Doctor marks a no-show, starts the other visit, opens the patient summary, closes the workspace and completes the visit. Reload patient and hospital views. | [Doctor](docs/screenshots/day-10/doctor-1366.png) |
| 6 | System administrator filters users and audit events, changes verification and temporarily deactivates the doctor. Show the read-only hospital registry. | [System](docs/screenshots/day-10/admin-1366.png) |

The script checks restricted routes, sign-out redirects and fixture cleanup. New captures go to `.verification-logs/<project>/screenshots/`. Use [the saved captures](docs/screenshots/day-10/) for a presentation without a running stack. For an interactive rehearsal, run the same script with the optional visible setting below. It executes and cleans up automatically. Wait for the final cleanup message before another run.

```powershell
$env:E2E_VISIBLE='1'
node frontend/e2e/day8.cjs
Remove-Item Env:E2E_VISIBLE
```

The clinic name retains the Day Eight fixture label to keep the original search regression comparable. No real provider call, diagnostic order, medical record submission or payment is part of this demonstration.

## If the live demo is interrupted

Use the saved screenshots in the order above. If only the AI service is unavailable, show the fallback indicator and verify that bookings still work. Avoid entering new data if the database or backend is unhealthy. Retain the interrupted project for inspection and use a fresh isolated project once the ports are free. For a database recovery exercise use the [restore procedure](BACKUP_RESTORE_GUIDE.md). The source ZIP includes no container images. Preload the stack before taking the workstation offline.
