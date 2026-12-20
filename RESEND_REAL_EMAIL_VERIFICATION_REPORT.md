# Day 13 · Live Resend authentication

## Later read-only reconciliation | 18 December 2026

The approved recovery alias matched one active, email-confirmed patient in the beta database and no original account. The beta audit now records one password change, a later successful login and no active recovery link. Private seed files contain no matching password. The application routing check passed without sending. No new real messages were requested during the [original application integration](LOCAL_AUTHENTICATION.md). The prior handoff below predates this evidence. Do not replay an approval or infer Gmail placement from an audit row.

**18 December 2026 · In progress.** The test uses the [actual V1.1 application](http://127.0.0.1:18113), the backend dashboard file, the approved Gmail destination and synthetic patient identities. No other provider key or standalone command is used for live delivery. Results here refer only to this dashboard-key run.

## Delivery ledger

| Purpose | Application and provider | Recipient or account evidence |
| --- | --- | --- |
| Forgot password | React form → Spring Boot HTTP 202. Resend returned HTTP 200 with a message ID. One send. | Owner confirmed receipt in Gmail Primary. |
| Password changed | Approved once, after a successful reset. | The first link expired unused. No notice triggered. |
| New patient verification | React registration HTTP 201. Resend HTTP 200 and ID. | Patient created. Owner confirmed Gmail receipt. |
| Replacement verification link | React resend HTTP 202. Resend HTTP 200 and ID. | Owner confirmed Gmail receipt. First link revoked. Replacement still unused. |
| Email verified | Approved once on successful confirmation. | Pending. |
| Welcome | Approved once on first confirmation. | Pending. |

HTTP 202 is the generic application response. HTTP 200 with an ID is Resend acceptance. Neither proves Gmail placement. The owner confirmed Primary delivery of the first reset and approved one fresh recovery link after the registration test. That fresh request is still on hold. Automatic retries and any other recipient remain prohibited.

The first reset expired unused at 17:12:29 IST. The live database showed no password-change event. A new link is needed to continue. The generated original demo password is not retained by the verification tools. Old-password failure can be checked live only if the owner still has it. Do not share links, logins or credentials.

## Current handoff

The active delivery scope is registration only. The new synthetic patient has no verification timestamp or recorded login yet. The first link was revoked when its replacement was issued. The replacement expires on 19 December 2026 at 17:13:55 IST. The interactive Chrome session has a shorter lifetime. Open the latest verification link in the same signed-in tab, then choose **Verify email**. Keep all URLs private. The two remaining registration notices require successful confirmation. After verification and the fresh login check, switch to the separately approved recovery session for the original account.

## Regression and security

| Suite | Passed | Failed |
| --- | ---: | ---: |
| Spring Boot | 144 | 0 |
| PostgreSQL account integration | 4 | 0 |
| React | 12 | 0 |
| FastAPI | 5 | 0 |
| **Total** | **165** | **0** |

All 158 previous cases remain. [Suite totals](docs/email-integration/dashboard-regression.json) exclude browser checks, service health, lint, the production build and PowerShell input checks. A disposable database and mock transport verified both token lifetimes, expiry rejection, replay rejection, new login, old credential rejection, response equivalence and request limiting.

A separate private QA stack used local Mailpit only. [Browser tests](docs/email-integration/browser.json) and [combined checks](docs/email-integration/combined.json) covered appointments, feedback and all six templates. [Verification](docs/email-integration/verification.json), [recovery](docs/email-integration/recovery.json) and [role checks](docs/email-integration/staff.json) covered concurrent single use, session invalidation, replacement tokens, staff access control, 429 handling and local inbox outages. [Five QA services](docs/email-integration/qa-health.json) passed restart checks. QA was stopped afterwards. [Four development services](docs/email-integration/resend-health.json) were healthy without Mailpit. The release archive hash matched.

The [launcher](verification/resend-local.ps1) accepts only one scope at a time. The [backend](backend/src/main/java/com/mediqueue/email/SupervisedEmailService.java) consumes its one-time allowance before contacting Resend. The key file is restricted, ignored and untracked. See the [security report](EMAIL_SECURITY_VERIFICATION_REPORT.md) for the log and bundle checks. No database or backend port is published. General delivery requires a verified sender domain and separate approval. Day 14 and Day 15 are on hold.
