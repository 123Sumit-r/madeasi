# MADEASI V1.1 · Day 29

28 December 2026 · Local implementation and synthetic acceptance complete. **Genuine Razorpay Test Mode acceptance remains open.** Day 30 has not started.

## Outcome

New paid online visits require backend-verified captured payment. No token exists while a slot is held. The patient can recover the order through My Appointments. A verified capture creates one linked appointment, virtual token, original PDF and in-app notification. Physical check-in still belongs to reception. Doctor tasks and the Day 28.3.3 queue language remain unchanged.

The backend calculates INR in paise from the existing doctor configuration. Time-limited holds default to ten minutes or the remaining time before the visit, whichever is shorter. Free visits bypass Checkout, including eligible follow-ups at explicitly enabled hospitals. Family payments preserve separate patient and payer identities. Reception supports cash, manually referenced external collections, and a verified Razorpay flow with a separate arrival action.

Hospital administrators can filter collections and review refunds. System administrators see webhook and payment problems, missing links, transaction history and approval-controlled refund requests. Collected amounts are distinct from bank settlements. Payment terms appear before checkout. Cancellation and emergency leave create review cases. Same-fee moves retain the payment. Fee changes show the difference and stop pending policy approval.

## Integration and configuration

The implementation uses the documented [Orders API](https://razorpay.com/docs/api/orders/create/), [Standard Checkout and verification](https://razorpay.com/docs/payments/payment-gateway/web-integration/standard/integration-steps/), [webhook validation](https://razorpay.com/docs/webhooks/validate-test/) and [normal refunds](https://razorpay.com/docs/api/refunds/create-normal/). Automatic capture must be configured by the merchant.

No owner credentials were available. The original backend therefore keeps online payment disabled and rejects new paid online bookings. **Zero genuine charges, refunds or externally delivered webhooks were tested.** The separate test launcher and intercepted Checkout script supplied synthetic responses only. They are absent from the normal execution path. No live mode, public deployment, external tunnel, fund distribution, commission, deduction or automatic policy refund was enabled.

## Data and service checks

[Migration 26](../../database/migrations/26_local_billing.sql) was applied to the isolated schema first, then once to `mediqueue_db`. Counts before and after were 47 users, 6 patients, 28 doctors, 8 appointments, 0 health records and 0 payments. All eight earlier visits retained null fee snapshots. There were zero orders in the original database after restart. No reset, backfill or historical payment was created.

After explicit owner approval, only Spring was restarted with the unchanged original launcher and existing mail configuration. No test email was sent from the original system. The launcher and Task Scheduler were not edited.

| Service | Last check |
|---|---|
| [Original MADEASI](http://localhost:5173) | HTTP 200 with MADEASI title, loopback |
| Spring Boot on 127.0.0.1 port 8080 | Actuator UP |
| FastAPI on 127.0.0.1 port 8000 | Health ok |
| PostgreSQL | Original database accessible, migration present |
| QA | Test JVM and Chrome preview stopped. Synthetic database kept separate. |

## Validation

See [test-results.txt](test-results.txt) for all 32 acceptance scenarios, commands, limitations and timings.

| Check | Result |
|---|---|
| Spring regression including integration tests | 230 passed, no failures or skips |
| Frontend regression | 86 passed |
| FastAPI | 5 passed |
| Lint and production build | Passed |
| Browser | Patient, reception, hospital and system views passed with test fixtures. Patient layouts at 1366, 820 and 390 pixels. |
| Security | Paid bypass, price manipulation, wrong order, signature changes, unauthorized payer, doctor and other hospital rejected. 22 synthetic PDFs checked. |
| Webhooks and recovery | Signed body, tampered body, replay, reordered events, missing callback, late payment and JVM restart exercised locally. |
| Refunds | Pending, failed, partial and remaining balance, duplicate and over-limit attempts verified with fixtures. |
| Clinical flow | Verified synthetic payment through virtual waiting, arrival, Call Next, prescription, consultation completion and departure passed. |
| Concurrency | Ten paid requests produced one order. Two responses reused it. Eight conflicts. Concurrent confirmations produced one token and receipt. |

**Latency remains open.** The final synthetic paid burst had a 1,194.1 ms p95. An earlier run reached 5,701.7 ms. The independent queue regression measured 309.87 ms first-burst p95 and 237.92 ms warmed p95. The [earlier issue](../day-28.3/PERFORMANCE_REPORT.md) remains against a provisional 300 ms target. Repeat under controlled load, profile doctor-lock wait time and calendar queries, and measure genuine provider latency separately.

## Files changed

* Database — `database/migrations/26_local_billing.sql`.
* Backend under `backend/src/main/java/com/mediqueue/` — new `service/BillingAccess.java`, `BillingController.java`, `BillingGate.java`, `BillingLedger.java`, `BillingReconciliation.java`, `BillingService.java` and `RazorpayGateway.java`. Updated `service/BookingGate.java`, `DiscoveryService.java`, `DoctorCalendar.java`, `EmergencyLeaveService.java`, `FollowUpService.java`, `Reception.java`, `service/impl/AppointmentServiceImpl.java`, `entity/Payment.java`, `security/SecurityConfig.java` and `exception/GlobalExceptionHandler.java`.
* Tests under `backend/src/test/java/com/mediqueue/` — `service/BillingFixture.java`, `service/RazorpayGatewayTest.java` and `integration/ConcurrentAppointmentBookingIntegrationTest.java`. The last change prevents an accidental duplicate synthetic phone number.
* Frontend under `frontend/src/` — `account/Billing.jsx`, `account/payment.js`, `pages/DoctorVisit.jsx`, `pages/dashboards/PatientDashboard.jsx`, `Reception.jsx`, `HospitalAdminDashboard.jsx` and `SystemAdminDashboard.jsx`.
* Frontend QA — `frontend/tests/payment.test.mjs`, `frontend/e2e/day281-queue.cjs` and `frontend/e2e/day29-billing.cjs`.
* Documentation and synthetic screenshots under `docs/day-29/`. No AI source or startup configuration changes.

## Evidence and operating guides

[Synthetic desktop](booking-1366.png) · [Tablet](booking-820.png) · [Mobile](booking-390.png) · [Payment history](payment-history.png) · [Hospital totals](hospital.png). “Configured” in the hospital screenshot describes only the isolated fixture.

[Private setup](RAZORPAY_SETUP.md) · [Architecture](PAYMENT_ARCHITECTURE.md) · [Security](PAYMENT_SECURITY.md) · [Webhook setup](WEBHOOK_SETUP.md) · [Refund policy](REFUND_POLICY.md) · [Reconciliation](RECONCILIATION.md) · [Multi-hospital settlement](MULTI_HOSPITAL_SETTLEMENT.md)

## Remaining decisions and Day 30

Keep Day 29 open for genuine owner-configured Test Mode acceptance. Verify provider-hosted UI and methods, actual successful and failed payments, automatic capture, signed HTTPS delivery, API timeouts, provider-side idempotency, and full and partial test refunds. An approved ingress is needed for external delivery. No production security or regulatory assurance follows from these tests.

The owner must decide cancellation and no-show rules, free follow-up eligibility, emergency-leave refund policy, fee adjustment rules, refund authority, cash returns and settlement ownership. The proposed full hospital-initiated refund is pending approval. Different-fee collections and credits are blocked. The current review workflow relies on manual evidence and escalation for uncertain gateway outcomes. Production also requires provider reconciliation, operational monitoring, retention controls, performance work and merchant onboarding.
