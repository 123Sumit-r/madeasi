# MADEASI V1.1 · Day 29.2 final verification report

**28 December 2026 · Payment reconciled. Genuine webhook delivery remains unverified. Day 30 stays on hold.**

The owner postponed the following tasks to proceed with Day 29.3. Both remain pending.

- [ ] Genuine Razorpay webhook replay and duplicate delivery verification
- [ ] Genuine refund acceptance, including provider settlement of the approved test refund and event verification

The existing ₹500 Razorpay Test Mode order has exactly one captured payment, one confirmed appointment, one inactive virtual token and one PDF receipt. Razorpay and the isolated QA database show **no refunds**. No real funds moved.

The final review started with a read-only transaction on the QA database, including all payment attempts, refund rows and webhook events. It then used authenticated Razorpay Test API GET requests. No new Checkout, payment, manual capture, cancellation, refund, webhook submission or appointment change was initiated during this review.

## 1. Genuine Razorpay Test Mode results

These are provider-created records for a synthetic patient at MADEASI Test Clinic. The hosted Razorpay test bank simulated the bank interaction. The local mock provider held zero records in the acceptance database.

| Check | Result | Evidence |
|---|---|---|
| Test credentials and capture | Verified | The encrypted Test API pair authenticated. The owner confirmed automatic capture. The payment reached captured status without a manual capture request. |
| 21:45 IST order | Passed | Razorpay reported `paid` and 50,000 paise paid, currency INR. The stored order ID, receipt UUID, payment ID, linked order ID, amount and currency matched provider records. |
| Failed attempt | Passed | The hosted bank Failure action produced one failed attempt. Check payment confirmed no visit, token or receipt before retry. The provider subsequently returned the matching failed payment. |
| Recovery and duplicate payments | Passed | The same order was resumed and the test bank returned Success. With browser confirmation interrupted, the local order remained FAILED until Check payment fetched the capture at 20:44:37 IST. The provider listed two attempts, one failed and one captured. Both matched local records. Exactly one successful ₹500 ledger entry exists. |
| Normal browser confirmation | Unverified | This run exercised recovery. A completed, signed browser callback was only demonstrated in the separate synthetic suite. |
| Appointment and virtual token | Passed | One matching appointment, #1, remains CONFIRMED for 28 December at 21:45 IST. The single token T-001 matches its only queue history entry. No check-in, check-in actor or call was recorded. |
| PDF receipt | Passed | One original receipt MQ-1, 28,299 bytes, remains linked to the order. The authenticated download was previously opened and rendered. The test notice, synthetic patient, clinician, appointment, ₹500 total and payment reference matched. The browser's Payment History download matched byte for byte. The final read reconfirmed the PDF header, end marker and unique receipt row. |
| Refund status | Verified, none issued | The provider's [per-payment refund list](https://razorpay.com/docs/api/refunds/) was empty. The payment showed zero refunded, consistent with zero local refund records, zero pending refunds and ₹0 processed. The captured amount remains ₹500. Refund execution and refund event delivery have no genuine test evidence. |
| Separate 20:45 IST reservation | Passed | The hold expired and was released. Razorpay still showed `created` with zero paid and zero attempts. No visit, token or receipt was created. Payment History offered neither resume nor download. |
| Genuine signed webhook | **Unverified** | Zero rows in `billing_events` and zero correlated webhook audit entries. No genuine capture, failure, order or refund event can be attributed to this receiver. The booking was recovered through the payment API. |
| Duplicate provider delivery | **Unverified** | There is no initial signed event against which to verify a genuine replay. The single booking establishes the current count only. |

## 2. Webhook configuration and missing evidence

The owner confirmed the replacement URL, webhook secret update and all six subscriptions in Test Mode. The running QA receiver has a separate, Windows-protected signing secret. A successful local signature check confirms agreement between the local signer and receiver. The dashboard secret and actual Razorpay delivery require a provider-signed event to verify.

```text
https://payments-antivirus-condos-bite.trycloudflare.com/api/payments/razorpay/webhook
```

The earlier hostname was lost after a network interruption. The replacement passed public checks at 21:46 IST, after the payment was captured at 20:44 IST. The active connector's 32 responses at review time consisted of three HTTP 200, five 403, twenty-one 404 and three 405 responses. These totals are consistent with the connectivity checks. They contain no proof of sender identity. The cause of the missing event is undetermined.

Subscriptions confirmed by the owner are `payment.authorized`, `payment.captured`, `payment.failed`, `order.paid`, `refund.processed` and `refund.failed`.

### Close the webhook check without another payment

