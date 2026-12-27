# MADEASI V1.1 · Day 28.3 audit

27 December 2026 · Original local project at C:\mediqueue. This audit combines source and schema review, automated checks, isolated synthetic acceptance flows and a read-only inspection of the original running application. “Working” means the performed checks passed. Where direct acceptance was narrower, the evidence column describes the boundary. The [issue register](FIXED_ISSUES.md) explains severity, cause, fix, verification and residual limits.

## Workflow coverage

| Role or module | Classification | Evidence and limits |
|---|---|---|
| Patient registration, login and profile | Working on checks, reliability bug M3 fixed | Registration, mock verification fixture, login, Health ID, routing, account and recovery tests. Existing profile entry points inspected. No live inbox or original profile edits. |
| Hospital and doctor discovery | Working | Registration approval, search by name and location, site-specific availability, approval and suspension checks. |
| Self and family appointments | Functional bug H1 and usability issue M4 fixed | Booking, rejection of invalid and expired choices, same-slot races, different doctors, emergency leave, reschedule, cancel and verified arrival. |
| Family identity and consent | Working | Existing ID verification, duplicate review, approval, unlink, independent travels and queues, chart, prescription, lab and follow-up permissions. Booking authority does not grant blanket access to medical records. |
| Patient dashboard | Usability issue H3 fixed | Current card guides departure and reporting. Historical notices dated and summarized. Booking links, actual patient, travel editor, post-visit records and empty states reviewed. |
| Queue projection, walk-ins and fairness | Working on checks, M1 and M6 fixed | QueueBoard tests, mixed online and walk-in execution, separate actionable and expected lines, priority, pause, recovery, late reinsertion and history checks. |
| Receptionist | Working on checks after H1 | Booking and identity lookup paths reviewed. Browser and API verification covered new and returning walk-ins, possible duplicates, family verification, one activation, Call Next contention, completion update, printing and departure. No new queue authority. |
| Doctor | Usability issue M2 fixed | Waiting view, current assignment, private examination, saved draft, optional prescription, lab or follow-up, completion and next patient. Reception retains verification and queue operations. |
| My Health Records and prescriptions | Working | Summary, consultation, prescriptions, follow-ups and lab tabs, empty views, historical access, revisions, owner checks, PDF and family consent boundaries. |
| Laboratory technician | Working on checks after H2 | Order to collection, processing, estimate change, delay, verification, release, revision, secure download, urgent communication and acknowledgement. Walk-in without login tested. |
| Follow-ups | Functional bugs H2 and M5 fixed | Required reports hold readiness. Partial, simultaneous and revised results, optional tests, cancellation, earlier clinical review and patient-led booking checked. |
| Notifications | Functional bug H2 and usability issue H3 fixed | Confirmation, changes, cancellation, approaching, travel, delay, emergency leave, arrival, call, skip, visit, prescription, laboratory and follow-up event paths reviewed. Deduplication and live delivery sampled across suites. No external mail sent as a test. |
| WebSocket and REST | Reliability bug M3 fixed | Session expiry, logout, two sessions, focus/visibility, interrupted socket, retry, stale countdown suppression, live recovery and simulated clinic midnight. Physical device sleep remains a manual check. |
| Hospital admin | Working on checks | Staff controls, doctor assignment, schedules, arrival and operational settings, lab staff and isolation. Suspension and reactivation retained records. |
| System admin | Working on checks | Review, correction, rejection, approval, duplicate prevention and staff versus system privileges. H4 concerned only the test harness. |
| FastAPI triage | Working on checks | Five automated tests including HTTP failure and timeout handling. No medical accuracy assessment. |
| Security and data | Security risk H4 fixed in test tooling | See [security review](SECURITY_REVIEW.md). No automatic identity merges, policy changes or historical record rewrites. |
| Mobile and accessibility | Usability improvements M2/M4, partial validation | Mobile, tablet and desktop captures, keyboard entry, feedback, larger controls and cancellation context. Full assistive technology and contrast certification remain outside the checks. |
| Build and performance | M6 fixed, L1 open | Local concurrency, build and warning details in [performance report](PERFORMANCE_REPORT.md). |

No new missing release-blocking module was established within Day 28.2 scope. Mandatory billing, temporary payment holds and provider verification remain future work by design.

## How the queue decides what to show

QueueBoard orders actual rows using the existing policy, clinical priority, reinsertion, scheduled slot and stable tie-breakers. Token subtraction is never a measure of work remaining. The expected line supports remote planning. The ready line considers actionable checked-in visits so an absent online patient cannot block the next eligible arrival. A skip preserves the booking for review. Reinsertion uses the configured rule and no-show processing uses existing thresholds. Missing rules require manual review. No new penalty, ranking or cutoff was introduced.

The projection accounts for elapsed time on the current consultation and fits work into clinic hours around breaks. It uses the configured schedule duration when fewer than five eligible observations exist. Up to twenty completed consultations from the last 90 days, lasting two minutes to three hours, contribute a bounded median blended with the configured duration. The patient sees a range plus a changing estimate. This is a planning aid. No clinical prediction accuracy claim follows from synthetic data.

Pending visits keep their issued token and schedule. The live estimate begins on the clinic date in Asia/Kolkata. Arrival guidance stays separate from estimated travel and respects any earlier reporting limit. Pauses, unavailability and stale data suppress actionable timing as applicable. Changes to policy or eligible order refresh the open view. The six-visit run ended in the expected order A, B, D, E, C, walk-in after skip and restoration. This is a test scenario, not a new rule.

## Database review and recovery

The original database was inspected with aggregate queries. The before and after totals matched at 47 users, 6 patients, 8 appointments and zero payments. Both upcoming confirmed appointments had tokens. One past unarrived confirmed appointment lacked a token, consistent with the historical exclusion in migration 25. It was left intact. No bulk status corrections or duplicate merges were performed.

The schema checks found 109 foreign keys and 95 unique indexes. There were zero unvalidated foreign keys, invalid indexes, duplicate Health ID groups, duplicate daily tokens, orphan token-history rows, appointments without patient references, conflicting active slots or multiple current patients for a doctor. These checks cannot establish that two different IDs never represent the same individual. Service transactions, locking, existing indexes and the token migration were reviewed. No schema change was needed.

For the restore rehearsal, only schema was taken from the original. A populated synthetic source was stopped before archiving. PostgreSQL 17 custom-format dump took 1,131 ms and restore to a separate empty database took 2,966 ms. Row counts and order-independent row checksums matched across 49 tables. All 109 foreign keys were validated. These timings have no production recovery guarantee.

To repeat, use distinct newly created QA names, confirm host, port and database for every connection and keep application writers stopped. Use pg_dump with -Fc --no-owner --no-acl on the QA source. Create an empty QA destination and use pg_restore with --single-transaction --exit-on-error --no-owner --no-acl against that destination. Check counts, content checksums, constraints, sequences and application access before considering any recovery. Only counts, checksums and foreign key validation are claimed for this rehearsal. See the existing BACKUP_RESTORE_GUIDE.md for operational context. All five audit-only databases and the temporary archive were removed. The original database was never a restore target.
