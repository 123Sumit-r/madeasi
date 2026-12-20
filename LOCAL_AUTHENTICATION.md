# Original MADEASI authentication

From `C:\mediqueue` run `.\start-madeasi.cmd` to start or restart [MADEASI](http://localhost:5173) with Resend. This starts the original backend on loopback port 8080 against `mediqueue_db`, then checks or starts FastAPI and Vite. Keep these services private. Docker Beta on 18113 has separate users and settings.

## What changed

The original login already contained a conditional link. Vite had no development accounts setting, the backend lacked the accounts profile and the host database lacked the V1.1 tables. The existing mail origin allowlist accepted only beta ports. Enabling flags alone would have rejected ordinary registrations, since the beta generated a fictional profile and the original form tried a protected second request.

- Vite development uses `VITE_ACCOUNTS=true`, `VITE_BETA=false`, `VITE_API_BASE_URL=/api` and `VITE_PASSWORD_MINIMUM=8`. The proxy sends /api to 127.0.0.1:8080. Use localhost in the browser to match the link origin and tab session. Check for shell or .env.local overrides when changing environments.
- Spring profile `local` includes `accounts`. The original form supplies its existing MID, name, date of birth, gender and blood group. The server binds the profile to the new patient inside the same transaction. A duplicate ID rolls back the user. Verification mail is queued after commit. Beta retains synthetic-only inputs. Staff creation remains restricted to system administrators through the existing API.
- Registration, staff provisioning and reset enforce eight Unicode code points locally and a 72-byte UTF-8 ceiling. Production and beta have a floor of 15. Set `PASSWORD_MINIMUM` on Spring and `VITE_PASSWORD_MINIMUM` when building the frontend to the same stronger value up to 72. The offline list rejects common and known compromised choices and variants. It is finite. There is no external breach lookup. Password comparison and BCrypt use the original input. Existing passwords still work. No separate signed-in change-password form existed. The reset form handles password replacement.
- Pending patients can sign in and request verification. The backend blocks patient data and booking until confirmation. Administrative review is separate. The existing AccountLink handler removes fragments and queries from history, keeps the token in memory and handles a second link on the same route. Verification links last 24 hours. Recovery links last 15 minutes. New links revoke earlier ones. Successful reset invalidates previously issued password-bound sessions. Rate limits and generic request responses remain in force.
- The launcher checks the access-restricted dashboard key and the Windows-encrypted Gmail routing file under `.beta-private` on every start. Only the backend receives the Resend settings. The approved Gmail must match the local account. All six authentication messages use Resend. Login and logout do not change providers. Missing credentials or an invalid origin stop startup. Starting Spring directly without the required configuration fails closed.

## PowerShell startup

Use the Windows account that owns the private files. The installed Maven, Java, Node, frontend dependencies, AI virtual environment, PostgreSQL 17 on port 5432 and existing private DB_PASSWORD setting are required. Keep secrets out of command arguments and tracked files.

### Database upgrade

Migration 07 has already been applied here. For another original installation with the core schema and active appointment index, run once before starting the local backend.

```powershell
Set-Location C:\mediqueue
if (!$env:DB_PASSWORD) { throw 'Load the existing private database setting first' }
$env:PGPASSWORD = $env:DB_PASSWORD
try {
    & 'C:\Program Files\PostgreSQL\17\bin\psql.exe' -X -w -h 127.0.0.1 -U postgres -d mediqueue_db -v ON_ERROR_STOP=1 -f .\database\migrations\07_local_accounts.sql
    if ($LASTEXITCODE) { throw 'Migration failed' }
} finally {
    Remove-Item Env:PGPASSWORD -ErrorAction SilentlyContinue
}
```

The migration checks the database name, runs transactionally and adds password_reset_tokens, email_verification_tokens, account_events, indexes, email_verified_at, email_version and email-change invalidation. No user updates or implicit verification. The beta scripts 04 to 06 retain their own database and role guards. No downgrade or data deletion is required for an application rollback.

### Everyday use

Wait for `Local provider=resend paired=true scope=persistent` and the frontend readiness message. The launcher replaces only the original backend on 8080. A new ephemeral signing key may require signing in again. To check credentials and database access without sending mail run `.\verification\resend-original.ps1 -Action Check`.

Use [Forgot Password](http://localhost:5173/login) with the approved account. Open the newest Gmail message on this computer within 15 minutes and enter the password privately. Each new request invalidates earlier links. The account limit is four requests per 15 minutes. Look for the Password changed notice after a successful reset. Verification links last 24 hours. A generic request response does not confirm delivery. The ignored `.verification-logs/original-backend.log` records provider acceptance without the recipient or token.

The Resend test sender is limited to the approved inbox. Other recipients require a verified sender domain and a separately reviewed recipient policy.

### Explicit development only

For synthetic testing use `.\verification\resend-original.ps1 -Action StartMock` to discard messages or `-Action StartMailpit` for an existing local SMTP listener on port 1025. These actions replace the backend. Run `.\start-madeasi.cmd` to return to Resend.

## Historical integration results

| Check | Passed | Failed |
| --- | ---: | ---: |
| Backend standard suite | 148 | 0 |
| PostgreSQL account integration, beta | 5 | 0 |
| PostgreSQL account integration, original | 2 | 0 |
| React / Node | 14 | 0 |
| FastAPI | 5 | 0 |
| **Total** | **174** | **0** |

- Maven used `mvn.cmd -o "-Dmaven.repo.local=C:\mediqueue\.m2\repository" -B "-Dtest=*Test,*Tests,*IT" test` against disposable PostgreSQL only. The integration suites commit synthetic data. Provide the core schema and migration 07 plus the beta feedback scheduler fixture in the test instance. Never target the original or live beta database. Earlier offline packaging attempts lacked a cached JAR plugin. The test goal and Spring Boot startup succeeded. No release JAR or archive was rebuilt.
- React used `node --test tests/*.test.mjs`, `npm.cmd run lint` and `npm.cmd run build`. FastAPI used `.\.venv\Scripts\python.exe -m unittest discover -s tests -q` inside ai-service. All passed. A Unicode test fixture was corrected and a repository test now sorts newest first so that earlier synthetic rows cannot push its fixture off page one. The final run had no skipped tests.
- The original 5173 and 8080 processes used a fresh isolated PostgreSQL 17 test database for writes. The day8 Chrome harness in local accounts mode passed registration, duplicate email and phone, weak length, mismatch, visibility, saved profile, verification restrictions, all six Mailpit messages, replacement and replay rejection, eight-character reset, old session and password rejection, new login, persistence, logout, role restrictions and four dashboards. The PostgreSQL integration suite forced expiry and delivery failure. Browser checks covered search, booking, conflict, rescheduling, cancellation, queue updates, staff actions, live AI without fallback and 40 responsive layout checks. The temporary database was stopped after testing.
- The persistent host database was checked before and after migration. All seven original user rows including BCrypt hashes, four patients, three appointments and one hospital matched. All seven email timestamps remained unset. No original login was guessed, reset or used. The reconnected app passed read-only Chrome checks on the original homepage, registration, protected-route redirect, forgot link and missing-token rejection. Spring and AI health returned HTTP 200. Anonymous verification status returned 401 via the Vite proxy. All four V1.1 Docker services and local Mailpit were healthy.
- Remaining limits include manual login with an original owner's private credentials and any newly approved real delivery. Public exposure remains disabled. No personal Gmail settings or Resend credentials were changed.

## Files touched for this integration

- Configuration and database — `.env.example`, `frontend/.env.development`, `frontend/.env.example`, `frontend/vite.config.js`, `backend/src/main/resources/application{,-local,-accounts}.properties`, `database/migrations/07_local_accounts.sql`.
- Spring under `backend/src/main/java/com/mediqueue` — `account/{AccountMail,EmailVerification,PasswordPolicy,PasswordRecovery}.java`, `beta/SyntheticInput.java`, `dto/{RegisterRequest,UserCreateRequest}.java`, `email/EmailConfiguration.java`, `service/impl/{AuthServiceImpl,UserServiceImpl}.java`.
- React under `frontend/src` — `account/{PasswordInput,Recovery,Verification}.jsx`, `account/policy.js`, `context/AuthContext.jsx`, `services/authService.js`, `pages/{Login,Register}.jsx`. Existing App routes, AccountLink, proxy client and dashboard components are reused.
- Tests under `backend/src/test/java/com/mediqueue` — `account/{LocalAccountsIT,PasswordPolicyTest,PasswordRecoveryWorkflowTest,RecoveryTest,VerificationTest}.java`, `repository/CoreIdentityRepositoryIntegrationTest.java`, `service/AuthAndJwtServiceTest.java`. Frontend tests — `frontend/tests/recovery.test.mjs`, `frontend/e2e/{day8,local-accounts}.cjs`.
- Documentation — README, PROJECT_STATUS, REMAINING_TASKS, DATABASE_MIGRATION_GUIDE, PASSWORD_SECURITY_REPORT, RESEND_REAL_EMAIL_VERIFICATION_REPORT, FINAL_VERIFICATION_REPORT and this report.
