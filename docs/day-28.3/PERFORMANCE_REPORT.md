# Local concurrency measurements · 27 December 2026

The final day281-queue.cjs run used disposable PostgreSQL data, a local Spring Boot JVM and a production frontend preview. The original patient database received no load test traffic. The timer covers the client request through receipt of the response body. Values are milliseconds with nearest-rank p95. This is a short concurrency check, not a capacity limit.

| Request group | n | Mean | p95 | Max | ≥300 ms | HTTP outcomes |
|---|---:|---:|---:|---:|---:|---|
| First simultaneous booking race | 10 | 262.15 | 451.93 | 451.93 | 4 | 1 created, 9 conflicts |
| Five subsequent races | 50 | 109.21 | 178.68 | 186.17 | 0 | 5 created, 45 conflicts |
| Hospital search | 70 | 40.48 | 91.88 | 130.85 | 0 | 70 OK |
| Authenticated patient snapshot | 70 | 56.42 | 137.17 | 157.80 | 0 | 70 OK |
| Reception check-in | 5 | 59.11 | 100.90 | 100.90 | 0 | 5 OK |
| Clinical completion | 6 | 45.25 | 87.18 | 87.18 | 0 | 6 OK |

**Unexpected errors were 0/211.** The 54 HTTP 409 responses represent 90% of booking attempts and 25.6% of measured requests. All were expected. Negative authorization, simulated outages and rate-limit checks are separate from these samples.

## Workload and consistency

- Five accounts each sent two attempts for one slot. Each new contested slot produced one success. Cancellation did not recycle an issued token.
- Fourteen waves each combined five searches and five patient reads. Eight preceded staff activity, two overlapped check-in and four overlapped the first completion. Staff samples are small and their p95 equals the maximum.
- Two signed-in patient sessions observed the same call alongside the reception and doctor screens. Six distinct tokens reached completion in the asserted order, including a skipped and restored patient and a walk-in. The browser checked fallback, recovery and deduplication. These are consistency checks. No frame-to-paint latency was measured.

## Investigation

The snapshot path resolved provider and booking information per appointment. PatientEmergencyController now fetches these fields together for the authorized visit IDs. The calendar already checks listing status under lock. Booking now avoids a redundant check and delays token lookup until both conflict checks pass. Superseded calendar requests are cancelled and disconnected clients use one fallback schedule.

Single-race observations with ten requests each show substantial first-run variation. Before moving the token lookup, mean was 210.80 and p95/max 312.74 with one request ≥300. The next fresh JVM run overlapped Maven tests and measured 363.53 and 601.02 with six ≥300. The final first race and warmed results appear above. These runs do not establish a causal speedup. The first race still exceeded the provisional 300 ms target. Repeat with a controlled warm-up, fixed data volume and database lock timings before making capacity commitments.

The earlier PERFORMANCE_TEST_REPORT.md used a 25-user, 300-second Docker/nginx read workload (23.91 ms overall p95, 26.96 ms active queue) and 20 sequential bookings (35 ms p95). Different routes, contention, samples and runtime prevent a direct trend comparison.

Vite reported 500.51 kB minified for the main chunk, 146.05 kB compressed. Measure first-load behavior on a constrained phone before deciding whether to split further. No warning threshold was raised.
