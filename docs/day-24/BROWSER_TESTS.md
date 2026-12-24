# Day 24 acceptance harness

The scripts exercise the original local application in Chrome against an isolated PostgreSQL database. Keep the normal launcher stopped while running the preview on port 5173. Use Node 24 with Playwright and bcryptjs available to Node, Chrome, PostgreSQL 17 psql, the project dependencies and the backend's normal local credentials. Keep secrets outside the repository and shell history.

## Environment

Use a dedicated, schema-only copy of the local schema through migration 21 with pgcrypto and a name matching `madeasi_reception_qa_[0-9]+`. Verify that the local backend and psql point to the same copy. Both harnesses add fresh synthetic users and leave the visit history intact. Never run them against a database containing patient data. The scripts expect the local psql installation and a preconfigured DB_PASSWORD. Supply the QA database name in `RECEPTION_QA_DB`.

In a QA-only terminal at the repository root, configure the backend before startup.

```powershell
if ($env:RECEPTION_QA_DB -notmatch '^madeasi_reception_qa_[0-9]+$') { throw 'Choose the isolated QA database' }
$env:DB_URL = "jdbc:postgresql://127.0.0.1:5432/$env:RECEPTION_QA_DB"
$env:SERVER_ADDRESS = '127.0.0.1'
$env:SERVER_PORT = '18127'
$env:APP_BASE_URL = 'http://localhost:5173'
$env:SPRING_PROFILES_ACTIVE = 'local'
$env:EMAIL_PROVIDER = 'mock'
$env:EMAIL_DEVELOPMENT = 'true'
$env:EMAIL_DELIVERY_APPROVED = 'false'
$env:EMAIL_WORKFLOW = $null
$env:RESEND_API_KEY = $null
$env:ACCOUNTS_RECEPTIONIST_TEMPORARY_MINUTES = $null
Set-Location backend
mvn.cmd spring-boot:run
```

Use a second terminal from the repository root with the same QA database name. Each browser script owns an exclusive loopback preview and proxies HTTP and WebSocket requests to port 18127. Run one script at a time. Check each exit code and the printed results. Allow at least fourteen five-minute slots before close and run before 22:30 India time with several minutes elapsed since midnight.

```powershell
$env:VITE_ACCOUNTS = 'true'
npm.cmd --prefix frontend run build
$env:RECEPTION_BROWSER = $null
node.exe frontend/e2e/reception.cjs
$env:RECEPTION_BROWSER = '1'
node.exe frontend/e2e/reception.cjs
$env:DAY20_PROVIDER = 'mock'
$env:DAY20_PICTURES = 'docs/day-24/onboarding/'
$env:DAY21_PICTURES = 'docs/day-24/consultations/'
$env:DAY22_PICTURES = 'docs/day-24/prescriptions/'
node.exe frontend/e2e/doctor-applications.cjs
```

The last harness invokes `consultations.cjs` and `prescriptions.cjs`. It exercises the invitation throttle at the end. Start a fresh mock backend before repeating it, or wait for the existing limit to clear. It substitutes single-use verification values only for its own synthetic fixtures. The Riverleaf demo assertion applies only when the demo data exists. The optional Day 22.1 directory suite requires its separate nine-demo-site setup.

## Coverage and evidence

- The API run checks real PostgreSQL transactions, token allocation, role and hospital boundaries, clinical separation, consent, prescription delivery, policy decisions and private STOMP notifications.
- The reception browser run operates the admin and receptionist interfaces and the patient family selector. The doctor actions for that walk-in use authenticated API calls. It checks responsive overflow, the forced password change, online identity verification and PDF actions. Screenshots start after the temporary password is dismissed.
- The onboarding harness exercises System Admin, Hospital Admin, Patient and Doctor screens. It creates a receptionist for each hospital and performs check-in, calling and departure through the staff API. The doctor completes the consultation in Chrome. Patient history, print requests, revisions and consent checks run in the same scenario.
- See [reception](reception/), [onboarding](onboarding/), [consultations](consultations/) and [prescriptions](prescriptions/). All examples use synthetic records. Headless verification covers the viewer request and file output. A physical printer or actual patient delivery requires an on-site check.
