# Run in a dedicated Windows PowerShell process. Only the original backend inherits Test Mode.
[CmdletBinding()]
param([ValidateSet('Check','Activate','Status')][string]$Action='Status')
$ErrorActionPreference='Stop'
$root=Split-Path -Parent $PSScriptRoot
$launcher=Join-Path $PSScriptRoot 'resend-original.ps1'
$keyFile=Join-Path $root '.verification-logs\day29-tunnel\test-api.dpapi'
$log=Join-Path $root '.verification-logs\original-backend.log'
$marker='Razorpay TEST checkout enabled, API reconciliation, webhook off, refunds off'

function Confirm-OriginalCheckout {
    $listeners=@(Get-NetTCPConnection -LocalPort 8080 -State Listen -ErrorAction Stop)
    if($listeners.Count -ne 1 -or $listeners[0].LocalAddress -ne '127.0.0.1'){
        throw 'Expected a single loopback listener on port 8080.'
    }
    $owner=$listeners[0].OwningProcess
    $pattern="\b$owner --- .*"+[regex]::Escape($marker)
    if(!(Select-String -LiteralPath $log -Pattern $pattern -Quiet) -or
       !(Select-String -LiteralPath $log -SimpleMatch 'Default catalog/schema: mediqueue_db/public' -Quiet)){
        throw 'No original Test checkout startup evidence for the current backend. Run Activate after a normal restart.'
    }
    $health=Invoke-RestMethod 'http://127.0.0.1:8080/actuator/health' -MaximumRedirection 0 -TimeoutSec 5
    if($health.status -ne 'UP'){throw 'Backend unavailable.'}
    Write-Host "Original backend PID $owner on loopback, mediqueue_db, healthy. $marker."
}

if($Action -eq 'Status'){Confirm-OriginalCheckout;return}
if(!(Test-Path -LiteralPath $keyFile)){throw 'Missing encrypted Test API pair.'}
& $launcher -Action Check
$before=(Get-FileHash -LiteralPath $keyFile -Algorithm SHA256).Hash
& "$PSScriptRoot\razorpay-test-keys.ps1" -Action Verify
$pg='C:\Program Files\PostgreSQL\17\bin\psql.exe'
$previous=$env:PGPASSWORD
try {
    $env:PGPASSWORD=$env:DB_PASSWORD
    $database=& $pg -X -qAt -w -U postgres -h 127.0.0.1 -d mediqueue_db -v ON_ERROR_STOP=1 -c "select current_database() where to_regclass('public.billing_orders') is not null and to_regclass('public.billing_receipts') is not null and to_regclass('public.billing_refunds') is not null and to_regclass('public.qa_provider') is null"
    if($LASTEXITCODE -or $database -ne 'mediqueue_db'){throw 'Expected original database with billing schema and no QA provider.'}
} finally {$env:PGPASSWORD=$previous}
if($Action -eq 'Check'){Write-Host 'Original billing preflight passed. No services changed.';return}

$stored=Get-Content -Raw -LiteralPath $keyFile | ConvertFrom-Json
if((Get-FileHash -LiteralPath $keyFile -Algorithm SHA256).Hash -ne $before){throw 'Stored configuration changed. Run the checks again.'}
$prior=@{}
foreach($entry in Get-ChildItem Env:){
    if($entry.Name -match '^(RAZORPAY_|PAYMENT_RESERVATION_MINUTES$)'){
        $prior[$entry.Name]=$entry.Value
        [Environment]::SetEnvironmentVariable($entry.Name,$null,'Process')
    }
}
try {
    $env:RAZORPAY_KEY_ID=[Net.NetworkCredential]::new('',(ConvertTo-SecureString $stored.id)).Password
    $env:RAZORPAY_KEY_SECRET=[Net.NetworkCredential]::new('',(ConvertTo-SecureString $stored.key)).Password
    if($env:RAZORPAY_KEY_ID -cnotmatch '^rzp_test_[A-Za-z0-9]+$' -or !$env:RAZORPAY_KEY_SECRET){throw 'Test API credentials required.'}
    $env:RAZORPAY_MODE='test'
    $env:RAZORPAY_ENABLED='true'
    $env:RAZORPAY_CHECKOUT_ONLY='true'
    $env:PAYMENT_RESERVATION_MINUTES='10'
    # No StartApp switch, webhook secret, persistent variables or task changes.
    & $launcher -Action StartResend
} finally {
    foreach($name in 'RAZORPAY_KEY_ID','RAZORPAY_KEY_SECRET','RAZORPAY_MODE','RAZORPAY_ENABLED','RAZORPAY_CHECKOUT_ONLY','PAYMENT_RESERVATION_MINUTES'){
        [Environment]::SetEnvironmentVariable($name,$null,'Process')
    }
    foreach($name in $prior.Keys){[Environment]::SetEnvironmentVariable($name,$prior[$name],'Process')}
    $stored=$null
}
Confirm-OriginalCheckout
