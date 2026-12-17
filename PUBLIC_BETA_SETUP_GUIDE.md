# MADEASI V1.0.0-beta.1 setup

The local installation runs on Windows with Docker Desktop in Linux container mode, the `desktop-linux` context, Compose v2 and Node 24. Run PowerShell as a normal user in `C:\mediqueue`. Docker needs registry and dependency access for the first build. Keep the laptop under the control of a trusted operator. Anyone with local Docker access can inspect container secrets.

## Local operation

```powershell
Set-Location C:\mediqueue
docker --context desktop-linux info --format '{{.OSType}}'
node beta/manage.cjs init
node beta/manage.cjs up
node beta/manage.cjs status
```

Run `init` once on a new installation only. **This workspace has already been initialized.** For daily startup use `up` and `status` only. The manager builds, waits for the four service health checks, seeds synthetic records and verifies the counts. Open [the local beta](http://127.0.0.1:18111). Use `node beta/manage.cjs stop` to stop all four services and retain the data. Do not use the development Compose file, a development backup, `down -v` or Docker pruning.

The beta uses `madeasi-beta1`, network `madeasi-beta1_private`, frontend network `madeasi-beta1_edge` and volume `madeasi-beta1_records`. The gateway is the only published service. Spring Boot runs with profile `beta`, PostgreSQL uses `madeasi_beta`, and FastAPI has no host port. QA uses different credentials and a different volume. See [seed and reset](BETA_DATA_SEED_GUIDE.md).

`.env.beta.example` lists required settings. The manager generates separate random database and signing keys in `.env.beta` and a private staff roster in `.beta-private\madeasi-beta1.json`. Keep both files together in owner-only encrypted storage. Check inherited Windows permissions before admitting testers. Never paste them into chat, screenshots, tickets, shell arguments or logs. Avoid printing Compose configuration or full container inspection. Staff credentials go only to individually authorized staff through a secure channel. Keep system administration with the coordinator.

### Windows key access

Run `.\beta\protect-keys.ps1 -WhatIf` as the file owner to preview the affected items. Only with owner approval, run `.\beta\protect-keys.ps1` to limit the generated key files and private roster to the owner and SYSTEM. For a fresh cohort use `.\beta\protect-keys.ps1 -Round classone`. Verify the output before use. Work from a private directory on a trusted host. The helper does not secure the parent project, Docker daemon or backups. If keys may have been read, use a fresh protected round. Never weaken a machine policy to run a script.

## Owner action and approval required before any external connection

The tunnel is **off**. No public URL exists. The template cannot be used as shipped. The owner must provide a domain they already control in Cloudflare, approve the hostname and invite list, authorize the Cloudflare account interaction and DNS change, and approve activation separately. The owner must perform interactive sign-in locally. Never send connector credentials or the zone certificate. No purchases, router forwarding, firewall changes or anonymous quick tunnels.

1. Confirm the security checklist and scans for the exact build, check provider terms, configure owner-only storage and agree on the test window. Install the official Windows `cloudflared` CLI only with approval and verify `cloudflared --version`. No service installation is needed.
2. In Cloudflare Zero Trust configure an identity provider or one-time PIN. Under Access controls → Applications add a self-hosted application for the entire approved hostname, covering every path including `/api`. Use a short session, an Allow policy with individual invited email addresses, no public or bypass policies and no wildcard domains. Require HTTPS at the edge, redirect HTTP to HTTPS before content and disable caching for this hostname. Copy the team name and application audience (AUD) from the organization and application settings. See [Cloudflare Access setup](https://developers.cloudflare.com/cloudflare-one/access-controls/applications/http-apps/self-hosted-public-app/).
3. After explicit account approval, run the following locally. In the browser select the approved zone. Keep the generated JSON file and `cert.pem` private.

```powershell
cloudflared tunnel login
cloudflared tunnel create madeasi-academic-beta
$config = Join-Path $HOME '.cloudflared\madeasi-beta.yml'
Copy-Item -LiteralPath .\beta\cloudflared.example.yml -Destination $config -ErrorAction Stop -Confirm
```

4. Edit the private copy. Set the tunnel UUID, absolute credential JSON path, exact hostname, team slug and Access AUD. Keep `access.required` true, the origin fixed at `http://127.0.0.1:18111`, and the fallback 404 rule. Preserve the original Host header. See [connector validation parameters](https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/configure-tunnels/origin-parameters/). Set `BETA_ORIGIN` in `.env.beta` to the exact approved HTTPS origin with no trailing slash. Do not use a wildcard. Recreate the gateway after backend changes to refresh its upstream address.

```powershell
node beta/manage.cjs stop
node beta/manage.cjs up
cloudflared tunnel --config $config ingress validate
$hostname = Read-Host 'Approved DNS hostname only'
cloudflared tunnel --config $config ingress rule "https://$hostname/api/v1/auth/me"
```

5. **Only after separate DNS and activation approval**, verify there is no conflicting record and run the two commands below. Keep the connector foreground window open. See [Cloudflare local tunnel management](https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/do-more-with-tunnels/local-management/create-local-tunnel/).

```powershell
cloudflared tunnel route dns madeasi-academic-beta $hostname
cloudflared tunnel --config $config run madeasi-academic-beta
```

6. Before sending invitations, follow [external verification](BETA_TESTING_GUIDE.md). Log the real HTTPS address only after success. Access verifies the invited email separately from the app's synthetic sign-in. Monitor Access denials, health, status codes and response times. Use `node beta/manage.cjs status` and `docker --context desktop-linux logs --tail 40 madeasi-beta1-frontend-1`. Do not share raw logs. Stagger registrations because the connector shares a rate budget.

## Emergency stop and recovery

Press **Ctrl+C** in the connector window immediately. In a second PowerShell window run `node beta/manage.cjs stop`, block access and revoke active Access sessions in Zero Trust. Confirm the connector is offline and the app cannot be reached from another network. Keep deny rules in place. DNS removal requires owner approval. Investigate before restarting. Restore `BETA_ORIGIN=http://127.0.0.1:18111` for local-only use. The laptop must stay awake with internet, Docker and the connector running throughout an approved remote session. Remote testers would use HTTPS without joining the host Wi-Fi.

For a longer study, assess a managed container platform with private PostgreSQL, encrypted backups and recovery testing, managed secrets, monitored identity access, retention controls and a separate security and privacy review. No cloud service was provisioned.
