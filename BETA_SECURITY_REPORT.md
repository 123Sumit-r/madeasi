# MADEASI V1.0.0-beta.1 security review · 17 December 2026

**External access is blocked.** This review covers the local synthetic application and its packaged dependencies. It does not certify security, clinical accuracy, regulatory compliance or readiness to accept real data.

## Controls exercised

| Area | Evidence and boundary |
| --- | --- |
| Separation | [Installation checks](docs/day-11/install.json) verified project-specific database, internal network, records mount and the sole host mapping `127.0.0.1:18111`. QA has a different project, loopback port and keys. The original DB was never a target. |
| Authentication | The manager generates 36 random bytes per persistent signing secret and independent database passwords. Required Compose variables prevent blank defaults. A decoded QA token lasted 1,800 seconds and remained valid across a server restart. QA user hashes matched bcrypt with cost at least 10. The app uses session storage and sign-out removes the local token. A copied valid bearer token can remain usable until expiry. |
| Synthetic scope | Registration with each of the three staff roles and a non-demo email returned 400. Profile, appointment and triage inputs are restricted in the beta profile. Cross-patient reads and staff listing by a patient returned 403. Unscripted triage returned 400. Chrome exercised a preset with the AI service available and no fallback. Clinical writes and provider edits are excluded from the gateway. |
| Feedback access | Anonymous list returned 401. Two patients, a doctor and a hospital administrator each received 403 on listing and status changes. The system administrator read aggregates and changed all five states. Account IDs are omitted from responses. |
| Input and output | Jakarta validation checks required ratings, category and length. Server checks reject common markup, email markers, URL patterns and long numeric sequences. React displays text without HTML interpolation. Bound JDBC values preserved a test string containing an apostrophe. Invalid status and ratings returned 400. The API checks reject exception details in error responses. No attachments. These heuristics cannot recognize all identifying or sensitive text. |
| Abuse and retention | The author row is locked during duplicate and quota checks. Simultaneous matching submissions returned one 201 and one 409. The sixth report in one hour returned 429. A QA record aged past 30 days disappeared from totals, returned 404 on update and was purged on restart. Cleanup runs hourly. Stopped volumes retain records. |
| Gateway | Verified CSP framing restriction, MIME sniffing protection, foreign Origin rejection (403), unlisted writes and health routes (404), 17,000-byte padding rejection (413) and three burst limits (429). Nginx also sets frame, referrer, permission and cache policies. Only allowlisted API method/path combinations proxy to Spring. The SPA shell is not an authorization boundary. |
| Runtime | All four containers use non-root users and privileged mode is off. Nginx, Spring and FastAPI have read-only roots, temporary scratch storage, no new privileges and all Linux capabilities dropped. PostgreSQL uses its writable volume and default container capabilities. The application DB role cannot create roles or databases and is not superuser. The beta migration limits table writes and allows feedback deletion for cleanup. The initializer remains privileged inside its own database. |

The [QA transcript](docs/day-11/checks.json) records response codes and [browser results](docs/day-11/browser.json) cover user-visible behavior. Nginx accepts up to 16 KiB. Its socket-peer ceilings are 20 login requests/minute with burst 10, 6 registrations/minute with burst 5, 12 feedback submissions/minute with burst 10 and 150 API requests/second with burst 180. These are shared behind a connector. Add appropriate edge controls and stagger invitations. Nginx access logs contain method, status and timing. The proxy removes cookies and Access identity headers before forwarding. Avoid debug logging and restrict Docker, database and provider logs to coordinators.

## Fresh dependency checks

Docker Scout 1.28.0 evaluated the local tester images using `scout cves --format sarif`. The [scan summary](docs/day-11/scan.json) includes exact IDs, users, port bindings and the npm audit. [SPDX inventory counts](docs/day-11/inventory.json) confirm the backend contained 115 Maven package references and FastAPI contained 27 PyPI package references.

| Target | Result |
| --- | --- |
| Packaged Spring Boot application and backend OS | 0 findings |
| FastAPI dependencies and AI image | 0 after remediation |
| Nginx frontend image | 0 findings |
| PostgreSQL image | 0 findings |
| npm audit including dev dependencies | 0 reported across 106 dependencies |

The initial QA AI image reported six findings against bundled pip 25.0.1, one low and five medium. The beta build uninstalls pip after installing constrained dependencies. Both the QA rescan and the final tester image scan returned zero. The final AI suite passed. Scans cover shipped Maven and Python packages, not every build plugin, transient builder or previously released archive. Re-scan any changed build. Any unresolved high or critical exposure blocks access.

## Remaining gates

- The Windows owner check found inherited read rights for local Users and modify rights for Authenticated Users on the new keys and staff files. After owner approval, [all five paths](docs/day-11/permissions.json) were restricted to the owner and SYSTEM. Independent checks confirmed inheritance is blocked, the project ACL is unchanged and the keys remain ignored by Git. This cannot rule out earlier access. Use a trusted host, protect any new round and rotate to a fresh protected round if anyone else could have accessed a key.
- Confirm the organizer, scope, withdrawal process, provider log retention, encrypted storage and authorized disposal date. Feedback is pseudonymous. Automatic cleanup covers feedback only.
- Cloudflare Access, TLS, DNS and live identity policy were not activated. Template YAML and local assertions passed for the invalid placeholder hostname, required Access check, loopback origin and 404 fallback. The cloudflared CLI is unavailable here. Complete CLI validation, owner approvals, access denial tests and off-network checks in [setup](PUBLIC_BETA_SETUP_GUIDE.md) before invitations.
- No unrestricted release, public load test, clinical validation or independent penetration assessment was performed.
