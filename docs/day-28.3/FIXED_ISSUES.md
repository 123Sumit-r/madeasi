# Findings and fixes · Day 28.3

Eleven findings, including one in test tooling. Ten addressed. Severity reflects potential harm to a visit, confidentiality, data integrity or usability. No critical defect was confirmed. Test selector maintenance and coverage gaps are tracked separately in [REPORT.md](REPORT.md).

## High priority · four resolved

### H1 · Appointments and reception · functional bug

A cancellation could retire an already verified patient. The cancellation path accepted waiting states without applying the arrival restriction consistently with rescheduling. AppointmentServiceImpl now checks arrival under the visit lock for both operations. Emergency leave resolution remains available. The dashboard hides obsolete modification options. Reception API tests rejected cancellation after check-in for self and family and continued the consultation. A real operational change after arrival still needs reception review.

### H2 · Patient notifications · functional bug

Lab and report-dependent follow-up notices could exist in storage yet be absent from the live patient feed. The authorized snapshot's event list omitted laboratory lifecycle events and follow-up readiness and booking. Added the existing event types to that list, retaining user scoping. The lab browser suite observed one release message before reload and none for another account. Follow-up and release tests passed. External delivery was outside the mock run.

### H3 · Queue and travel guidance · usability issue

Old calls, delays and departure instructions could still read like current commands after the queue changed. The notification list rendered historical message bodies verbatim. It now shows timestamps, describes those events in the past tense and directs patients to the current appointment. Typed events and recognized older queue messages are covered. Queue tests, pause, delay, stale connection and cancellation checks passed. Existing stored messages and already delivered email are unchanged.

### H4 · Hospital registration test tooling · data integrity risk

The legacy hospital application harness targeted the original database for setup and cleanup. A mock mail setting alone could not isolate those operations. Removed that cleanup and hardcoded database. The harness requires a disposable QA database name, a mock provider and a separate local preview/backend. The isolated registration, review, suspension, preservation, audit and reactivation flow passed. No old destructive path was run to demonstrate the risk. Operators should still verify the selected service uses the same disposable database before starting a test.

## Medium priority · six resolved

### M1 · Queue management · functional bug

Priority changes could modify retired appointments because the mutation lacked a terminal-state guard. Added a state check alongside the locked update. The queue suite rejected a change on a retired visit, retained authorized priority changes for an active visit and rejected patient attempts. Existing priority order and staff permissions remain in effect.

### M2 · Doctor consultation · usability issue

Leaving an edited form could silently discard examination notes. Browser validation also required a diagnosis to save an early draft. Added a visible unsaved state, refresh and link warnings, and a separate draft submit action that allows incomplete entries. Completion still requires clinical validation. The doctor browser test checked the unload event, saved before diagnosis, reloaded and recovered the draft. Browser shutdown, forced termination and every history gesture cannot be intercepted. Only an explicit save persists the draft.

### M3 · Session restoration and calendar updates · reliability bug

A transient server error on reload could discard a valid session. Overlapping reads could also run indefinitely or schedule redundant retries. Local account restoration retries transport and server failures after 1, 3 and 8 seconds while protected content stays unmounted. Calendar reads now abort superseded requests, time out after 15 seconds and coordinate retry with the disconnected poller. Response sequencing remains in place. Reload after 503, stale display, REST recovery, a single restored subscription, expiry and logout passed. Persistent restoration failure still ends the session. No authentication settings changed.

### M4 · Patient booking and appointment actions · usability issue

A rendered disabled state left a short window for repeated submissions. A rejected slot could stay selected and cancellation lacked sufficient visit context. Added a synchronous booking guard, clear-on-rejection behavior for invalid or conflicting slots, busy controls and a patient/date confirmation. Enlarged relevant mobile controls and suppress rescheduling after arrival. Same-slot races, invalid slots, cancellation dismissal and acceptance, and family booking passed. The race exercised concurrent requests. Exact browser interruption after POST dispatch was not deterministically reproduced. The server remains authoritative after reload.

### M5 · Follow-up reminders · functional bug

A due-today recommendation could sound like an already booked appointment because the reminder template used scheduled language. Changed it to describe the outstanding booking. FollowUpServiceTest covers the wording and the follow-up suite passed. Existing messages are preserved. Recommendations still require patient action and applicable report readiness.

### M6 · Snapshot and booking queries · performance issue

Provider and booker resolution grew with the number of visits. Listing validation was repeated and losing reservations entered token lookup too early. Combined authorized visit metadata in one query, kept the locked calendar validation and moved the optional gate and token assignment after conflict checks. Multi-doctor, family and six contested slots passed. [Timings](PERFORMANCE_REPORT.md) show first-run variation. Total snapshot work still depends on visit count and queue size.

## Low priority · open

### L1 · Frontend loading · performance issue

The shared entry chunk reached 500.51 kB minified, just above Vite's 500 kB warning level. The production build passed at 146.05 kB gzip. No measured usability failure was attributed to this chunk. Defer further splitting until a constrained-device trace identifies useful boundaries. The warning remains enabled.