1. In the same merchant's Test dashboard, locate the existing ₹500 capture around 20:44 IST on 28 December. Compare the order and payment privately. Do not pay again or issue a refund to produce an event.
2. Check delivery history if available. For missing evidence, request a **single replay** of the existing `payment.captured` or `order.paid` event through **Help → Have a query? → Technical Support → Issue regarding Webhooks/API**. Ask whether the event is eligible and whether it can be routed to the current URL. No support request was sent during this review.
3. [Razorpay's replay rules](https://razorpay.com/docs/webhooks/faqs/) require an enabled subscription at the time of the event and an event no older than 15 days. If the signing value changed, a retry of the historical event requires its original signing secret. The application currently validates one active secret. Do not rotate keys, disclose secrets, weaken verification or create a locally signed substitute. If the original event is ineligible, retain the unverified result.
4. Verify the provider's HTTP 2xx delivery, event ID, event kind and time against a signed, completed entry for this exact order. For a genuine duplicate, verify the same event is acknowledged again with unchanged counts for captures, ledger entries, appointments, tokens, receipts and refunds. A replay cannot establish a successful browser callback.

## 3. Synthetic and local verification

These results cover simulated inputs and security controls. They do not establish Razorpay delivery.

| Check | Result |
|---|---|
| Restricted proxy | Valid signed `qa.probe` returned 200. An invalid signature returned 403 and GET on the exact path returned 405. Root, login, dashboard, medical records, health, query strings and trailing slash returned 404. The owner repeated the public and local checks successfully. |
| Backend suite | 231 tests passed, zero failures, errors or skips. |
| Simulated booking and payment races | Passed concurrent holds, identity and amount tampering, direct payment bypass rejection, duplicate callbacks, duplicate webhook processing and order correlation. |
| Simulated recovery | Passed failed and authorized attempts, abandoned and expired reservations, late capture with and without conflict, provider errors and missed callbacks. |
| Simulated refunds | Passed approval scope, duplicate submission protection, failure handling, partial refunds and full refund reconciliation. |
| Browser, receipts and access controls | Passed intercepted Checkout, dismissal, reload, resume, signed verification, history, receipt stability and role isolation. Vite logged an aborted WebSocket during navigation. The subsequent assertions passed. |

The separate fixture used `madeasi_reception_qa_292812` on loopback port 18149 and was stopped after testing. The fixture and browser runner reject the acceptance database. Local evidence remains in `.verification-logs/day29/travel29-2.log` and `.verification-logs/day29/check292.log`. Keep logs private.

## 4. Isolation and repeatable checks

The private UI on `127.0.0.1:5199` uses the regular QA Spring application on `127.0.0.1:18145`. Checkout, verification, webhook processing and reconciliation share `madeasi_reception_qa_29181229/public`. The approved clinic, approved clinician and verified patient are synthetic. Email is mocked. Cloudflare connects only to `127.0.0.1:18146`. The proxy forwards only JSON `POST /api/payments/razorpay/webhook` to the fixed QA origin, with a 256 KiB body limit. Metrics stay on loopback port 18147.

The original UI returned 200, Spring on 8080 reported UP and FastAPI reported ok. Original aggregate checks remained at 8 appointments, 0 payments, 28 doctors, 6 patients, 47 users and 0 health records. No original database writes, application restarts, launcher changes or Windows Task Scheduler changes were made in this acceptance review. Live Mode stayed disabled.

Run from a private PowerShell window as the same Windows user. These commands check the connector and fetch existing evidence without opening Checkout. The optional event ID is entered locally.

```powershell
Set-Location C:\mediqueue
$hook = '.\verification\razorpay-webhook.ps1'
$check = '.\verification\razorpay-acceptance-check.ps1'
powershell.exe -NoProfile -ExecutionPolicy Bypass -File $hook -Action Status
powershell.exe -NoProfile -ExecutionPolicy Bypass -File $check
# Only after a genuine delivery is visible in Razorpay
powershell.exe -NoProfile -ExecutionPolicy Bypass -File $check -MatchDelivery
```

The checker compares both orders, provider payment attempts, local ledger links, token history, PDF presence, signed events and the captured payment’s refund list. For a specific replay, require `dashboardCaptureMatched` to be true on appointment #1. A match to a different event type is insufficient. The checker omits credentials and provider IDs. Blank refund fields on the expired order mean there is no payment to refund.

Keep the active connector available while awaiting a replay. For supervised shutdown, restart and restricted route probes, follow [the webhook runbook](../day-29/WEBHOOK_SETUP.md). Quick Tunnel URLs are temporary. Verify any replacement with `-Action Check` before saving it in Test Mode. Keep the original app private.

**Acceptance decision** — The existing payment, reconciliation, appointment, token, receipt and zero-refund balance are verified. Genuine webhook receipt and replay, a normal successful callback and an approved refund lifecycle remain unverified. Day 30 is on hold.
