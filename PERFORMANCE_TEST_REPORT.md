# Local performance · 17 December 2026

The original 25-user burst missed the provisional p95 target. This follow-up separates the Windows client's elapsed time from the time Nginx took to prepare response headers. The [requirement](documentation/requirements.md) says under 300 ms for core operations under normal demo load. It does not define a percentile. Both p95 and the count at or above 300 ms matter.

## Final clean build · 25 concurrent users

**Pass for the measured local workload.** Over 300.26 seconds, the [standard stack](docs/day-10/mqday10-1455392be987/startup.txt) served 28,139 requests at 93.72 requests/s. No request failed or reached 300 ms. The measured p95 fell from 329.13 ms in the earlier 20-second burst to 23.91 ms in this longer run. The controlled intervals below are a closer comparison of the code changes.

| Operation | Calls | Median ms | p95 ms | p99 ms | Max ms |
|---|---:|---:|---:|---:|---:|
| Active queue | 11,254 | 13.20 | 26.96 | 40.01 | 79.94 |
| Identity | 5,626 | 10.15 | 20.96 | 32.05 | 50.27 |
| Profile | 5,631 | 12.45 | 25.30 | 37.18 | 58.21 |
| HTML | 5,628 | 4.97 | 15.41 | 20.92 | 37.80 |
| **Combined** | **28,139** | **10.89** | **23.91** | **36.26** | **79.94** |

The [25 samples](docs/day-10/mqday10-1455392be987-sustained/load.json) showed four healthy services, ten database connections and zero sampled lock waits. Aggregate CPU ranged from 45.13% to 157.42% with 100% representing one core. Container memory was 514.01–584.22 MiB. The client timer recorded no gap above 60 ms. Snapshots cannot exclude brief contention.

The [separate short workload](docs/day-10/mqday10-1455392be987/performance.txt) passed 450/450, including 20 sequential bookings at 35.00 ms p95, 80 active queue reads at 41.90 ms, 80 profile reads at 34.83 ms and 20 live assessments at 27.33 ms. The sustained test used shared synthetic sessions, a small queue and read-only requests. It does not establish sustained booking, login or triage capacity, or guarantee a response ceiling on other hardware.

## Isolating the delay

The original 20-second burst had 80 slow calls among 1,378. Its p95 was 329.13 ms, including an HTML p95 of 382.87 ms. Static HTML bypasses Spring and PostgreSQL. The original data lacks individual timestamps, so it cannot identify what caused that specific burst.

The follow-up used the [same four images](docs/day-10/images.json) on a new isolated volume. It added Nginx timing headers only on the test mount, tracked gaps above 60 ms on a 10 ms client timer and counted SQL statements with PostgreSQL `pg_stat_statements`. The [candidate](docs/day-10/mqday10-30df582500a5-after/load.json) changed the backend only. Each run used 25 looping clients with 250 ms pauses, identical assertions and a 16-visit queue.

| Version | Window | Calls | Client p95 / p99 ms | Queue p95 ms | Upstream header p95 ms | ≥300 ms |
|---|---:|---:|---:|---:|---:|---:|
| [Original](docs/day-10/mqday10-30df582500a5-before/load.json) | 20 s | 1,773 | 71.53 / 97.38 | 80.75 | 51 | 0 |
| Optimized | 20 s | 1,863 | 34.01 / 50.11 | 39.40 | 22 | 0 |
| Original | 60 s | 5,211 | 69.23 / 398.09 | 84.19 | 28 | 64 |
| Optimized | 60 s | 5,621 | 25.99 / 38.55 | 28.03 | 15 | 0 |

All four intervals completed without errors. In the original 60-second interval **all 64 slow calls overlapped client timer stalls**. Eight were static HTML. The longest timer gap was 484.12 ms. Nginx prepared headers within 62 ms for each of the 64, and 60 still exceeded 300 ms after subtracting that interval. None overlapped a Docker sampling window. This localizes the reproduced tail to delays outside server processing through headers, consistent with the load generator being delayed on the shared host. The residual also includes transport, body transfer, parsing and assertions. The measurements cannot identify the competing process or rule out transport delays.

**A separate source of backend overhead was repeatable.** Twenty sequential probes per route showed [six SELECTs per queue read](docs/day-10/mqday10-30df582500a5-before/queries.json). Doctor requests loaded the hospital administrator and doctor relationships in separate authorization checks. The role-specific ownership query [reduced this to three](docs/day-10/mqday10-30df582500a5-after/queries.json). Profile and identity stayed at four and two. The JWT filter also parsed the same signed token twice. It now reuses one verified claims object per request and still loads the account on every call. No permissions or patient responses are cached.

The 60-second upstream p95 fell from 28 to 15 ms. The optimized run had no observed client timer gap above 60 ms. The absence of those stalls also contributed to the end-to-end improvement. A [representative queue query](docs/day-10/mqday10-1455392be987-sustained/queue-plan.txt) executed in 0.092 ms. This evidence did not justify an index or connection-pool change.

### Reproduction

