# MADEASI / MediQueue — Test Verification Report

**Updated:** 2026-12-16  
**Scope:** Local backend, live PostgreSQL integration, concurrency, and authenticated API E2E.

## Current Results

| Suite / check | Result | Count / evidence |
| --- | --- | --- |
| Existing backend suite | PASS | 97/97; 0 failures, errors, or skips. |
| Final backend suite | PASS | 99/99; includes the original 97 tests plus two new live verification tests. |
| PostgreSQL integration suites | PASS | 8/8 across five suites: application context, auth/RBAC, core identity, clinical queue, and governance/notification persistence. |
| Hibernate schema validation | PASS | Live contexts connected to PostgreSQL 17.11 and completed `ddl-auto=validate`. |
| Migration validation | PASS | `uq_active_doctor_appointment_slot` was absent initially, applied from the idempotent migration, and then confirmed by the concurrency integration test. |
| Concurrent booking | PASS | Two simultaneous same-slot service transactions yielded exactly one committed appointment and one PostgreSQL `23505` unique-constraint rejection. |
| Four-role authenticated API E2E | PASS | PATIENT, DOCTOR, HOSPITAL_ADMIN, and SYSTEM_ADMIN authenticated with JWTs against real random-port Tomcat + PostgreSQL and completed role-authorized flows. |

## Commands Used

```powershell
cd C:\mediqueue\backend
$env:MAVEN_OPTS = '-Dmaven.repo.local=C:\mediqueue\.m2\repository'
$env:JWT_SECRET = '<local verification value>'
mvn.cmd test
```

The database password was supplied only through the existing environment variable and was not written to a command, source file, report, or log.

## Prior Independent Checks

The frontend lint/build/4 Node tests and AI-service 5 tests were last recorded as passing on 2026-12-15. They were not modified or rerun during this PostgreSQL-focused verification.
