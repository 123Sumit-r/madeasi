# Acceptance checklist · Day 28.3

Checked rows have evidence from this audit, including automated browser and API exercises. Unchecked rows need further manual validation. Run any write scenario only with synthetic patients on a separate mock-mail QA instance. Keep the original application read-only during verification.

## Local application

- [x] Confirm the original frontend opens, both backend health endpoints respond and a signed-out patient snapshot returns 401.
- [x] Refresh the existing authorized patient dashboard. Check both upcoming cards, separate doctors, schedule, pending values, travel controls, fresh timestamps and live connections.
- [x] Compare database counts and verify that the isolated backend is no longer listening.

## Patient, family and booking

- [x] Register in QA, verify the synthetic account, sign in, check Health ID, search by hospital and choose a doctor.
- [x] Reserve a valid slot, contend for it from several clients and confirm one assignment. Reject past, invalid, unavailable, suspended and leave-blocked choices.
- [x] Attempt another doctor at the same patient/time and verify rejection. Book a different date successfully.
- [x] Link an existing identity with approval, book for family, verify the actual patient, independent travel and queue state, and enforce clinical consent and unlinking.
- [x] Dismiss a cancellation, then confirm it. Check one notice and disappearance of tracking. Reschedule a valid visit and reject changes after arrival.
- [ ] On a disposable instance, interrupt the browser between accepting a booking request and receiving the response. Verify history before retrying and check the single token and reservation in both outcomes.

## Queue, reception and networking

- [x] Compare same-day, tomorrow and later visits. Save travel, reload and simulate clinic midnight. Confirm the same token continues into live tracking.
- [x] Mix online and new and returning walk-ins. Verify reception activation, duplicate checks, Call Next contention and one current patient.
- [x] Exercise skip, later arrival, restoration, authorized priority, pause/resume, changed thresholds, manual review and configured no-show rules. Confirm operational audit evidence.
- [x] Exercise delay, partial and full leave, withdrawal and an unaffected visit. Check that stale notices no longer give an obsolete departure command.
- [x] Block the socket, check the stale state and REST-synced change, recover once, and compare independent sessions. Test 503 on reload, focus recovery, expiry and logout.
- [ ] Repeat overnight on a physical phone with device sleep, network switching and background tab throttling. Verify recovery before relying on travel advice.

## Clinical, laboratory and administration

- [x] Verify that reception assigns the correct patient. Edit an examination, trigger the unsaved warning, save without diagnosis and reload. Finish with diagnosis, with and without prescriptions.
- [x] Verify completion notification, departure, patient separation and the next assignment. Check health record tabs, historical access, PDF permissions and family privacy.
- [x] Order tests, collect samples, update timing, process, prepare, verify, release and revise. Confirm delayed and urgent workflows, one private release notice, restricted downloads and required-report readiness before patient-initiated follow-up.
- [x] Exercise system and hospital approval, correction, rejection, staff restrictions, suspension, retained records and reactivation.
- [x] Check mobile, tablet and desktop examples, keyboard login navigation, messages, controls, empty views and responsive clinical screens.
- [ ] Check every role with a screen reader, high zoom, minimum contrast measurements, touch-only input and a low-bandwidth physical device.
- [ ] Repeat inbox delivery and dedicated legacy environment checks only in their isolated test infrastructure. Never send test messages to real patients.
