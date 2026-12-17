# MADEASI changelog

## V1.0.0-beta.1 · 17 December 2026 · Day 11

- Added separate local tester and QA Compose projects, generated keys, fictional provider schedules, patient onboarding and restricted simulation inputs.
- Added a beta-only feedback API, migration, five ratings, administrator review, duplicate prevention and expiry.
- Added loopback Nginx controls, an inactive invite-only tunnel template, verification scripts and [local results](DAY_11_COMPLETION_REPORT.md). The prepared V1.0.0 archive is unchanged.

## V1.0.0 local candidate · 17 December 2026 · Day 10

- Restricted public registration to patients. Staff creation uses the system administrator API. Tightened role linkage, access to patient history and audit queries, and consent scope and expiration checks.
- Reused the configured JWT parser and verified each signed token once per request. The filter checks current account status and matches the verified subject and expiration after the database lookup.
- Reduced authorization work on queue reads. Doctors must match the requested doctor and hospital in one ownership query. Hospital administrators still require ownership of the hospital. Availability continues to require authentication.
- Constrained Python runtime versions, updated container build inputs and moved Nginx to its unprivileged port. The host ports remain 5173 and 8080 on loopback.
- Added local load diagnostics, a sustained 25-user run, access checks, isolated restore and rollback rehearsals and a verified source package. See [Day 10](DAY_10_COMPLETION_REPORT.md).

## V1.0 release candidate · 17 December 2026 · Day 9

### Fixed

- Pointed Nginx at the production build so the SPA and deep links load without an internal redirect loop.
- Rejected fractional seconds on booking and rescheduling. A time such as `10:00:00.500` previously passed the half-hour check even though it represents the same displayed slot as 10:00.
- Derived the Compose JDBC database name from `POSTGRES_DB` when no override is supplied. Added the 127.0.0.1 UI origin to the example.

### Changed

- Bound published ports to loopback, added backend and frontend health checks and made PostgreSQL readiness wait for TCP. Restricted build contexts and added browser response headers.
- Added a separate application role for new Compose volumes. Existing volumes retain their current roles and require a deliberate migration. See [Docker verification](DOCKER_VERIFICATION_REPORT.md).
- Extended the four-role browser test to verify a local Compose project, exercise suspension and CORS, measure latency and compare database contents across a controlled restart.

## 16 December 2026 · Day 8

Fixed repeated hospital search, stale slot recovery, triage form and FastAPI payload issues, closed appointment controls and mobile overflow. Verified four roles locally with Vite. See [Day 8](DAY_8_COMPLETION_REPORT.md).

## 16 December 2026 · Day 7

Restored the development AI environment and changed the frontend API default to the relative proxy path. See [Day 7](DAY_7_COMPLETION_REPORT.md).
