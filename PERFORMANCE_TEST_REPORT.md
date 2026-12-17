# Local performance · 17 December 2026

**The five-minute 10-user run met the provisional p95 goal. The 25-user burst missed it.** Limit demonstrations to the measured light workload. This is a local regression benchmark on a shared workstation. No production capacity or service level is implied.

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

## Queue investigation

Day 9 recorded 411.93 ms once. The final 10-user run had eight queue calls ≥300 ms out of 4,421. Queue p99 was 102.01 ms. At 25, static HTML also reached p95 382.87 ms and identity 381.55 ms. The [earlier candidate](docs/day-10/load-initial.json) gave p95 41.98 ms at 10 users and 26.04 ms at 25. Short bursts varied significantly.

The [representative SQL plan](docs/day-10/queue-plan.txt) used `idx_appointments_queue`, 11 shared hits, a 27 kB in-memory sort and 0.101 ms execution after 1.599 ms planning. This excludes authentication, additional ORM queries, DTO mapping and JSON serialization. The API returned all 16 ordered rows. Service log review showed no pool acquisition timeout. No per-query trace or serializer profile isolated the original delay. Client scheduling, Docker resource sampling and host contention remain possible contributors. No index, serializer or pool change was justified. Before expanding the demo, repeat on an idle host with independent load generation, correlated request timings, JVM pauses, pool waits and larger queues.

