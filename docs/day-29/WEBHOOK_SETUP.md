# Signed webhook delivery

The handler is `POST /api/payments/razorpay/webhook`. The approved temporary QA tunnel is independent of the original MADEASI server and the beta template. Do not point a tunnel at the original app, its backend or the QA backend directly.

## Temporary Cloudflare Quick Tunnel

Use a private Windows PowerShell session as the same Windows user on this machine, from `C:\mediqueue`. The helper uses the verified portable cloudflared binary and the existing QA classpath under the ignored `.verification-logs` directory. No scheduled task or Windows service is involved.

```powershell
Set-Location C:\mediqueue
$hook = '.\verification\razorpay-webhook.ps1'
powershell.exe -NoProfile -ExecutionPolicy Bypass -File $hook -Action Status
powershell.exe -NoProfile -ExecutionPolicy Bypass -File $hook -Action Check
```

Status prints the current URL. Check validates the fixed loopback origin and makes certificate-verified HTTPS requests to the generated hostname using its public DNS address. A signed, unrecognized probe returns 200 without creating any financial record. The same route rejects a well-formed invalid signature with 403. A browser address bar sends GET, which must return 405. Nonmatching paths, including a trailing slash or query string, must return 404.

**Scope** — The only tunnel origin is the restricted proxy at `127.0.0.1:18146`. It accepts HTTPS-forwarded JSON POST bodies up to 256 KiB at the exact path, limits requests and forwards only the raw body and Razorpay signature and event ID headers to the private QA backend at `127.0.0.1:18145`. The public responses have no backend body. Metrics stay on loopback. The [Day 29.2 acceptance environment](../day-29.2/REPORT.md) uses the application with mock mail and database `madeasi_reception_qa_29181229`. Before Test API activation it accepts only correctly signed `qa.probe` events. The simulated provider runs separately. A connectivity check cannot prove payment reconciliation.

**Secret** — The existing 32-byte signing secret is protected with Windows DPAPI for the current user and supplied as `RAZORPAY_WEBHOOK_SECRET` to the isolated JVM. Keep it unchanged when editing the URL. Turn off clipboard history and sync before copying. Run the command below only if the dedicated [Razorpay Test Mode webhook](https://razorpay.com/docs/webhooks/setup-edit-payments/) requires re-entry. Clear the clipboard immediately after pasting. Never paste the value into a terminal, chat, source file or screenshot. The helper never prints it. Do not reuse the test API key secret.

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File $hook -Action CopySecret
# After pasting in the dashboard
Set-Clipboard -Value ''
```

**Shutdown and restart** — Disable the temporary webhook in Razorpay first. Stop closes only the managed connector, preview, proxy and QA JVM. Start reuses the seeded database, the existing Windows-protected secrets, local DB environment, compiled application, built preview and portable binary. Allow time for DNS publication. Each [Cloudflare Quick Tunnel](https://developers.cloudflare.com/tunnel/get-started/quick-tunnels/) gets a temporary URL. Edit the existing dashboard webhook after each restart. Use `-Action Activate` to load verified Test API credentials while retaining a healthy tunnel. If publishing alone failed and the QA backend and proxy are still running, use `-Action Publish` to retry.

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File $hook -Action Stop
# Later, when another test window is needed
powershell.exe -NoProfile -ExecutionPolicy Bypass -File $hook -Action Start
```

## Dashboard and verification

1. Select Test Mode, then Accounts & Settings → Webhooks. Edit the existing QA webhook. Use the full URL from Status after Check passes. Keep the original app and the beta tunnel separate.
2. Keep the private webhook secret distinct from the API key secret. Subscribe to `payment.authorized`, `payment.captured`, `payment.failed`, `order.paid`, `refund.processed` and `refund.failed`.
3. [Validate delivery](https://razorpay.com/docs/webhooks/validate-test/) using X-Razorpay-Signature over unmodified bytes. JWT is unnecessary. A unique SHA-256 digest and X-Razorpay-Event-Id, if present, suppress replays. A failed claim or a stale in-progress claim can be retried. A duplicate completed event is acknowledged without another booking. New events trigger authoritative fetches, including [order payments](https://razorpay.com/docs/api/orders/fetch-payments/) when the payment ID is absent.
4. Confirm Test dashboard delivery and matching processing state in the isolated environment. Track failures in Payment monitoring. If network delivery fails, check the order manually, repair ingress and request redelivery. Keep any previously active secret available securely for operations during rotation. The handler currently accepts one active webhook secret.

The original Day 29 run used synthetic HMAC-signed JSON, an invalid signature, duplicate and reordered events, and test-only provider responses. On 28 December 2026 the temporary public HTTPS tunnel passed the signed no-op (200), invalid signature (403), GET (405), and nonmatching path (404) checks. The [Day 29.2 report](../day-29.2/REPORT.md) records the subsequent genuine Test Mode capture and the separate status of provider deliveries.

If Windows loses connectivity and Cloudflare reports a missing tunnel, use `-Action Republish` with the QA backend and proxy running. It replaces the dead connector after local checks. Wait for the final successful public checks before using the hostname. A running connector alone cannot establish DNS availability.