Use the [verification prerequisites](INSTALLATION_GUIDE.md#b-prepare-an-isolated-verification-run) and a fresh Day 10 identifier. The diagnostic stack requires the earlier images by their exact local names and IDs. It is separate from the standard installation. Run each command in order and stop on failure.

```powershell
$env:E2E_PROJECT="mqday10-$id"
$env:E2E_DB="mq_d10_ui_$id"
node verification/diagnostic-stack.cjs baseline
node verification/performance.cjs before
$env:CANDIDATE_IMAGE=(docker build -q backend)
node verification/diagnostic-stack.cjs candidate
docker inspect -f '{{.State.Health.Status}}' "$env:E2E_PROJECT-frontend-1"
# Once healthy, continue.
node verification/performance.cjs after
```

Stop that diagnostic project using the [shutdown instructions](INSTALLATION_GUIDE.md#additional-suites-and-shutdown). For the standard candidate use a different fresh project, without timing headers or the PostgreSQL extension, and run `node verification/performance.cjs sustained`.

## Earlier Day 10 measurements

Run `node verification/performance.cjs` after [installation B](INSTALLATION_GUIDE.md). The [runner](verification/performance.cjs) measures through loopback Nginx and validates response contents. Timings include transfers, client parsing and assertions. Percentiles are nearest ranks. Hardware and versions are in the [Docker report](DOCKER_VERIFICATION_REPORT.md).

## Day 9 comparison workload

[Final baseline](docs/day-10/baseline.json) · 450 timed successes, zero errors. Warm-ups excluded. Times in ms. The 20 measured bookings used distinct slots. The queue held 16 waiting visits for one synthetic profile. Each assessment required a live response, disclaimer and no fallback. Login includes password verification.

| Operation | Calls / clients¹ | Min | Median | p95 | p99 | Max | Requests/s |
|---|---|---:|---:|---:|---:|---:|---:|
| HTML | 80 / 4 | 0.91 | 2.04 | 4.29 | 5.35 | 5.35 | 1749.62 |
| Identity | 80 / 4 | 10.79 | 15.03 | 34.34 | 44.18 | 44.18 | 223.20 |
| Patient profile | 80 / 4 | 20.84 | 25.70 | 42.92 | 51.89 | 51.89 | 140.74 |
| Book | 20 / 1 | 25.70 | 34.61 | 42.85 | 46.23 | 46.23 | 28.36 |
| Active queue | 80 / 4 | 25.70 | 31.53 | 37.89 | 40.32 | 40.32 | 123.17 |
| Full queue | 80 / 4 | 23.40 | 33.28 | 60.75 | 86.91 | 86.91 | 103.73 |
| Triage | 20 / 2 | 24.18 | 30.13 | 35.19 | 39.34 | 39.34 | 65.72 |
| Login | 10 / 1 | 74.03 | 80.39 | 111.68 | 111.68 | 111.68 | 11.82 |

¹ Total calls / parallel clients. Small samples make p99 equal the maximum. These short bursts omit think time.

## Mixed load

[Raw results including route distributions and samples](docs/day-10/load.json). Closed-loop users staggered by 8 ms, 250 ms pause between operations, approximately 40% queue and 20% each identity, profile and HTML. Separate patient and doctor sessions, shared read-only fixtures. Expected double-booking rejections were tested separately. No sustained write, login or AI capacity claim.

| Users | Seconds | Calls | Min | Median | p95 | p99 | Max | Calls/s | Errors | ≥300 ms |
|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 5 | 15.21 | 280 | 1.24 | 14.18 | 29.85 | 37.87 | 50.06 | 18.41 | 0% | 0 |
| 10 | 300.21 | 11,053 | 1.14 | 11.37 | 29.87 | 80.93 | 397.52 | 36.82 | 0% | 12 |
| 25 | 20.22 | 1,378 | 1.60 | 19.45 | 329.13 | 845.46 | 1,208.16 | 68.15 | 0% | 80 |

| Users | Samples | Aggregate CPU % | Memory MiB | Active queue p95 / max ms |
|---:|---:|---:|---:|---:|
| 5 | 2 | 24.07–53.30 | 479.88–483.48 | 33.60 / 50.06 |
| 10 | 25 | 12.95–119.77 | 486.11–516.61 | 32.99 / 397.52 |
| 25 | 2 | 36.01–41.80 | 516.96–518.15 | 381.69 / 922.14 |

Docker CPU sums four containers, 100% represents one logical core. All 29 snapshots had 4 healthy services and 10 runtime connections, zero sampled active queries or lock waits. These brief snapshots can miss transient saturation. No stop threshold fired. The optional 50-user run was omitted because of tail latency at 25.

## Initial queue investigation

Day 9 recorded 411.93 ms once. The final 10-user run had eight queue calls ≥300 ms out of 4,421. Queue p99 was 102.01 ms. At 25, static HTML also reached p95 382.87 ms and identity 381.55 ms. The [earlier candidate](docs/day-10/load-initial.json) gave p95 41.98 ms at 10 users and 26.04 ms at 25. Short bursts varied significantly.

The [representative SQL plan](docs/day-10/queue-plan.txt) used `idx_appointments_queue`, 11 shared hits, a 27 kB in-memory sort and 0.101 ms execution after 1.599 ms planning. This excludes authentication, additional ORM queries, DTO mapping and JSON serialization. The API returned all 16 ordered rows. Service log review showed no pool acquisition timeout. No per-query trace or serializer profile isolated the original delay. Client scheduling, Docker resource sampling and host contention remain possible contributors. No index, serializer or pool change was justified. Before expanding the demo, repeat on an idle host with independent load generation, correlated request timings, JVM pauses, pool waits and larger queues.

