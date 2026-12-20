# MADEASI V1.1 local password recovery

**Original Windows app** — Run `.\start-madeasi.cmd` from `C:\mediqueue` and use [MADEASI](http://localhost:5173) with the approved Gmail inbox. Open the latest link on this computer. [Local setup](LOCAL_AUTHENTICATION.md) covers Resend. The instructions below apply to the separate Docker Beta.
The [V1.1 application](http://127.0.0.1:18113) runs only on its host PC. Use a generated demo login. The older app on port 18111 has no account-recovery routes. Mailpit is optional on port 18115. QA uses a separate database on the private network and its own frontend on port 18114.

## Opening a Gmail link privately

Use Gmail in a browser on the Windows PC running MADEASI. Select **Choose a new password** in the newest email. A link to `127.0.0.1` on a phone or another computer points to that device. The local app must be running. Do not expose it publicly to work around this restriction.

The link opens `/reset-password` with a private fragment. The app clears the fragment and keeps its code only while the form is open. Refreshing the page, sharing the cleaned address or manually opening the route loses the code. Reopen the complete link from the email in the same tab or a fresh tab. If the button does not work, copy its address directly into the local browser's address bar. Never paste it in chat or a support ticket.

The link expires 15 minutes after the request. Reopening a link does not extend it. An expired, revoked or used code cannot be restored. Request a fresh link only with explicit approval for a new delivery. In the supervised environment, confirm the operator has enabled recovery before requesting mail.

## Recovery steps

1. Sign out. At `/login` choose **Forgot Password?** Enter the generated email. The app gives the same response for eligible and unknown addresses.
2. In the approved Gmail inbox or the isolated Mailpit inbox, locate the newest **MADEASI | Reset your password** message for the fictional account. Open the link privately. Never copy it to logs, reports, screenshots, tickets or chat.
3. On `/reset-password` choose and confirm a unique passphrase of at least 15 characters within 72 UTF-8 bytes. Paste and password managers work. Use the eye controls only in private.
4. Submit the form. If the app rejects a common phrase or repeated pattern, choose a different passphrase. Adding punctuation or a year to a common password may still trigger the check. A password validation failure leaves the link available until it expires or a newer link replaces it.
5. After success, check for the password change notification and sign in manually with the new password. Earlier sessions must sign in again. Password recovery does not grant privileges.

The link expires in 15 minutes. Only the latest live link works. Refreshing after the URL has been cleared also requires reopening the email. If the inbox was offline, restore it, wait at least 15 seconds for service discovery, then request a fresh message. Quotas may require a 15-minute wait. If staff passwords change, the generated bootstrap roster will no longer be current for those users. Use recovery again instead of overwriting the database.

## HTTP contract

- `POST /api/v1/auth/forgot-password` accepts `email`. Well-formed requests return 202 with a generic message. Invalid format returns 400. Peer throttling returns 429.
- `POST /api/v1/auth/reset-password` accepts `token`, `newPassword` and `confirmPassword` in a JSON body. Success returns 204 without a session. Invalid, expired, used and revoked links return 400. No state-changing GET endpoint exists.

Use [security notes](PASSWORD_SECURITY_REPORT.md) for limitations and [Day 12 evidence](DAY_12_COMPLETION_REPORT.md) for verification.
