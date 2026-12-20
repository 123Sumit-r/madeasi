# Day 13 · Email security verification

**18 December 2026 · Supervised Resend session.** Windows DPAPI and ACL checks passed. The key and inbox were handed to the backend through stdin and a temporary memory file removed before Spring Boot started. Docker configuration and the browser receive no mailbox or key. The frontend uses only a synthetic ID. A value-suppressing comparison against the saved credentials found no matches in the production client assets or application logs. A privileged host operator can still read process memory.

The [controlled service](backend/src/main/java/com/mediqueue/email/SupervisedEmailService.java) limits sends to one attempt per approved template on the paired account. Its log output contains an event label, HTTP status and acceptance only. Registration, replacement verification and reset each received HTTP 200. The initial verification token was revoked. Real inbox action results are tracked [separately](RESEND_REAL_EMAIL_VERIFICATION_REPORT.md).

## Dashboard-key regression

The dashboard file was ignored by Git. No private files were tracked. An in-memory scan found no saved key or destination in the production bundle, running service metadata or up to 1,500 recent log lines per development service. The log check included the synthetic alias, raw link fragments, bearer and JWT patterns. This sample cannot establish the absence of all sensitive data. The private dashboard file is plaintext with owner and SYSTEM access. The launcher validates it and keeps the destination encrypted separately.

The [new tests](docs/email-integration/dashboard-regression.json) verify the 15-minute and 24-hour challenge periods in a disposable database, rejection after expiry, matching forgot responses for known and unknown accounts and HTTP 429 after the peer limit. The isolated browser tests cover old credentials and sessions after reset, single-use consumption and suppression. No exposure or unsolicited real mail is required for these checks.

## Earlier synthetic checkpoint

## Controls checked

| Control | Observed result |
| --- | --- |
| Credential boundary | The server selects the provider. Local development and QA used SMTP. Neither web client nor backend container had a Resend API key configured. A synthetic marker injected at Vite build time, the API key variable name and the provider endpoint were absent from the output. |
| Local secret storage | The Windows private directory had protected permissions with no grants outside the owner and SYSTEM. [The helper](verification/resend-local.ps1) passed an encrypted round trip with randomly generated test data, checked the resulting ACL and removed its temporary file. The real secret file has not been created or verified. |
| Git and content checks | Git reported zero tracked private files under the checked secret paths. Ignore checks covered the encrypted file, backend environment and local Resend environment. A value-suppressing scan of 368 source, configuration, documentation, evidence and compiled asset files found zero matches for the tested Resend key, JWT and raw authentication link patterns. |
| Logs and screenshots | The local checks did not print message bodies, tokens, credentials or private addresses. No tracked synthetic secret matched the sampled 1,500 log lines per service in the [browser run](docs/email-integration/combined.json). Screenshots were limited to masked synthetic UI states. No Gmail, Mailpit inbox, key entry or Resend dashboard screenshots were taken. |
| API responses | The provider interface returns a boolean. The REST adapter discards provider error bodies, requires an ID on success and does not redirect. The standalone probe reports HTTP status, a validated UUID and a restricted delivery event when available. The application has no public email-test endpoint. |
| Recipient restrictions | A generated patient alias must match exactly. The paired recipient is supplied only by backend configuration. Wrong aliases, staff addresses, invalid addresses and injected headers were rejected in local tests. The first-message command also requires the default sender, a Gmail destination, the approved origin and explicit delivery authorization. |
| Transport failures | [Mocked provider checks](backend/src/test/java/com/mediqueue/email/ResendEmailServiceTest.java) cover missing and invalid keys, invalid sender, no approval, wrong recipient, redirects, missing receipt, network interruption, timeout, server failure, quotas and rate limiting. Retries reuse the message and idempotency key. No alternate real provider is selected. |
| Link safety | [Recovery](docs/email-integration/recovery.json) and [verification](docs/email-integration/verification.json) check generic responses, per-peer and account controls, expiry, replay, replacement, concurrency, revoked or wrong-purpose challenges, incorrect account and old-session rejection. Login and signup are outside the generic recovery-response guarantee. |
| Data minimization | Templates use fixed account messages and local links. The QA harness checks both body formats for warnings, alias disclosure, selected clinical terms, synthetic identifiers, link purpose and expiration. Only challenge messages contain authentication links. |

## Limits and operational decisions

No secret scan proves absence of all sensitive content. The checks were scoped to selected working files, generated assets and recent logs. They did not scan Git history, external telemetry or a real provider's retention systems. Keep SMTP and HTTP tracing disabled, keep the isolated inbox private and never share raw links. A privileged Docker operator or a process running as the Windows user can access runtime secrets.

The default Resend sender is restricted to the [account's own email](https://resend.com/docs/knowledge-base/403-error-resend-dev-domain). Account ownership, actual key permissions, external filtering, tracking and recipient-side behavior require developer confirmation. The [live-test procedure](RESEND_SETUP_GUIDE.md) calls for a separate authorization for the six workflow emails. The independent probe does not switch the running app to Resend. No public tunnel or new inbound port is required.

Rate limits, the retry cooldown and the worker queue are process-local. Exactly-once delivery across restarts is not guaranteed. The previous Mailpit scanner discrepancy remains open. Dependency reassessment and production security sign-off remain separate work.
