# Hospital workflow and security

## Booking and identity review

1. Sign in as the patient. Search for the hospital by location, choose the hospital and doctor, then choose an available date and time.
2. For yourself, keep **Myself** selected. For another person choose **Family member**. Select a prior profile after checking the name, birth date and Health ID, or choose **Add new family member**. The account manages the booking. Medical records belong to the person attending.
3. Only prior bookings made by this account for accountless patients qualify for the selector. A previous check-in is indicated separately. Names are trimmed and compared without case sensitivity together with birth date. A shared phone alone never establishes a match. If several profiles match, verify the intended Health ID. Confirm a separate person only after excluding every displayed match.
4. At reception select **Online** and enter the appointment ID and the booking account's registered number. Verify the person receiving care in person. Confirm arrival once to generate a token. A previous profile selection never skips this step.

### New and returning walk-ins

Use **Walk-in** and look up a returning patient by Health ID and registered contact. Registered records require a verified active patient account. Accountless records require a previous check-in at this hospital. Check the returned name, birth date and ID against the person present.

For a new patient enter their identity and contact number, choose a doctor and available slot, and confirm identity. Before insertion, reception checks exact name, birth date and normalized contact against previous check-ins at this hospital. Review matching identities before continuing. A verified choice reuses the patient row and keeps its existing visits and prescriptions. When uncertain, stop registration and resolve identity with authorized staff. Never select a plausible match to get past a warning.

The server locks the booking account for family creation and serializes new walk-in checks for a hospital and normalized number. It repeats matching before registration. A separate-person decision must reference the current set of matches. The audit log records candidate review at reception, explicit exclusions, selections, registrations and visit actions. Existing duplicates remain intact. Staff can select the verified identity for future visits. There is no transfer or consolidation of historical charts. Different spelling, birth dates or changed contact numbers can still require human review.

## Consultation and departure

- Hospital Admins create, reset and suspend staff for their own hospital. Monitor the queue and set optional arrival and no-show settings under **Reception & queue**. Unconfigured values require manual review. A configured cutoff permits review and never marks someone absent automatically.
- Reception checks in arrivals and calls the next patient in the existing priority and token order. Doctors can pause their availability. They start the assigned consultation, review intake and permitted history, save observations and diagnosis, review the prescription and complete the visit.
- Registered patients retain their account consent controls. For an accountless patient in consultation, reception may record the patient's express decision only after checking the Health ID in person. The assigned doctor can then view this hospital's prior non-confidential summaries and attached prescriptions for this patient. Access ends on withdrawal, clinical completion or the existing one-hour limit, whichever comes first. The desk and booking account receive no history grant. Record a withdrawal immediately.
- Completion alerts reception. A completed consultation blocks the next call until reception confirms departure. Review outstanding handoffs first. The departure warning allows a patient to leave without a recorded delivery and closes desk access.

## Prescription handoff

Registered patients open **My Prescriptions** under their own history. For an accountless patient use **Prescription handoff** on the completed visit. Check the person, appointment number, token and Health ID, then re-enter the Health ID and confirm in-person identity. Only the issuing hospital's active reception staff can open the current issued version during this window.

**Print prescription** opens the PDF viewer. Use the viewer's print control. **Download prescription PDF** creates a local file. Both contain clinical information. Use an authorized workstation and a private printer, collect the output promptly, close the viewer and secure any saved copy under hospital procedures. After actual delivery the same staff member selects **Confirm prescription handed to patient**. Each output request records its purpose and actor. A separate timestamped receipt records delivery. A request cannot establish that a physical printer succeeded.

The appointment, patient, Health ID, clinician, site, completed record and prescription version must agree. Drafts, superseded or cancelled versions and previously handed versions are unavailable to reception. The API allows no clinical edits through the desk. A replacement needs its own receipt. After departure, escalate reprints or corrections to the issuing clinician. There is no public link, QR code or outbound delivery.

## Staff credentials

Give the one-time displayed temporary password privately to the intended staff member, then dismiss it. Reset access if it was lost or disclosed. A reset invalidates existing sessions and requires a new password before access. The application stores a BCrypt hash. Temporary credentials have no time limit by default, so an unused secret can remain usable indefinitely. An approved positive `ACCOUNTS_RECEPTIONIST_TEMPORARY_MINUTES` setting applies to future creation and reset. The default was preserved pending a product decision. Test with mock mail only.
