# Reconciliation runbook

Patients can reopen **My Appointments → Payment History** after closing the browser or losing a connection. Choose Check payment first. Resume payment explicitly checks the existing order, and opens Checkout only for a usable pending or failed reservation. Never ask someone with an authorized, captured or uncertain payment to pay again.

Hospital billing is scoped by site. Filters use IST date, doctor, method, status, appointment, receipt or payment ID. Amounts are gross captures including cash and test transactions. Net is gross less processed refunds attributed to the original payment date. Refund history carries separate dates. Pending money and failed attempts are distinct. These are operational collections, not bank settlements.

System Admin → Payment monitoring lists webhook problems, failed attempts, missing payment links, review reasons, refunds, per-site summaries and recent audit transitions. Use the order UUID to correlate database records. No clinical details are needed.

| Observation | Action |
|---|---|
| Missing callback or network interruption | Use Check payment to fetch order attempts. An authorized payment must wait for capture. |
| Captured, no appointment | Check order, time, association, price and availability. Interrupted confirmation is retried. A conflict enters review. For an unexpired paid walk-in, verify physical arrival. |
| Expired with capture | Revalidate under locks. If unsafe, review the payment for an approved refund. |
| Paid appointment missing verified link | Investigate the new fee snapshot and payment association. Escalate. Never fabricate a payment or new token. |
| Duplicate callbacks, events or payments | Replays resolve to existing records. A second captured payment ID is a review alert. Match both against the Test dashboard and investigate separately. |
| Amount mismatch, unknown order creation or external refund | Stop payment attempts. Match order receipt UUID, amounts, payment and refund IDs in the dashboard. Retain audit evidence. No automatic override is supplied. |
| Pending or failed refund | Re-fetch status. A submission without a provider ID stays reserved for review. Match its receipt with a signed refund event. Escalate unresolved outcomes. |
| Failed webhook | Correct endpoint or signature configuration and request redelivery. Check the current provider record independently. |

Review open exceptions daily. Retain evidence without patient or credential details. No automatic settlement import, mass retry, external bank reconciliation or direct transaction edits are provided. A production service will need pagination, durable alert delivery, background polling and an approved workflow to close manually resolved cases.
