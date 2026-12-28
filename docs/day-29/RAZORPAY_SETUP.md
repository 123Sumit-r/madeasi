# Private Test Mode setup

For the original MADEASI application at [localhost:5173](http://localhost:5173), follow [Day 29.3](../day-29.3/REPORT.md). The [Day 29.2 receiver](../day-29.2/REPORT.md) is for isolated QA only. Keep its URL, secret and database separate.

## Check the original instance

Use the Windows account that holds the encrypted Test API pair on this machine. Open a private PowerShell session with the existing database environment.

```powershell
Set-Location C:\mediqueue
$original = '.\verification\razorpay-original.ps1'
powershell.exe -NoProfile -ExecutionPolicy Bypass -File $original -Action Status
```

Status checks the PID of the current loopback listener, billing startup marker, database and health. It does not make a payment. For a fresh read-only credential and schema preflight run the following.

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File $original -Action Check
```

## Reactivate after a normal backend restart

The original launcher and Task Scheduler stay unchanged. Test Mode is scoped to this backend run. When the backend has restarted without Test Mode, run the following while no Checkout is in progress.

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File $original -Action Activate
```

Activate verifies the encrypted Test pair with Razorpay, checks the installed billing schema, then calls the existing backend-only launcher. Expect a short interruption on 8080. The existing email configuration remains in use. Leave Vite and the AI service running. No re-entry of keys, migration or new webhook is needed. Keep API credentials out of command arguments, source control, browser storage, logs, screenshots and chat.

The original backend rejects webhook delivery. Its paid flow uses [Standard Checkout](https://razorpay.com/docs/payments/payment-gateway/web-integration/standard/integration-steps/), signature verification and provider API reads. Require [automatic capture of all payments](https://razorpay.com/docs/payments/payments/capture-settings/) in Test Mode. Do not use Live Mode. For interrupted payments use **My Appointments → Payment History → Check payment** before considering a retry. Only resume an eligible unexpired order.

To end Test Mode on the original instance, restart only that backend from a clean private shell with no payment variables set using the existing `verification\resend-original.ps1 -Action StartResend`. Review any outstanding holds before a restart. Reconciliation requires Test credentials. Preserve the encrypted pair and all billing records.
