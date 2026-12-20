# Day 13 · Email delivery tests

**18 December 2026 · Dashboard-key run.** The approved reset form returned HTTP 202. Resend accepted exactly one submission with HTTP 200. The owner confirmed Gmail Primary receipt and subsequently confirmed both registration messages arrived. See [current live results](RESEND_REAL_EMAIL_VERIFICATION_REPORT.md) and [165 passing automated cases](docs/email-integration/dashboard-regression.json).

## Earlier 158-test checkpoint

The new run passed 139 backend, two account integration, 12 frontend and five AI cases, totaling **158/158**. Frontend lint and production build passed. [Four services](docs/email-integration/resend-health.json) were healthy with Mailpit off.

## Earlier 151-test checkpoint

## Message transport

- The isolated backend reached `api.resend.com` over TLS 1.3. An anonymous HEAD request to `/emails` returned HTTP 405. This verifies a TLS connection and HTTP response only. No credential, recipient or email body was supplied.
- A standalone backend container with networking disabled passed the fixed-message dry run. A mocked HTTP client exercised Resend's [send endpoint contract](https://resend.com/docs/api-reference/emails/send-email). The tests use a synthetic key and inspect the request without logging it.
- The [setup instructions](RESEND_SETUP_GUIDE.md) cover protected configuration, the approved account restriction and shutdown. The intended test sender is `MADEASI <onboarding@resend.dev>`. The exact subject and body are fixed in [ResendProbe](backend/src/main/java/com/mediqueue/email/ResendProbe.java).

## Template checks

| Subject after the MADEASI prefix | Local Mailpit result | Gmail |
| --- | --- | --- |
| Reset your password | Multipart content, local single-use link and 15-minute expiry passed | Pending |
| Password changed | Sign-in link, prior-session notice and no challenge passed | Pending |
| Verify your email | Initial signed-in confirmation link and 24-hour expiry passed | Pending |
| New verification link | Replacement link and 24-hour expiry passed. The old challenge failed. | Pending |
| Email verified | Separate confirmation and token-free sign-in link passed | Pending |
| Welcome to MADEASI | Separate post-confirmation welcome and token-free link passed | Pending |

The [Chrome and Mailpit checks](docs/email-integration/combined.json) examined both text and HTML, branding, security warnings, selected sensitive terms and links. The harness removed challenge values before rendering the HTML offline. All six messages fit 320, 390 and 768 CSS pixels with visible actions and a body font of at least 16 pixels. These 18 checks used Chrome. Native Gmail, physical phones and inbox filtering remain untested.

## Authentication, delivery failures and regression

The [verification run](docs/email-integration/verification.json) recorded 46 HTTP outcomes. It covered pending-user restrictions, cross-account denial, explicit confirmation, expiry, replay, address changes, resend cooldown, suppression and 429. A registration remained recoverable through a fresh resend after the QA inbox outage.

The [recovery run](docs/email-integration/recovery.json) recorded 25 HTTP outcomes. It checked generic responses, hash storage, expiry, malformed and replaced tokens, simultaneous consumption with one success, old password rejection, JWT invalidation, replay rejection and successful new login. A failed send revoked its link. A new request after recovery delivered successfully.

The [four-role browser flow](docs/email-integration/browser.json) reported no browser errors. It exercised booking, rescheduling, cancellation, rebooking, triage, feedback and administrative resolution. The old session failed after password reset and appointment history remained available.

| Suite | Previous passing | Baseline passing |
| --- | ---: | ---: |
| Standard backend | 131 | 133 |
| Isolated account integration | 2 | 2 |
| Frontend | 11 | 11 |
| AI service | 5 | 5 |
| **Total** | **149** | **151** |

The [backend summary](docs/email-integration/day13-final-backend.json) contains 135 tests across 36 suites without skips, errors or failures. A fresh PostgreSQL 17 cluster on loopback hosted the two disposable test databases. The [new test cases](backend/src/test/java/com/mediqueue/email/ResendEmailServiceTest.java) exercise the exact probe and rejection of invalid sender or key configuration and HTTP 401. Frontend lint and the Vite production build passed. Browser, template and Docker checks are separate from the 151 cases.

Both [development](docs/email-integration/health.json) and [QA](docs/email-integration/qa-health.json) had five healthy services before QA was stopped. The existing development app stayed online. The refreshed backend and layout were exercised in QA and a separate probe image. No live key was injected into either project.
