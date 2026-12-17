# Collecting and reviewing feedback

Use the beta build. **Give Feedback** is available from the home page, patient dashboard, navigation and footer. Sign in with a demo account first. Give each of overall experience, design, ease of use, performance and mobile responsiveness 1 to 5 stars. Choose UI/UX, Performance, Authentication, Appointment booking, Hospital discovery, Doctor discovery, AI triage, Mobile responsiveness or Other.

For a bug, describe the action, expected behavior and observed behavior. Use suggestions for improvements. Each text field allows 1,000 characters. The optional alias allows at most 32 ASCII letters, digits, spaces and underscores. No attachments. Never include contact details, links, credentials or medical information. Successful submission shows **Feedback received**.

## Coordinator workflow

Sign in with a privately assigned System Admin identity. Open the **Beta feedback** section of the dashboard. Check totals, five average ratings, category counts, open bugs, resolved count and the newest ten items. Refresh or page through older items. A nonempty bug description counts as an open bug until RESOLVED or CLOSED. Only RESOLVED contributes to the resolved count.

Triage new reports daily. Set UNDER_REVIEW while reproducing a report and IN_PROGRESS when work begins. Set RESOLVED after testing the fix, or CLOSED for duplicates and out-of-scope requests. All five states, including NEW, are selectable. Reopen a report by changing its status. Updates use the last successful write. Recheck after refreshing. Escalate accidental disclosures privately and stop external access when needed. Share only aggregate findings.

## API contract

| Method and path | Permission and response |
| --- | --- |
| POST `/api/v1/beta/feedback` | Signed-in patient, doctor, hospital administrator or system administrator. Returns 201 with the ID only. |
| GET `/api/v1/beta/feedback?page=0` | System administrator only. Returns global metrics and a page of ten recent items without author IDs. |
| PATCH `/api/v1/beta/feedback/{id}` | System administrator only. Accepts a status and returns 204. |

Requests use the existing bearer token. POST fields are `overall`, `design`, `usability`, `performance`, `mobile`, `category`, `description`, `suggestion` and `alias`. Category keys are defined in `frontend/src/beta/config.js` and the server enum. The server derives authorship from the authenticated account. Invalid data returns 400, unauthenticated access 401, denied access 403 and missing or expired IDs 404. A matching category, rating set and case-insensitive text within an hour returns 409 regardless of alias. At five accepted reports per account in a rolling hour, wait before retrying a 429. Shared gateway limits also apply. See [privacy](BETA_PRIVACY_NOTICE.md) and [security](BETA_SECURITY_REPORT.md).
