# Run in a dedicated Windows PowerShell process. No service installation or profile changes.
[CmdletBinding()]
param([ValidateSet('Start','Local','Publish','Republish','Status','Check','Stop','CopySecret','CopyPatient','CopyFinance','Prepare','Activate')][string]$Action='Status')
$ErrorActionPreference='Stop'
$root=Split-Path $PSScriptRoot -Parent
$work=Join-Path $root '.verification-logs\day29-tunnel'
$path='/api/payments/razorpay/webhook'
$qa='madeasi_reception_qa_29181229'
$endpoint='http://127.0.0.1:18146'
$secretFile=Join-Path $work 'hook.dpapi'
$cf=Join-Path $work 'cloudflared.exe'
$pg='C:\Program Files\PostgreSQL\17\bin\psql.exe'
Set-Location -LiteralPath $work

function New-PrivateValue {
    $bytes=New-Object byte[] 32
    $rng=[Security.Cryptography.RandomNumberGenerator]::Create()
    try { $rng.GetBytes($bytes); return [BitConverter]::ToString($bytes).Replace('-','') }
    finally { $rng.Dispose(); [array]::Clear($bytes,0,$bytes.Length) }
}
function Read-WebhookKey {
    $secure=Get-Content -Raw -LiteralPath $secretFile | ConvertTo-SecureString
    return [System.Net.NetworkCredential]::new('', $secure).Password
}
function Get-ManagedProcess([string]$label) {
    if(!(Test-Path -LiteralPath "$label.state")) {return}
    $saved=Get-Content -Raw -LiteralPath "$label.state" | ConvertFrom-Json
    $p=Get-Process -Id $saved.id -ErrorAction SilentlyContinue
    if($p -and $p.ProcessName -eq $saved.name -and $p.StartTime.ToUniversalTime().Ticks.ToString() -eq $saved.started){return $p}
}
function Stop-ManagedProcess([string]$label) {
    $p=Get-ManagedProcess $label
    if($p) {
        Stop-Process -Id $p.Id -Force -ErrorAction Stop
        if(!$p.WaitForExit(10000)) {throw "Failed to stop $label"}
        Write-Host "Stopped $label"
    }
}
function Start-ManagedProcess([string]$label,[string]$program,[string[]]$parameters) {
    if(Get-ManagedProcess $label) {throw "Already running: $label"}
    # Only the QA JVM receives DB and signing inputs. No inherited tunnel credentials or mail settings.
    $saved=@{}
    foreach ($item in Get-ChildItem Env:) {
        if ($item.Name -match '^(SPRING_|SERVER_|JAVA_TOOL_OPTIONS|_JAVA_OPTIONS|JDK_JAVA_OPTIONS|NODE_OPTIONS|TUNNEL_|CLOUDFLARE|CF_|EMAIL_|SMTP_|RESEND_|DB_|PG|JWT_|RAZORPAY_|PAYMENT_|BETA_)') {
            $saved[$item.Name]=$item.Value
            [Environment]::SetEnvironmentVariable($item.Name,$null,'Process')
        }
    }
    try {
        if($label -eq 'qa'){
            $env:SPRING_PROFILES_ACTIVE='local'
            $env:SERVER_ADDRESS='127.0.0.1'
            $env:SERVER_PORT='18145'
            $env:DB_URL="jdbc:postgresql://127.0.0.1:5432/$qa"
            $env:DB_USERNAME='postgres'
            $env:DB_PASSWORD=$saved['DB_PASSWORD']
            $env:EMAIL_PROVIDER='mock'
            $env:EMAIL_DEVELOPMENT='true'
            $env:JWT_SECRET=New-PrivateValue
            $env:RAZORPAY_MODE='test'
            $env:APP_CORS_ALLOWED_ORIGINS='http://127.0.0.1:5199'
            $env:RAZORPAY_ENABLED='false'
            if($authenticated){
                $stored=Get-Content -Raw -LiteralPath $apiFile | ConvertFrom-Json
                $env:RAZORPAY_KEY_ID=[Net.NetworkCredential]::new('',(ConvertTo-SecureString $stored.id)).Password
                $env:RAZORPAY_KEY_SECRET=[Net.NetworkCredential]::new('',(ConvertTo-SecureString $stored.key)).Password
                if($env:RAZORPAY_KEY_ID -cnotmatch '^rzp_test_[a-zA-Z0-9]+$'){throw 'Test ID required.'}
                $env:RAZORPAY_ENABLED='true'
            } else {
                $env:RAZORPAY_QA_PROBE='true'
            }
            $env:RAZORPAY_WEBHOOK_SECRET=Read-WebhookKey
        }
        $p=Start-Process -FilePath $program -ArgumentList $parameters -WorkingDirectory $work -WindowStyle Hidden -PassThru `
           -RedirectStandardOutput "$work\$label.out.log" -RedirectStandardError "$work\$label.err.log"
        @{id=$p.Id; name=$p.ProcessName; started=$p.StartTime.ToUniversalTime().Ticks.ToString()} |
            ConvertTo-Json | Set-Content -Encoding ascii -LiteralPath "$label.state"
        if($label -eq 'qa') {Set-Content -Encoding ascii -LiteralPath 'qa.pid' -Value $p.Id}
    } finally {
        if($label -eq 'qa'){
            [Environment]::SetEnvironmentVariable('RAZORPAY_QA_PROBE',$null,'Process')
            [Environment]::SetEnvironmentVariable('APP_CORS_ALLOWED_ORIGINS',$null,'Process')
            foreach($name in 'SPRING_PROFILES_ACTIVE','SERVER_ADDRESS','SERVER_PORT','DB_URL','DB_USERNAME','DB_PASSWORD','EMAIL_PROVIDER','EMAIL_DEVELOPMENT','JWT_SECRET','RAZORPAY_MODE','RAZORPAY_ENABLED','RAZORPAY_KEY_ID','RAZORPAY_KEY_SECRET','RAZORPAY_WEBHOOK_SECRET'){
                [Environment]::SetEnvironmentVariable($name,$null,'Process')
            }
        }
        foreach($name in $saved.Keys){[Environment]::SetEnvironmentVariable($name,$saved[$name],'Process')}
    }
}
function Get-PublicOrigin {
    if(!(Get-ManagedProcess 'tunnel')) {return}
    $m=Select-String -LiteralPath 'tunnel.err.log' -Pattern 'https://[a-z0-9-]+\.trycloudflare\.com\b' | Select-Object -Last 1
    if($m) {return $m.Matches[0].Value}
}
function Test-Route([string]$origin,[string]$method,[string]$route,[int]$expected,[bool]$signed=$false) {
    $body='{"event":"qa.probe","nonce":"'+[guid]::NewGuid().ToString('N')+'"}'
    $signature='0'*64
    if($signed){
        $mac=New-Object System.Security.Cryptography.HMACSHA256
        try {
            $mac.Key=[Text.Encoding]::UTF8.GetBytes((Read-WebhookKey))
            $signature=[BitConverter]::ToString($mac.ComputeHash([Text.Encoding]::UTF8.GetBytes($body))).Replace('-','').ToLowerInvariant()
        } finally {$mac.Dispose()}
    }
    # Send the complete small body on a fresh connection even for paths rejected at headers.
    $config='header = "X-Razorpay-Signature: '+$signature+'"'
    if($method -eq 'POST'){
        $config+=[Environment]::NewLine+'data-binary = "'+$body.Replace('"','\"')+'"'
    }
    if($origin -match '^https://([a-z0-9-]+\.trycloudflare\.com)$'){
        $domain=$Matches[1]
        if(!$script:address){
            # An ISP resolver can cache a negative response immediately after allocation.
            # Look up only this temporary public DNS name. Keep TLS hostname validation.
            $ip=$null
            foreach($resolver in 'https://cloudflare-dns.com/dns-query','https://dns.google/resolve'){
                try{
                    $lookup=Invoke-RestMethod -Uri "${resolver}?name=$domain&type=A" -Headers @{Accept='application/dns-json'} -TimeoutSec 8
                    $ip=$lookup.Answer | Where-Object {$_.type -eq 1} | Select-Object -First 1 -ExpandProperty data
                    if($ip){break}
                } catch {continue}
            }
            if(!$ip -or [Net.IPAddress]::Parse($ip).AddressFamily -ne 'InterNetwork'){throw 'Waiting for public DNS.'}
            $script:address=$ip
            Write-Host "Public DNS A record confirmed for $domain"
        }
        $targetArgs=@('--resolve',"${domain}:443:$script:address")
        $scope='HTTPS'
    } elseif($origin -ceq $endpoint) {
        $targetArgs=@('--noproxy','127.0.0.1','-H','X-Forwarded-Proto: https')
        $scope='Loopback'
    } else {throw 'Unsupported probe origin.'}
    $response=$config | curl.exe -q --config - @targetArgs --max-time 12 --silent --show-error -X $method -H 'Content-Type: application/json' -D - -o NUL "$origin$route"
    if($LASTEXITCODE -or !($response -match "^HTTP/\S+ $expected\b") -or !($response -match '^X-Madeasi-Webhook-Guard: qa-only\s*$')){
        $code=$response -match '^HTTP/'
        throw "Unexpected $scope response $code on $method $route or missing proxy marker."
    }
    $kind=if($signed){'signed no-op'}else{'invalid signature'}
    Write-Host "$scope $method $route ($kind) -> $expected"
}
function Test-Guard([string]$origin) {
    Test-Route $origin 'POST' $path 403
    Test-Route $origin 'POST' $path 200 $true
    Test-Route $origin 'GET' $path 405
    Test-Route $origin 'GET' '/' 404
    Test-Route $origin 'POST' "$path/" 404
    Test-Route $origin 'POST' ($path+'?probe=1') 404
    Test-Route $origin 'POST' '/api/v1/auth/login' 404
    Test-Route $origin 'GET' '/dashboard/patient' 404
    Test-Route $origin 'GET' '/api/v1/health-records' 404
    Test-Route $origin 'GET' '/actuator/health' 404
}

function Assert-PrivateOrigin {
    foreach ($pair in @(@('qa',18145),@('proxy',18146))) {
        $p=Get-ManagedProcess $pair[0]
        if(!$p) {throw "QA backend and proxy must be running."}
        $listeners=@(Get-NetTCPConnection -LocalPort $pair[1] -State Listen)
        if($listeners.Count -ne 1 -or $listeners[0].OwningProcess -ne $p.Id -or $listeners[0].LocalAddress -ne '127.0.0.1'){
            throw 'Unexpected origin. Refusing to publish.'
        }
    }
    Test-Guard $endpoint
}
function Test-ConnectionReady {
    if(!(Get-ManagedProcess 'tunnel')){return $false}
    try {return (Invoke-WebRequest -UseBasicParsing 'http://127.0.0.1:18147/ready' -MaximumRedirection 0 -TimeoutSec 3).StatusCode -eq 200}
    catch {return $false}
}
if($Action -in 'CopyPatient','CopyFinance'){
    $file=if($Action -eq 'CopyPatient'){'patient.dpapi'}else{'finance.dpapi'}
    $pass=Get-Content -Raw -LiteralPath $file | ConvertTo-SecureString
    Set-Clipboard -Value ([Net.NetworkCredential]::new('',$pass).Password)
    $pass.Dispose()
    Write-Host 'QA password copied. Paste only at http://127.0.0.1:5199/login and clear the clipboard.'
    return
}
if($Action -eq 'CopySecret'){
    Set-Clipboard -Value (Read-WebhookKey)
    Write-Host 'Webhook secret copied. Paste only in the isolated Razorpay Test Mode webhook secret field, then clear the clipboard.'
    return
}
if($Action -eq 'Stop'){
    foreach($label in 'tunnel','preview','proxy','qa'){Stop-ManagedProcess $label}
    return
}
if($Action -eq 'Status'){
    foreach($label in 'qa','preview','proxy','tunnel'){
        Write-Host "$label running: $([bool](Get-ManagedProcess $label))"
    }
    Write-Host "Encrypted API pair present: $(Test-Path 'test-api.dpapi')"
    if(Test-ConnectionReady){
        Write-Host 'Connector connected. Run Check to verify public DNS and HTTPS before using this URL.'
        Write-Host ((Get-PublicOrigin)+$path)
    }else{Write-Host 'No ready Cloudflare connection.'}
    return
}
if($Action -eq 'Check'){
    Assert-PrivateOrigin
    $origin=Get-PublicOrigin
    if(!$origin){throw 'No public tunnel running.'}
    Test-Guard $origin
    Write-Host ($origin+$path)
    return
}
if($Action -in 'Start','Local','Prepare','Activate'){
    $apiFile=Join-Path $work 'test-api.dpapi'
    $authenticated=Test-Path -LiteralPath $apiFile
    if($Action -eq 'Activate' -and !$authenticated){throw 'Configure the Test API credentials first.'}
    if($authenticated){& "$PSScriptRoot\razorpay-test-keys.ps1" -Action Verify}
    if(!$env:DB_PASSWORD){throw 'Existing local QA database configuration required.'}
    if(!(Test-Path $secretFile)){throw 'QA signing key unavailable. Do not replace an existing webhook secret.'}
    if(!$authenticated -and (Test-Path 'test-active.marker')){throw 'Missing configured Test API pair. Stop here.'}
    $env:PGPASSWORD=$env:DB_PASSWORD
    $dbArgs=@('-X','-w','-qAt','-h','127.0.0.1','-U','postgres','-d',$qa,'-v','ON_ERROR_STOP=1')
    $check=& $pg @dbArgs -c "select current_database() where not exists(select from users where email not like '%@day29.example.test') and not exists(select from qa_provider)"
    if($LASTEXITCODE -or $check -ne $qa){throw 'Expected the isolated payment QA database with no provider fixtures.'}
    $classpath=Get-Content -Raw -LiteralPath "$root\.verification-logs\reception-qa.args"
    $classpath=$classpath.Replace('C:/mediqueue/backend/target/test-classes;','')
    if(!$classpath.Trim().EndsWith('com.mediqueue.MediQueueBackendApplication') -or $classpath -match 'test-classes|BillingFixture'){throw 'Unexpected classpath.'}
    $classpath | Set-Content -Encoding ascii -LiteralPath 'acceptance.args'
    if($Action -eq 'Prepare'){
        if(Get-ManagedProcess 'tunnel'){
            if(Test-ConnectionReady){throw 'The tunnel is active. Use Activate to retain its hostname.'}
            Stop-ManagedProcess 'tunnel'
        }
    } elseif($Action -ne 'Activate' -and (Get-ManagedProcess 'tunnel')) {
        throw 'Already published. Use Activate to retain the existing URL.'
    }
    if($Action -in 'Prepare','Activate'){
        foreach($label in 'preview','proxy','qa'){Stop-ManagedProcess $label}
    }
    if((Get-ManagedProcess 'qa') -or (Get-ManagedProcess 'proxy') -or (Get-ManagedProcess 'preview')){
        throw 'A managed QA service is running. Use Status.'
    }
    if(!(Test-Path 'patient.dpapi')){
        $pairs=& $pg @dbArgs -f "$PSScriptRoot\razorpay-qa-seed.sql"
        if($LASTEXITCODE -or $pairs.Count -ne 2){throw 'Synthetic QA setup failed.'}
        foreach($pair in $pairs){
            if($pair -cnotmatch '^(finance|patient)\|([a-f0-9]{36})$'){throw 'Unexpected QA seed output.'}
            $name=$Matches[1]
            $value=ConvertTo-SecureString $Matches[2] -AsPlainText -Force
            ConvertFrom-SecureString $value | Set-Content -Encoding ascii -LiteralPath "$name.dpapi" -NoNewline
            $value.Dispose()
        }
        $pairs=$pair=$Matches=$null
    }
    $check=& $pg @dbArgs -c "select count(*) from patients p join users u on p.user_id=u.id where u.email='patient@day29.example.test' and u.email_verified_at is not null and p.identity_verified"
    if($LASTEXITCODE -or $check -ne '1'){throw 'Expected verified QA patient.'}
    try {
        Start-ManagedProcess 'qa' (Get-Command java.exe).Source @('-XX:TieredStopAtLevel=1','-Xmx384m','@acceptance.args')
        for($n=0;$n -lt 150;$n++){
            if(!(Get-ManagedProcess 'qa')){throw 'The isolated backend stopped.'}
            if(Select-String -LiteralPath 'qa.out.log' -Pattern 'Started MediQueueBackendApplication' -Quiet){break}
            Start-Sleep 1
        }
        if($n -eq 150 -or !(Select-String -LiteralPath 'qa.out.log' -SimpleMatch "Default catalog/schema: $qa/public" -Quiet)){throw 'QA database verification failed.'}
        Start-ManagedProcess 'proxy' (Get-Command node.exe).Source @("`"$PSScriptRoot\razorpay-webhook-proxy.cjs`"")
        Start-Sleep 2
        Assert-PrivateOrigin
        Start-ManagedProcess 'preview' (Get-Command node.exe).Source @("`"$root\frontend\e2e\razorpay-qa-preview.mjs`"")
        Start-Sleep 3
        $front=Get-ManagedProcess 'preview'
        $listener=@(Get-NetTCPConnection -LocalPort 5199 -State Listen)
        if(!$front -or $listener.Count -ne 1 -or $listener[0].OwningProcess -ne $front.Id -or $listener[0].LocalAddress -ne '127.0.0.1'){throw 'Unexpected preview binding.'}
        $patient=Get-Content -Raw 'patient.dpapi' | ConvertTo-SecureString
        $login=@{identifier='patient@day29.example.test';password=[Net.NetworkCredential]::new('',$patient).Password} | ConvertTo-Json
        $token=(Invoke-RestMethod -Method Post -Uri 'http://127.0.0.1:5199/api/v1/auth/login' -ContentType application/json -Body $login).accessToken
        $patient.Dispose()
        $login=$null
        $quote=Invoke-RestMethod -Uri 'http://127.0.0.1:5199/api/v1/billing/quote?hospital=1&doctor=1' -Headers @{Authorization="Bearer $token"}
        $token=$null
        if($quote.feePaise -ne 50000 -or $quote.enabled -ne $authenticated){throw 'Unexpected consultation quote or gateway mode.'}
        Write-Host "QA login verified. INR 500.00. Test API authenticated: $authenticated"
        if($authenticated){Set-Content -Encoding ascii -LiteralPath 'test-active.marker' -Value 'test'}
    } catch {
        foreach($label in 'preview','proxy','qa'){Stop-ManagedProcess $label}
        throw
    }
    if($Action -eq 'Local'){return}
    if($Action -eq 'Activate' -and (Test-ConnectionReady)){
        $origin=Get-PublicOrigin
        Test-Guard $origin
        Write-Host ($origin+$path)
        return
    }
    if($Action -eq 'Activate'){Stop-ManagedProcess 'tunnel'}
}
if($Action -in 'Publish','Republish'){
    Assert-PrivateOrigin
    if($Action -eq 'Republish'){
        if(Test-ConnectionReady){throw 'The existing connector is healthy. Use Check.'}
        Stop-ManagedProcess 'tunnel'
    }
}
if(Get-ManagedProcess 'tunnel'){throw 'Already published.'}
if((Get-FileHash -Algorithm SHA256 -LiteralPath $cf).Hash -ne '6957105ACAF646BD45A85F651057BDE93738A7124DC41D6324F8ABFE530A7264'){
    throw 'Expected verified portable cloudflared 2026.12.2.'
}
foreach($name in 'config.yml','config.yaml'){
    if(Test-Path "$HOME\.cloudflared\$name"){throw 'Existing Cloudflare configuration detected. Do not reuse it.'}
}
try {
    Start-ManagedProcess 'tunnel' $cf @('tunnel','--no-autoupdate','--metrics','127.0.0.1:18147','--protocol','http2','--url',$endpoint)
    for($n=0;$n -lt 60;$n++){
        Start-Sleep 1
        if(!(Get-ManagedProcess 'tunnel')){throw 'Cloudflare connector stopped. Check tunnel.err.log.'}
        $origin=Get-PublicOrigin
        if($origin -and (Select-String -LiteralPath 'tunnel.err.log' -Pattern 'Registered tunnel connection' -Quiet)){break}
    }
    if(!$origin -or $n -eq 60){throw 'Cloudflare did not establish the tunnel.'}
    Write-Host 'Waiting for public DNS and HTTPS verification.'
    # Give Cloudflare time to publish the new name before caches store a negative answer.
    Start-Sleep 50
    for($n=0;$n -lt 40;$n++){
        try {Test-Route $origin 'POST' $path 403; break}
        catch {if($n -eq 39){throw}; Start-Sleep 6}
    }
    Test-Guard $origin
    Write-Host ($origin+$path)
} catch {
    Stop-ManagedProcess 'tunnel'
    throw
}
