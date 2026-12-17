# MADEASI / MediQueue V1.0.0 · Day 10 completion report

**17 December 2026 · Ready for a local four-role demonstration using synthetic records. External release remains on hold.**

The optimized build passed **112/112 regression tests**. With 25 concurrent clients, it completed **28,139 requests in 300.26 seconds** with zero errors. The 95th percentile was **23.91 ms**, and the slowest response took **79.94 ms**. The original 20-second burst had missed the provisional 300 ms p95 target at 329.13 ms.

## What caused the delay

The original burst retained aggregate timings only. Its exact trigger cannot be reconstructed. A [controlled replay](PERFORMANCE_TEST_REPORT.md#isolating-the-delay) using the earlier images reproduced the long tail. All 64 requests that took at least 300 ms overlapped pauses in the Windows load generator. Eight served static HTML. Nginx produced headers for every slow response within 62 ms. None of the 64 overlapped Docker sampling. The evidence points to client or host delay. It cannot identify the competing process or separate all transport and response processing time.

The replay also found avoidable work in the API. The doctor queue previously loaded unrelated hospital administrator data before checking doctor ownership. A role-specific ownership query reduced measured database reads from [six](docs/day-10/mqday10-30df582500a5-before/queries.json) to [three](docs/day-10/mqday10-30df582500a5-after/queries.json). The JWT filter now verifies the signature once per request and still checks the current account and token expiry. No patient data or authorization decisions are cached.

| Matched 60-second test | Calls | Client p95 | Queue p95 | Upstream header p95 | ≥300 ms |
|---|---:|---:|---:|---:|---:|
| [Earlier build](docs/day-10/mqday10-30df582500a5-before/load.json) | 5,211 | 69.23 ms | 84.19 ms | 28 ms | 64 |
| [Optimized build](docs/day-10/mqday10-30df582500a5-after/load.json) | 5,621 | 25.99 ms | 28.03 ms | 15 ms | 0 |

Host scheduling varied between runs. The measured database reduction is repeatable. The full latency improvement cannot be attributed to the backend changes alone. The [five-minute test](docs/day-10/mqday10-1455392be987-sustained/load.json) used the standard stack, a 16-visit queue, shared synthetic sessions and 250 ms pauses. It measured reads. The [separate 450-request run](docs/day-10/mqday10-1455392be987/performance.txt) included 20 sequential bookings at 35.00 ms p95 and live triage. Sustained write capacity and production response guarantees remain untested.

## Verification record

| Check | Result |
|---|---|
| Regression | [103 backend](docs/day-10/mqday10-1455392be987/maven.txt), [4 frontend](docs/day-10/mqday10-1455392be987/frontend.txt), [5 AI](docs/day-10/mqday10-1455392be987/ai.txt). Zero failures, errors or skips in the final run. Oxlint and Vite passed. |
| Clean installation | [Four healthy services](docs/day-10/mqday10-1455392be987/startup.txt) from staged sources, new volume and separate regression database. Docker layers were cached. Only loopback 5173 and 8080 were published. |
| Browser | [Chrome 159](docs/day-10/mqday10-1455392be987/browser.txt) passed four roles, 40 layout checks and [21 captures](docs/screenshots/mqday10-1455392be987/), including [stale booking recovery](docs/screenshots/mqday10-1455392be987/conflict-390.png). Live assessment, completion, suspension, logout and simulated client expiry passed. |
| Access and privacy | [HTTP checks](docs/day-10/mqday10-1455392be987/security.txt) covered role and tenant denials, queue ownership, staff signup restrictions, fractional slots and browser protections. [507 inspected items](docs/day-10/mqday10-1455392be987/privacy.txt) yielded zero flags. |
| Backup and restore | [74,612-byte synthetic archive](docs/day-10/mqday10-1455392be987/restore.txt) created in 178 ms, restored in 199 ms. Row fingerprints and schema matched across 14 tables. [33 validated foreign keys, grants and slot index](docs/day-10/mqday10-1455392be987/runtime.txt) checked on both databases. |
| Rollback | On the restored copy, the candidate, previous backend and returned candidate passed health, login, queue and token-lifetime probes in 14.072, 11.763 and 11.690 s respectively. The original test service remained available. [Procedure and limits](ROLLBACK_GUIDE.md). |
| Recovery evidence retained | The [earlier Day 10 rehearsal](docs/day-10/recovery.txt) verified AI outage fallback, booking during the outage, individual service restarts and a 40.368 s stack restart. Those measurements belong to the earlier build. |
| Cleanup | [Both working databases](docs/day-10/mqday10-1455392be987/cleanup.txt) had zero rows in all 14 tables. The separate restore database retains synthetic fixtures. Both new stacks were stopped. All five previous volumes and both new volumes remain. |

The initial backend run had one failing controller test after the authorization refactor. The test mock now explicitly authorizes its fixture pair. All 103 tests passed on rerun. The real HTTP checks separately rejected incorrect doctor and hospital IDs. [Test details](TEST_REPORT.md).

## Release handoff

The working tree is based on `2e4a58b3ad60c61285926d1db40b375be14d707a` plus the [Day 10 changes](CHANGELOG.md). No new commit or tag was created. The clean project was `mqday10-1455392be987`. See the [image IDs](docs/day-10/mqday10-1455392be987/images.json), [library hashes](docs/day-10/mqday10-1455392be987/libraries.txt) and [release checklist](V1_RELEASE_CHECKLIST.md).

The local source package is `release/MADEASI-V1.0.0-local.zip` with a separate `.sha256` file. The [packager](verification/package.ps1) verifies each entry against its source. The ZIP includes code, installation inputs, guides and verification evidence. It excludes Docker images, database dumps, local credentials, build caches and raw logs. Follow the [installation guide](INSTALLATION_GUIDE.md) and [demo script](DEMO_GUIDE.md).

**Open decisions.** Owner acceptance, independent security and clinical review, updated vulnerability scans, staff approval, lab access boundaries, encrypted off-host recovery, TLS, monitoring and provider sandboxes remain open. The [security review](SECURITY_VERIFICATION_REPORT.md) explains the limits of the saved scans and offline comparison. See [remaining work](REMAINING_TASKS.md). No push or external deployment took place.
