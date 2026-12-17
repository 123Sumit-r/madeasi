# MADEASI V1.0.0-beta.1 · Day 11 completion report

17 December 2026 · Local academic beta preparation **COMPLETE** · External activation **BLOCKED**

The isolated tester installation is running at [http://127.0.0.1:18111](http://127.0.0.1:18111) on the host laptop. It contains five fictional verified hospitals, 15 doctors, 15 services, 21 staff identities and zero patients or feedback at handover. All test patients, feedback and load fixtures stayed in a separate QA project, now stopped. No public hostname was created. Task 20 awaits owner authorization and live connectivity testing.

## Architecture and operation

The current entry point is a loopback-only Nginx gateway serving the production React build and proxying approved API routes. Spring Boot authenticates requests and connects to private PostgreSQL and FastAPI services. The proposed external path adds HTTPS, invite-only Cloudflare Access and a named outbound Tunnel in front of that gateway. No Vite server, API, AI or database port is published by the beta. The original installation remains separate.

```powershell
Set-Location C:\mediqueue
node beta/manage.cjs up
node beta/manage.cjs status
```

For shutdown run `node beta/manage.cjs stop`. After any future approved activation, stop the foreground connector with Ctrl+C first, revoke Access sessions and confirm denial externally. This installation is initialized. Only new installs need `node beta/manage.cjs init`. See [setup, startup, tunnel commands and shutdown](PUBLIC_BETA_SETUP_GUIDE.md).

The [restart evidence](docs/day-11/install.json) records four healthy services, the published port, private networks and the same counts before and after a full stop. Docker generated separate build IDs. The application layers, runtime commands and PostgreSQL server and entrypoint hashes matched QA. All eight pre-existing volumes remain alongside the two new volumes. The V1.0.0 local ZIP SHA-256 remained `449631567f339f194c0d17fbd0b8cfb7fd00d659ad4f875643358b3ac126486d`. No changes were made to the original database, release archive or Day 10 evidence. No commit, branch, tag, push, DNS change, account sign-in or public deployment was performed.

## Task ledger

| # | Work | Result |
| --- | --- | --- |
| 1 | Repository and Day 10 review | Complete. Inspected the working tree, schema, configuration, listed reports and operational guides. Retained pre-existing work and identified public access, privacy and security gates. |
| 2 | Isolated environment | Complete. Tester and QA have separate projects, networks, keys and volumes. |
| 3 | Version | Complete. Beta build identifies V1.0.0-beta.1. Original archive preserved. |
| 4 | Hospitals | Complete. Five clearly labeled verified demo sites with addresses, services and operating hours. |
| 5 | Doctors and slots | Complete. Three doctors per site, five specialties, 240 available future slots checked through APIs. |
| 6 | Data management | Complete. Reseeding preserved provider IDs and counts. [Fresh round procedure](BETA_DATA_SEED_GUIDE.md) documented without deleting volumes. |
| 7 | Warning | Complete. Academic and fictional-data warning visible at all 40 tested layouts. |
| 8 | Onboarding | Complete. Four steps and a sample queue on the welcome page. |
| 9 | Demo access | Complete. Synthetic registration, patient login and rejection of staff self-registration verified. |
| 10 | Feedback links | Complete. Home, navigation, patient dashboard and footer. |
| 11 | Form | Complete. Five star groups, nine categories, optional bug, suggestion and alias. No uploads. |
| 12 | API and persistence | Complete. Beta-only JDBC entity, repository, service, DTOs, controller, validation, tests and guarded migration. |
| 13 | Administration | Complete. Counts, averages, categories, paginated reports and all five statuses verified. |
| 14 | Feedback safeguards | Complete locally. Concurrent duplicate, quota, authorization, validation and expiry checks passed. |
| 15 | Authentication | Complete locally. Persistent JWT, 30-minute lifetime, bcrypt, cross-account denial and throttling verified. |
| 16 | Dependencies and containers | Complete for the local runtime. Four clean final Scout results and zero npm findings. |
| 17 | Privacy and AI | Complete for simulation. Presets, warnings, emergency guidance, blocked unscripted symptoms and working AI response. |
| 18 | Tunnel preparation | Template prepared. YAML assertions passed. Provider CLI and live validation pending. |
| 19 | Access protection | Local controls verified. Invitation policy and TLS instructions prepared. Provider settings remain unapplied. |
| 20 | External connectivity | **Deferred by approval gate.** No Android, second network, mobile data or public URL claims. |
| 21 | End-to-end testing | Passed locally across all four roles. External repetition belongs to task 20. |
| 22 | Performance | Passed locally at 5, 10 and 25 virtual users. No public load test. |
| 23 | Regression | Passed 118 automated tests, lint, production builds and 40 browser layout checks. |
| 24 | Documentation | Complete. All 14 requested files created or updated. |
| 25 | Readiness | Separate decisions below. |

## Functional evidence

| Suite | Existing | Added | Passed |
| --- | ---: | ---: | ---: |
| [Spring Boot](docs/day-11/maven.txt) | 103 | 4 | 107/107 |
| [React client](docs/day-11/frontend.txt) | 4 | 2 | 6/6 |
| [FastAPI](docs/day-11/ai.txt) | 5 | 0 | 5/5 |
| Total | 112 | 6 | **118/118** |

[Lint](docs/day-11/lint.txt) exited successfully. The [default Vite build](docs/day-11/build.txt) passed and the beta image served the tested production bundle. The [additional API run](docs/day-11/checks.json) recorded 72 HTTP checks plus assertions on inventory, rate limits, retention and authorization. These are separate from the 118 tests.

[Chrome evidence](docs/day-11/browser.json) covers home, generated registration, login, patient, feedback, hospital, doctor and administrator screens at 375, 390, 768, 1366 and 1920 CSS pixels. All 40 checks passed with zero horizontal overflow or recorded page errors. [16 masked screenshots](docs/screenshots/day-11/) show 390 and 1366 pixel layouts. These are desktop browser viewport tests. Physical mobile verification is pending.

The patient searched Juniper, selected Dr Aster, booked, moved a slot, cancelled, rebooked, saw WAITING, ran a synthetic AI assessment and submitted feedback. Hospital staff saw the queue. The doctor started and completed a consultation. The administrator changed the new feedback to RESOLVED and reloaded to verify persistence. Sign-out succeeded.

## Controlled local performance

[Raw measurements](docs/day-11/load.json) include per-route results and resource samples. Virtual users shared a synthetic patient and doctor. A 16-entry queue was read on 40% of requests. Identity, patient profile and HTML each accounted for 20%. The runner staggered starts by 8 ms and waited 250 ms between requests. Response status and content were checked. Peak CPU and memory are sums across four containers at sample times. Docker CPU can exceed 100% across cores.

| Users | Seconds | Requests | Requests/s | Median ms | p95 ms | p99 ms | Max ms | Errors | Peak CPU | Peak MiB | Peak DB sessions / active |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 5 | 30.11 | 560 | 18.60 | 11.80 | 26.76 | 40.80 | 49.48 | 0% | 56.75% | 563.03 | 10 / 0 |
| 10 | 30.15 | 1,130 | 37.48 | 9.92 | 22.86 | 32.14 | 37.75 | 0% | 105.29% | 570.52 | 10 / 0 |
| 25 | 60.26 | 5,665 | 94.01 | 9.74 | 21.96 | 28.61 | 59.22 | 0% | 130.49% | 586.94 | 10 / 1 |

All 7,355 measured requests passed. No lock waits appeared in 19 samples. An initial monitor used the prior database role and stopped early. Its incomplete results were excluded and all levels rerun with the QA role. Day 10's five-minute 25-user test remains a separate baseline. These shorter runs cannot establish a sustained improvement or predict remote performance. Public measurement requires separate approval and provider clearance.

## Security and invitations

The [security review](BETA_SECURITY_REPORT.md) records the six initial pip findings, remediation, zero final image findings, role restrictions, gateway controls and [approved local permission fixes](docs/day-11/permissions.json). The [feedback guide](FEEDBACK_SYSTEM_GUIDE.md) explains administration and 30-day visibility. No actual medical data is permitted.

Before invitations, approve the cohort, privacy and disposal arrangements, confirm trusted key storage and authorize the Cloudflare account, domain, DNS and activation steps. Validate the template with cloudflared, require Access for every path and perform the [remote acceptance matrix](BETA_TESTING_GUIDE.md). Only then send the [invitation](BETA_TESTER_INVITATION.md) individually with the verified link and [notice](BETA_PRIVACY_NOTICE.md). The host laptop, Docker and connector must remain running. Anonymous access requires separate review and approval.

## Files changed for Day 11

- Environment and operations — `.gitignore`, `.env.beta.example`, `docker-compose.beta.yml`, `ai-service/Dockerfile`, [manager, seed, permission helper, tunnel template and verification scripts](beta/).
- Backend — [beta Java package](backend/src/main/java/com/mediqueue/beta/), [tests](backend/src/test/java/com/mediqueue/beta/BetaFeedbackTest.java), [migration](database/migrations/04_beta_feedback.sql).
- Frontend — `frontend/.dockerignore`, `frontend/Dockerfile`, `frontend/nginx.beta.conf`, [beta components](frontend/src/beta/), `App.jsx`, `Navbar.jsx`, `Footer.jsx`, `Login.jsx`, the four role dashboards and `frontend/tests/beta.test.mjs`.
- Verification — [Day 11 evidence](docs/day-11/) and [screenshots](docs/screenshots/day-11/). Generated secret files are ignored and excluded from shared evidence.
- Documentation — this report, setup, testing, security, feedback, invitation, privacy and seed guides linked above, [checklist](BETA_RELEASE_CHECKLIST.md), [release notes](BETA_RELEASE_NOTES.md), [project status](PROJECT_STATUS.md), [remaining tasks](REMAINING_TASKS.md), [changelog](CHANGELOG.md) and [README](README.md).

## Release verdicts

| Scope | Decision | Basis |
| --- | --- | --- |
| Local academic demonstration | **READY** | Preserved V1.0.0 archive and passing regression baseline |
| Isolated beta environment | **READY** | Four healthy local services, separate records and verified restart |
| Feedback system | **READY WITH LIMITATIONS** | Tested collection and review. Text filters cannot guarantee removal of sensitive data. No attachments. |
| Controlled external beta | **BLOCKED** | Owner approvals, Cloudflare configuration, live access checks and remote devices outstanding |
| Unrestricted public beta | **NOT READY** | Invitation-only design, shared limits and no anonymous-access approval |
| Production healthcare | **NOT READY** | No clinical validation, compliance assessment or production operational authorization |
