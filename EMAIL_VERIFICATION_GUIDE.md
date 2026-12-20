# Local email verification · V1.1

**Original Windows app** — Run `.\start-madeasi.cmd` from `C:\mediqueue` and use [MADEASI](http://localhost:5173) with the approved Gmail inbox. Open the latest link on this computer. [Local setup](LOCAL_AUTHENTICATION.md) covers Resend. The instructions below apply to the separate Docker Beta.
Use [Mailpit setup](EMAIL_SERVICE_SETUP_GUIDE.md) on a trusted host. Email verification demonstrates access to the message for a specific account. It does not prove personal identity, medical credentials, facility affiliation or authorization to treat patients.

## Registration and confirmation

1. At http://127.0.0.1:18113 choose **Create demo patient**. Save the generated login privately. Never use personal or medical data.
2. Register. The patient and fictional profile are created in one database transaction. The app signs you into a restricted session and displays **Verification pending**.
3. Open http://127.0.0.1:18115 on this machine. Open the newest **MADEASI | Verify your email** message for the generated address. Choose **Review email verification**. In a separate tab, sign in using the matching generated account if prompted. The inbox itself is shared across the local lab.
4. Check the displayed account before choosing **Verify email**. Opening or previewing the link alone cannot confirm it. Successful verification sends **Email verified** and shows **Open dashboard**. The first confirmation of a patient’s original email also sends a separate **Welcome to MADEASI** message. In the original tab choose **I verified in another tab** or refresh.
5. Check the account badge and try Juniper Demo Hospital. If returning through **Back to login**, sign in again. Use **Sign Out** when finished.

The latest link is valid for 24 hours. It is cleared from the browser address immediately. Reopen the original message after a page reload. For missing or expired messages sign in and choose **Resend verification**. Wait for the 60-second cooldown. If Mailpit was offline, restore the service and request a new link. Requests over quota have a generic response or a shared 429. Do not repeatedly register new accounts to work around a delivery problem.

## Policy and API

- New and migrated patients without evidence of email control sign in with limited rights. They may read their own minimal account and verification state, resend, verify, recover a password, sign out and view public pages. Clinical data, appointments, provider searches, AI and feedback require confirmation.
- Existing staff retain role-authorized access through controlled provisioning. Email confirmation alone never grants a role. The former administrative review flag remains independent. The ordinary user-management toggle cannot set email ownership.
- `GET /api/v1/auth/verification-status` returns only the authenticated account's `emailVerified`, `emailVerifiedAt` and `emailVerificationRequired`. An extra user ID cannot select another user.
- `POST /api/v1/auth/resend-verification` accepts `email` and returns generic 202 for a valid request. A newer link revokes its predecessor. The service limits an address to one resend per minute and four requests per 15 minutes.
- `POST /api/v1/auth/verify-email` accepts `token` and requires the matching authenticated account. Success returns 204, malformed, expired or stale links return 400, missing authentication returns 401 and excessive attempts return 429.
- `GET /api/v1/auth/verification-overview?ids=…` is restricted to System Admin. The dashboard uses up to 50 IDs per request for boolean ownership indicators. It receives no secrets.

See the [security report](AUTHENTICATION_SECURITY_REPORT.md) and [reproduction guide](AUTHENTICATION_TESTING_GUIDE.md). The development policy is scoped to the V1.1 accounts overlay. Day 11 stays on its original synthetic flow.
