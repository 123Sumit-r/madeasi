# V1.1 local mail lab

Use Windows PowerShell, Docker Desktop Linux containers, Node 24 and the `desktop-linux` Docker context. Work only on a trusted personal machine. Anyone who can read this local inbox can open test recovery links including staff links. No external SMTP account or real email address is needed. No public access.

```powershell
Set-Location C:\mediqueue
node beta/manage.cjs init --accounts
node beta/manage.cjs up --accounts --mailpit
node beta/manage.cjs status --accounts --mailpit
```

Run `init` only once for a new installation. Skip it for initialized projects. For QA append `--qa` to each command. The manager applies the account migrations only after checking the isolated project, database and mount. Start with `up` and stop with `node beta/manage.cjs stop --accounts`. QA shutdown uses `node beta/manage.cjs stop --accounts --qa`. Retain volumes and their matching private files.

| Stack | Application | Read test mail | Project |
| --- | --- | --- | --- |
| Development | http://127.0.0.1:18113 | http://127.0.0.1:18115 | madeasi-v11 |
| QA | http://127.0.0.1:18114 | http://127.0.0.1:18116 | madeasi-v11-qa |

The two account projects have separate credentials, networks, PostgreSQL volumes and inboxes. Their keys and initial staff roster are generated below `.beta-private`. Protect that directory before initialization. Do not print its contents. Never point these tools at Day 11, another database or an external destination.

Optional Mailpit 1.35.1 is pinned by digest. SMTP port 1025 is container-only. The interface on port 8025 is mapped to loopback. The inbox is ephemeral, capped at 100 messages with a one-day age limit, and may clear when stopped. Use the HTML and plain text tabs to check branding, expiry and links. A link is a secret. Do not record its address or message body. There is no relay configuration.

## Configuration

The accounts manager layers `docker-compose.accounts.yml` over the isolated beta configuration. It sets the `beta,accounts` Spring profiles, `VITE_ACCOUNTS=true`, the gateway and inbox ports, and supplies `BETA_ORIGIN` to both CORS and `APP_BASE_URL`. Use 18113 for development and 18114 for QA. The manager generates separate database and JWT secrets.

The default is mock. The optional `--mailpit` profile selects `EMAIL_PROVIDER=smtp`. It sends multipart mail to Mailpit on port 1025 with no authentication or relay. The local sender defaults to `accounts@madeasi.example.test`. The overlay maps `SMTP_FROM` to `EMAIL_FROM`. Connection, read and write timeouts default to 3,500 ms. SMTP failures revoke the affected link. Request a replacement after the inbox recovers. A failed notification leaves a completed password change in effect.

A standalone backend defaults to `mock`. For provider selection, approval gates, retries and limitations, see the [Resend setup guide](RESEND_SETUP_GUIDE.md). The manager never forwards a Resend key or enables external email.
