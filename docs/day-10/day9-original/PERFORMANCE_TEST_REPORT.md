# Performance test · MADEASI V1.0

**17 December 2026 · Final local run · 450 measured requests, zero failures**

All 260 measured queue, profile and booking requests in the final run met the [NFR-3](documentation/requirements.md) target of under 300 ms. The largest of these took 99.06 ms. An earlier queue sample reached 411.93 ms, so the evidence does not establish a consistent 300 ms ceiling.

## Final measurements

| Request | Samples | In flight | Median ms | p95 ms | Max ms | Requests/s |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Login HTML | 80 | 4 | 5.65 | 10.74 | 15.63 | 626.23 |
| JWT identity | 80 | 4 | 22.72 | 42.62 | 50.94 | 153.93 |
| Doctor queue, three closed visits | 80 | 4 | 31.15 | 44.34 | 51.77 | 119.10 |
| Patient profile | 80 | 4 | 23.53 | 44.94 | 53.55 | 139.05 |
| Appointment creation | 20 | 1 | 39.56 | 54.76 | 65.30 | 23.54 |
| Active queue, 16 waiting visits | 80 | 4 | 48.29 | 76.37 | 99.06 | 74.51 |
| Live assessment and database write | 20 | 2 | 38.80 | 42.62 | 42.80 | 51.50 |
| Password login | 10 | 1 | 136.23 | 167.07 | 167.07 | 7.13 |

[Measurement summary CSV](docs/day-9-performance.csv) includes elapsed milliseconds for each workload and counts at or above 300 ms.

## Method and limits

[The Node runner](frontend/e2e/day9.cjs) sent requests from Windows to Nginx at `127.0.0.1:5173`. Docker Desktop reported 12 CPUs and 7.522 GiB. Each workload ran separately after five sequential warm-ups, excluded from the 450. The runner used a fixed number of workers, timed each request with `performance.now()` through body parsing and assertions and used nearest-rank percentiles. Throughput is the measured count divided by wall time for that workload. With ten login samples p95 equals the maximum.

The test used a synthetic four-account clinic. Booking used consecutive half-hour slots on two future dates. The test checked each daily token and the active queue order. Every timed triage response reported a live service, no fallback and a disclaimer. Static timing covers the HTML response only. It excludes scripts, layout and browser paint. No provider, WAN or external host was targeted.

## Variability and decision

The initial 270-request run measured 290.85 ms p95 and 411.93 ms maximum for three closed visits. A second 450-request run measured 30.55 ms p95 for that query and 47.88 ms for 16 active visits, while four HTML requests took at least 300 ms. The final run above followed the slot validation fix. No performance improvement is attributed to that fix. Earlier runs are excluded from the final count.

These short, low-concurrency tests are useful for demo planning. They leave sustained throughput, mixed workloads, concurrent token allocation on different slots, larger data sets and latency under resource pressure open. Repeat on the presentation hardware with a defined latency acceptance rule before final sign-off.
