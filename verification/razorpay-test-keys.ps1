# Run using the Windows account that started the QA tunnel. Never pass credentials as arguments.
[CmdletBinding()]
param([ValidateSet('Configure','Verify')][string]$Action='Verify')
$ErrorActionPreference='Stop'
$ProgressPreference='SilentlyContinue'
$work=Join-Path (Split-Path $PSScriptRoot -Parent) '.verification-logs\day29-tunnel'
$file=Join-Path $work 'test-api.dpapi'
if(!(Test-Path (Join-Path $work 'hook.dpapi'))){throw 'Missing QA webhook configuration.'}
$hook=Get-Content -Raw -LiteralPath (Join-Path $work 'hook.dpapi') | ConvertTo-SecureString
if($Action -eq 'Configure'){
    $id=Read-Host 'Razorpay TEST key ID (hidden)' -AsSecureString
    $key=Read-Host 'Matching TEST key secret (hidden)' -AsSecureString
} else {
    if(!(Test-Path $file)){throw 'Test API credentials unavailable. Use -Action Configure locally.'}
    $stored=Get-Content -Raw -LiteralPath $file | ConvertFrom-Json
    $id=ConvertTo-SecureString $stored.id
    $key=ConvertTo-SecureString $stored.key
}
$public=[Net.NetworkCredential]::new('', $id).Password
$private=[Net.NetworkCredential]::new('', $key).Password
if($public -cnotmatch '^rzp_test_[A-Za-z0-9]+$' -or $private -notmatch '^\S+$' -or
    $private -ceq [Net.NetworkCredential]::new('', $hook).Password) {
    throw 'Expected a Test Mode key pair and a distinct webhook secret. No request sent.'
}
$auth=[Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes($public+':'+$private))
try {
    # Only the status is used. No order or account details are emitted or stored.
    $result=Invoke-WebRequest -UseBasicParsing -Uri 'https://api.razorpay.com/v1/orders?count=1' -Headers @{Authorization="Basic $auth"} -MaximumRedirection 0 -TimeoutSec 15
    if($result.StatusCode -ne 200 -or ($result.Content | ConvertFrom-Json).entity -ne 'collection'){throw 'Unexpected response'}
} catch {
    throw 'Razorpay Test Mode authentication could not be verified. Check connectivity and the matching Test Mode pair. No changes saved.'
} finally {
    $public=$private=$auth=$result=$null
    $hook.Dispose()
}
if($Action -eq 'Configure'){
    @{id=(ConvertFrom-SecureString $id);key=(ConvertFrom-SecureString $key)} | ConvertTo-Json |
        Set-Content -LiteralPath $file -Encoding ascii
}
$id.Dispose()
$key.Dispose()
Write-Host 'Razorpay Test API authenticated. No payment was made. Verify capture settings separately.'
