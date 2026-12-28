# Payment architecture

## Booking and recovery

The original local accounts application reads the doctor's site-specific decimal fee. The only added charge is ₹0. An unknown or negative fee is rejected. The browser echoes the displayed price for stale-quote protection. The backend recalculates an exact long in paise under the doctor's lock. ₹500 becomes 50000 paise. No extra emergency surcharge is applied.

An explicit zero uses the existing appointment service directly. A zero-price follow-up requires a hospital opt-in in `billing_free_followups`, an open RECOMMENDED or OVERDUE recommendation for the same doctor, and the existing authorized recommendation link for the actual patient. All sites start without that opt-in. A paid visit can use any visit type offered by the schedule.

`/api/v1/billing/quote` → `POST /api/v1/billing/orders` → [Razorpay Orders API](https://razorpay.com/docs/api/orders/create/) → [Standard Checkout](https://razorpay.com/docs/payments/payment-gateway/web-integration/standard/integration-steps/) → `POST /api/v1/billing/{ref}/verify`. The test checkout script loads on demand. Razorpay controls available methods. The UI provides no custom card or banking fields.

The doctor lock, patient/time advisory lock, slot recheck and unique partial indexes protect the reservation. One active reservation per doctor/time, patient/time and follow-up. The server commits the draft before calling Razorpay, then stores the returned ID. Duplicate intent uses the existing hold. Expiry is checked against database time, both on demand and by a sweep. The public calendar excludes active holds. A reservation produces no appointment. An order-creation timeout requires review.

Callback, status check and signed events converge on an authenticated [payment lookup](https://razorpay.com/docs/api/payments/fetch-with-id/). Capture is recorded before admission. A second transaction locks and rechecks the order, current association, schedule, eligibility, amount and conflicts. Only this transaction can observe CONFIRMING. It calls the existing booking service, links the existing payments ledger, stores one original PDF and creates in-app notifications. A rollback retains the capture for review. A recovery job revisits interrupted online CAPTURED states. Late payments enter the same validation and never evict another booking.

The online token stays virtual until reception checks arrival. A family payer receives financial access. The appointment and records stay with the actual patient. The separate family consent rules still apply. New identities are persisted during reservation, so an abandoned payment may leave a profile. Select that profile on return.

## Walk-ins

`/api/v1/reception/billing` is scoped to the signed-in receptionist and site. Manual cash and external references are staff attestations. External references are unique per hospital. Neither is gateway verified. The receptionist records payment and confirms arrival together in the existing walk-in flow. For Razorpay, the desk reserves, verifies and separately acknowledges physical arrival before issuing a token. Walk-in registration still works without an online patient account. Doctors have no billing endpoints or UI.

## Persistence

Apply [migration 26](../../database/migrations/26_local_billing.sql) once. Existing appointments retain a null fee snapshot. No payment or receipt is fabricated. New online fee snapshots identify missing payment links. The new tables hold reservations and orders, restricted booking drafts, provider attempts, event receipts, refunds, original PDF bytes, audit transitions, rate counters and free follow-up flags. Legacy writes are blocked locally. Day 29 ledger entries are excluded from the general legacy payment entity. Keep the local database migration in place when rolling application versions back. Never roll an unpaid booking endpoint back into service while accepting payments.
