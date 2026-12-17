# MADEASI V1.0.0 feature freeze

The 17 December 2026 freeze covers a local, synthetic four-dashboard demonstration. The classifications describe the evidence for each action. An API or form alone is insufficient evidence of an end-to-end workflow. See [verification](FINAL_VERIFICATION_REPORT.md) and [test counts](docs/day-10/mqday10-1455392be987/maven.txt).

| Area and capability | Classification | Evidence or boundary |
| --- | --- | --- |
| Public landing page, login and patient profile creation | Implemented and verified | Real browser forms and API registration |
| JWT login, protected routes, reload, logout, cross-role rejection | Implemented and verified | Browser, HTTP integration and security matrix |
| Patient-only public registration and staff provisioning | Implemented and verified | Denied all four non-patient role requests. Existing system-admin users endpoint created staff. |
| Initial system administrator | Partially implemented | Empty databases require trusted provisioning. The test runner provisions a temporary bootstrap identity. No production onboarding. |
| Email/phone ownership checks, password reset and multifactor authentication | Not implemented | No verified account recovery or proof-of-address flow |
| Token expiration | Implemented and verified | Negative JWT tests and short-lived session on restored service |
| Session revocation | Partially implemented | Browser logout and deactivation tested. No server logout denylist. |
| Patient hospital search, doctor discovery, dated availability | Implemented and verified | Repeated search, empty results and occupied-slot refresh |
| Booking, rescheduling, cancellation, reuse and token allocation | Implemented and verified | Browser, sequential timing writes, unit tests, two-transaction contention and HTTP 409 |
| High-contention creation on different slots | Implemented but unverified | Sequential booking sample does not cover competing daily token allocations |
| Patient preliminary assessment and history | Implemented and verified | Live FastAPI and persisted rows, validation, escalation text, disclaimer and outage fallback |
| Patient consent grant and revoke interface | Implemented but unverified | Controls and endpoints exist. Authorization tests cover expiry and scope. No full browser grant/revoke walkthrough. |
| Patient reports, payment history, health history, notification read controls | Partially implemented | Dashboard loaders and database APIs exist. No verification of each populated history and read action. |
| Doctor dated queue, no-show, consultation, patient summary, completion | Implemented and verified | Assigned visits, queue order, authorized summary, closed controls and other dashboards after reload |
| Doctor notes and diagnostic order submission | Implemented but unverified | DoctorDashboard has forms. Submission and downstream completion are outside this walkthrough. |
| Hospital doctor availability, capacity and services | Implemented and verified | Browser updates, service toggle and registry readback |
| Hospital creation and doctor linking | Implemented and verified | Authorized HTTP setup and negative role-link check. No claim of UI provisioning. |
| Hospital queue | Partially implemented | Dated review and completion reflection verified. Hospital dashboard has no queue mutation buttons. |
| System user directory, filters, verification and suspension | Implemented and verified | Browser and disabled-session checks. Verification flag is separate from provisioning. |
| Assigning a role at creation | Implemented and verified | System-admin API only |
| Editing an existing user's role or system-wide hospital edits | Not implemented | No role-change handler. System hospital registry is read-only. |
| System audit and counts | Partially implemented | Dashboard filter on seeded event and access checks. Complete automated event generation and immutable retention unverified. |
| Feedback, priority updates, lab processing and provider callbacks | Partially implemented | Domain APIs exist for feedback, priority, payment records and diagnostic reports. No verified integration with external providers. |
| Separate lab dashboard | Outside V1.0 scope | LAB_STAFF is an enum and shares a route. Four named roles only. |
| PostgreSQL initialization, schema validation, slot migration and persistence | Implemented and verified | 14 tables, 95 constraints, 41 indexes, replay and restart checks |
| Local Compose packaging, Nginx SPA and API proxy, dependencies and probes | Implemented and verified | Clean source staging, local binds, service DNS and health checks |
| Synthetic backup and rollback | Implemented and verified | Separate restored database, shadow Spring process and previous image |
| Autonomous crash recovery | Partially implemented | Recovery after explicit restarts measured. No orchestrator failover or automatic restart policy. |
| Production infrastructure, external settlement, messaging, clinical or regulatory approval | Outside V1.0 scope | Explicitly excluded from the local release. See [open work](REMAINING_TASKS.md).
