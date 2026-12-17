# MADEASI changelog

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
