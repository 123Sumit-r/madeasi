# Multi-hospital ownership

Day 29 uses one private test configuration. Every order, payment and receipt is assigned to its hospital. Hospital-level reporting is an accounting view. It does not distribute funds or prove settlement to any hospital.

Before a production decision, identify the merchant of record, onboard every hospital, verify business identity and KYC, obtain bank-account authorization, and agree which entity owns patient receipts and settlements. Evaluate independent merchant accounts and Razorpay Route with linked accounts against the contracted product, eligibility and applicable rules.

The owner must approve any commission, taxes and rounding, settlement timing, fee allocation, chargebacks, transfers and reversals, reserves, cash reconciliation, refunds and responsibility for negative balances. Design per-merchant key separation, event routing, reconciliation of payment and transfer IDs against bank settlement reports, exception handling and independent audit access. Complete a reviewed pilot before enabling live operations. No fund transfer, Route instruction or platform deduction is implemented.
