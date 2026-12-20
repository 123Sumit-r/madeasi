# V1.1 authentication security assessment · 18 December 2026

**READY WITH LIMITATIONS for the isolated synthetic lab. Public activation ON HOLD.** The assessment covers code review, local regression, role checks, Mailpit and image scans. It provides no authorization for external access or real patient data.

## Transactional email follow-up

The [Resend configuration](RESEND_SETUP_GUIDE.md) requires explicit approval, one synthetic patient and one paired inbox. No live key or send was used. The optional override changes the network boundary by adding outbound access for the backend. It is absent from the running local project. The normal manager uses Mailpit only. The registration message now carries the verification link. The welcome notice follows successful confirmation and contains no challenge.

The [backend tests](docs/email-integration/backend.json) cover provider errors and in-process retries with the same idempotency key. The [QA recovery](docs/email-integration/recovery.json) and [verification](docs/email-integration/verification.json) runs repeated the outage and log sampling checks. Retention by an external provider and actual inbox delivery remain untested. The original assessment and scan below describe the earlier Day 13 checkpoint.

## Trust boundaries

The Day 11 beta continues on 18111. The new development and QA projects each use a dedicated PostgreSQL volume, private network, database credentials, persistent JWT key, gateway and inbox. Only Nginx and the Mailpit test UI are published, on loopback. SMTP, PostgreSQL, Spring Boot and FastAPI have no host port. Mailpit runs without root privileges in a read-only container with temporary storage and no configured relay. No real SMTP credentials were used.

The four new private files inherited owner and SYSTEM access only. Git ignores the private directory. A privileged local Docker operator can still inspect the environment. Anyone with access to the loopback mailbox can read the authentication messages and initiate a staff reset. Use a trusted single-user machine. Never tunnel, forward, screenshot or share the inbox. A loopback test inbox is unsuitable for remote testers.

## Authentication decisions

The [Day 12 review](PASSWORD_SECURITY_REPORT.md) covers password validation, the 15-minute reset secret, bcrypt, URL handling and JWT invalidation. A reset does not set email ownership or change account roles. Day 13 re-executed [recovery](docs/day-13/recovery.json) and exercised password changes for [three staff roles](docs/day-13/staff.json). A staff login was checked before and after email confirmation. Original synthetic QA staff passwords were restored through independent one-use resets.

Migration 06 adds `email_verified_at` and `email_version`. A non-null timestamp is evidence of a successful challenge. Initial migration retained 30 QA users, nine patients, and populated zero timestamps. Previous administrative `is_verified` values are never taken as email proof. The database trigger clears evidence, increments the version and revokes outstanding reset and verification links on any email change. Changing back cannot revive an old challenge.

The V1.1 accounts profile is paired with the beta synthetic input restrictions. Signup only accepts generated patient addresses and identifiers. Profile creation participates in user registration. Welcome mail is queued after commit so a delivery failure leaves a recoverable restricted account. Signed-in pending patients can use their own minimum session details, verification status and the explicit confirmation action. The public login, registration, recovery and resend endpoints retain their respective checks. The Spring authorization rule denies patient access to other application APIs until the current database state permits it. The audit API separately requires an administrative role. Tokens issued before verification gain ordinary patient access only after database confirmation. The application ignores a caller-supplied user ID on status requests.

Existing staff keep access according to their provisioned role and active state. The ordinary beta gateway blocks account creation by administrators. The retained role-controlled administrative review flag is independent of email ownership. A restricted System Admin overview returns boolean statuses only. Neither the overview nor any administrative toggle provides a verification secret or an email confirmation override.

## Challenge lifecycle and evidence

Verification uses a separate table, 256-bit random secret, SHA-256 digest, 24-hour database expiry, user and email-version binding, row locking, a conditional single-use claim and hourly expiry cleanup. A received link requires the same account's authenticated session plus an explicit button press. Email preview GET requests do not change account state. Confirmation does not imply identity or professional registration.

The [verification run](docs/day-13/verification.json) exercised pending restrictions, foreign-account and wrong-purpose tokens, invalid and expired links, email changes, resend suppression, 429 throttling, SMTP failure recovery, separate-tab login, concurrent confirmation (204 and 400) and replay rejection. The [combined browser run](docs/day-13/browser.json) checked protected workflows and feedback. No unexpected page or HTTP error remained. The [combined checks](docs/day-13/combined.json) record clean URL state. Sampled recent container logs contained none of the tracked test secrets. This is a bounded check, not an exhaustive forensic review.

In-process counters limit resends to one per minute and four per 15 minutes per email, plus 40 per peer in 15 minutes. Confirmation allows 12 attempts per account per 15 minutes. Status allows 240. Resend uses asynchronous account lookup and generic 202 messages. A queue at capacity can silently suppress a request. No constant-time claim is made. A failed delivery revokes that challenge. The mail worker is in-memory and process restarts reset counters. Distributed throttling, durable delivery, audit retention and operational alerting remain future work.

## Fresh dependency and container scan

[Docker Scout 1.28.0 and npm audit evidence](docs/day-13/scan.json) includes the actual runtime IDs, 125 packaged Maven references and 27 Python references. The npm audit reported zero vulnerabilities. Backend, Nginx, PostgreSQL and FastAPI images each reported zero. The [QA and development comparison](docs/day-13/parity.json) checks the backend JAR, Nginx configuration and shipped frontend assets, FastAPI source files, PostgreSQL executable and Mailpit image. It is not a full proof of byte-identical container filesystems.

**Mailpit has one raw HIGH finding.** Scout associated [CVE-2023-42821](docs/day-13/mailpit-finding.txt) with `github.com/gomarkdown/markdown@0.0.0-20261210213449-dd9b72e27da7` and treated every version as affected. The [Go vulnerability database](https://pkg.go.dev/vuln/GO-2023-2074) and [upstream advisory](https://github.com/gomarkdown/markdown/security/advisories/GHSA-m9xq-6h2j-65r2) identify versions before `v0.0.0-20230922105210-14b16010c2ee`. The installed pseudo-version postdates the fix. This is a likely range-matching false positive. The raw HIGH is retained without suppression. No exploit testing or unconditional clearance is claimed. Reconcile it before any wider use. Keep Mailpit local in every case.

No external authentication provider, cloud service, live email routing, remote traffic, public URL or physical mobile test was used. A future external release requires explicit owner approval and a separate review of email delivery, identity policy, monitoring, storage and access controls.
