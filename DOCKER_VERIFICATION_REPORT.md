# Container verification · V1.0.0 local candidate

**17 December 2026 · PASS on Docker Desktop**. The [Day 9 snapshot](docs/day-10/day9-original/DOCKER_VERIFICATION_REPORT.md) describes the previous images and ports. Use the [current installation guide](INSTALLATION_GUIDE.md) for this build.

## Optimized build

Project `mqday10-1455392be987` used a fresh staged source directory and project volume. The [build](docs/day-10/mqday10-1455392be987/build.txt) took 4.171 s with cached layers, the test image took 3.701 s and PostgreSQL reached readiness in 11.192 s. The [backend regression](docs/day-10/mqday10-1455392be987/maven.txt) ran on the isolated clone. [Startup](docs/day-10/mqday10-1455392be987/startup.txt) reached four healthy services in a further 32.794 s. Only loopback ports 5173 and 8080 were published.

The separate diagnostic project `mqday10-30df582500a5` reused the previous images for the [controlled comparison](PERFORMANCE_TEST_REPORT.md#isolating-the-delay). It added temporary Nginx headers and database statement counters. The clean installation used the normal configuration. Both projects have their own named volumes.

## Earlier installation rehearsal

Engine 29.10.2, Compose 5.8.1, Linux containers, WSL 2, 12 CPUs and 7.522 GiB. The only existing project volume at preflight was the retained Day 9 volume. The Windows database was already listening on 5432. The preflight checked 5173 and 8080 and rejected an existing project name. No application connected to host PostgreSQL.

The [local harness](verification/local.cjs) copied required inputs into a new directory without host node_modules, Maven caches, Python environments, compiled output or a real environment file. It passed `docker compose config --quiet` with process-only values and built all four services. A separate Maven build-stage image ran the full suite against an empty database cloned before backend startup. This tests a clean source directory and empty data volume on a machine with cached Docker layers. It does not simulate an offline or cache-free OS installation.

| Earlier project `mqday10-ce25a830` | Measured result |
| --- | --- |
| Compose build / test stage export | 31.867 s / 2.162 s |
| PostgreSQL initialization through healthy | 11.510 s |
| Remaining stack through four healthy services | 44.404 s including health polls |
| Network | Project default bridge. Nginx → `backend:8080`, Spring → `postgres:5432` and `ai-service:8000` |
| Database | `mq_d10_ui_ce25a830`, `mq_d10_reg_ce25a830`, `mq_d10_restore_ce25a830` on the disposable project volume |
| Exposure | Loopback 5173 → Nginx 8081, loopback 8080 → Spring 8080. No PostgreSQL or AI host publication. |
| Service users | Nginx 100, Spring 10001, FastAPI 10001, PostgreSQL 70. Separate unprivileged JDBC role. |

PostgreSQL 17.12 initialized the core schema, replay-safe slot migration and runtime role. Hibernate validated the schema. The initial catalog and follow-up checks found 14 tables, 95 constraints and 41 indexes. The active-slot migration safely skipped its existing index. The concurrent regression recorded 23505 with exactly one committed row. The runtime role has table DML and sequence access without database or role creation. New grants need review when adding tables. Existing volumes never run the bootstrap scripts automatically.

## Recovery

| Controlled action | Seconds including probes |
| --- | ---: |
| AI restart | 11.867 |
| Nginx restart | 11.099 |
| Backend restart | 12.700 |
| PostgreSQL restart with backend left running | 11.293 |
| Full ordered stack restart | 40.368 |

[Recovery script](verification/recovery.cjs) and [captured result](docs/day-10/recovery.txt). Each action waited for all health checks, compared appointment and triage fingerprints, read the saved visit and queue, authenticated again and required live triage. While FastAPI was stopped, the backend flagged a fallback and still booked a second slot. Database connectivity recovered without manual repair. The stack has no unattended crash restart policy. These are explicit restart measurements, including checks and Docker CLI overhead.

## Images and limitations

Runtime base references use digests. The frontend uses Alpine 3.25 with packaged Nginx 1.30.9. Python runtime dependencies are constrained in `ai-service/constraints-linux.txt`. The PostgreSQL and Temurin images copy the prepared filesystem into an empty final stage, retaining required runtime environment, user and process settings without carrying the unused helper layers. See [image inventory](docs/day-10/images.json) and [security review](SECURITY_VERIFICATION_REPORT.md). The Node and Maven build tags and the Alpine package repository can change. Record new image IDs and run the suite after rebuilding. No registry push, prune or deletion of any existing volume was part of verification.
