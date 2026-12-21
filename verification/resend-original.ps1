# Windows PowerShell 5.1. Persistent Resend for the original MADEASI app
# (Frontend http://localhost:5173, Backend http://127.0.0.1:8080, PostgreSQL mediqueue_db).
# Reuses private files in .beta-private without printing credentials or modifying Docker Beta.
[CmdletBinding()]
param(
    [ValidateSet('Check','StartMock','StartMailpit','StartResend')]
    [string]$Action = 'Check',
    [switch]$StartApp,
    [switch]$AtLogon,
    [switch]$Foreground
)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$backendDir = Join-Path $root 'backend'
$privateDir = Join-Path $root '.beta-private'
$keyPath = Join-Path $privateDir 'resend-dashboard.env'
$routePath = Join-Path $privateDir 'resend-routing.xml'
$logDir = Join-Path $root '.verification-logs'
$outLog = Join-Path $logDir 'original-backend.log'
$errLog = Join-Path $logDir 'original-backend.err.log'
$currentUser = [Security.Principal.WindowsIdentity]::GetCurrent().User.Value

function Assert-MadeasiPrivatePath([string]$Path) {
    if (!(Test-Path -LiteralPath $Path)) {
        throw "Missing required private path: $Path"
    }
    $item = Get-Item -LiteralPath $Path -Force
    $acl = Get-Acl -LiteralPath $Path
    $grants = $acl.GetAccessRules($true, $true, [Security.Principal.SecurityIdentifier])
    $others = @($grants | Where-Object {
        $_.AccessControlType -eq 'Allow' -and $_.IdentityReference.Value -notin @($currentUser, 'S-1-5-18')
    })
    if (($item.Attributes -band [IO.FileAttributes]::ReparsePoint) -or $others.Count -gt 0 -or
        $acl.GetOwner([Security.Principal.SecurityIdentifier]).Value -ne $currentUser -or
        ($item.PSIsContainer -and !$acl.AreAccessRulesProtected)) {
        throw 'Restricted owner and SYSTEM permissions required. No secret was read.'
    }
}

function Read-ProtectedString([Security.SecureString]$Value) {
    return [Net.NetworkCredential]::new('', $Value).Password
}

function Read-PrivateConfig {
    Assert-MadeasiPrivatePath $privateDir
    foreach ($name in 'resend-dashboard.env', 'resend-routing.xml') {
        git -C $root check-ignore -q -- ".beta-private/$name"
        if ($LASTEXITCODE -ne 0) { throw 'Both private files must be ignored and untracked.' }
    }
    Assert-MadeasiPrivatePath $keyPath
    $keyFile = Get-Item -LiteralPath $keyPath -Force
    if ($keyFile.PSIsContainer -or $keyFile.Length -gt 4096) { throw 'Invalid dashboard key file.' }
    $lines = [IO.File]::ReadAllLines($keyPath)
    if ($lines.Length -ne 1 -or !$lines[0].StartsWith('RESEND_API_KEY=', [StringComparison]::Ordinal)) {
        throw 'Use exactly one RESEND_API_KEY= line in resend-dashboard.env.'
    }
    $rawKey = $lines[0].Substring('RESEND_API_KEY='.Length)
    if ($rawKey -cmatch '[\s\p{Cc}\p{Cf}]' -or $rawKey -cnotmatch '\Are_[a-zA-Z0-9_-]+\z') {
        throw 'Invalid Resend API key format in resend-dashboard.env.'
    }

    Assert-MadeasiPrivatePath $routePath
    $route = Import-Clixml -LiteralPath $routePath
    if (($route.PSObject.Properties.Name -join ',') -cne 'Account,Mailbox' -or
        $route.Mailbox -isnot [Security.SecureString] -or $route.Mailbox.Length -eq 0) {
        throw 'Invalid encrypted Gmail routing file.'
    }
    $gmail = (Read-ProtectedString $route.Mailbox).Trim() -replace '@gmail\.com\z', '@gmail.com'
    if ($gmail.Contains('..') -or $gmail.Contains('.@') -or
        $gmail -cnotmatch '\A[a-zA-Z0-9][a-zA-Z0-9._%+-]{0,63}@gmail\.com\z') {
        throw 'Invalid encrypted Gmail destination.'
    }
    return @{
        ApiKeySecure = [Net.NetworkCredential]::new('', $rawKey).SecurePassword
        GmailSecure  = [Net.NetworkCredential]::new('', $gmail).SecurePassword
    }
}

function Stop-ExistingBackend {
    $listeners = Get-NetTCPConnection -LocalPort 8080 -State Listen -ErrorAction SilentlyContinue
    foreach ($conn in $listeners) {
        $procId = $conn.OwningProcess
        $app = Get-CimInstance Win32_Process -Filter "ProcessId=$procId"
        # Spring Boot can put the classpath in a temporary Java argument file.
        $maven = Get-CimInstance Win32_Process -Filter "ProcessId=$($app.ParentProcessId)"
        if ($app.Name -ne 'java.exe' -or $app.CommandLine -notmatch '\bcom\.mediqueue\.MediQueueBackendApplication\b' -or
            $maven.Name -ne 'java.exe' -or $maven.CommandLine -notlike '*spring-boot:run*' -or
            $maven.CommandLine -notmatch ([regex]::Escape("-Dmaven.multiModuleProjectDirectory=$backendDir") + '["\s]')) {
            throw 'Port 8080 is occupied by an unrecognized process. It was left running.'
        }
        Stop-Process -Id $procId -Force
    }
    for ($i = 0; $i -lt 20; $i++) {
        $still = Get-NetTCPConnection -LocalPort 8080 -State Listen -ErrorAction SilentlyContinue
        if (!$still) { return }
        Start-Sleep -Milliseconds 250
    }
    throw 'Port 8080 did not become free in time.'
}

function Start-LocalService($Port, $Directory, $Program, $Arguments, $Url, $Marker) {
    $process = $null
    $listener = Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue
    if (!$listener) {
        $process = Start-Process -FilePath $Program -ArgumentList $Arguments -WorkingDirectory $Directory -WindowStyle Hidden -PassThru `
            -RedirectStandardOutput "$logDir\original-$Port.log" -RedirectStandardError "$logDir\original-$Port.err.log"
    } elseif ($listener | Where-Object { $_.LocalAddress -notin @('127.0.0.1', '::1') }) {
        throw "Expected a loopback-only listener on $Port."
    }
    for ($i = 0; $i -lt 45; $i++) {
        if ($process -and $process.HasExited) { break }
        try {
            $response = Invoke-WebRequest -Uri $Url -UseBasicParsing -TimeoutSec 2 -MaximumRedirection 0
            if ($response.StatusCode -eq 200 -and $response.Content -match $Marker) {
                Write-Output "Ready on $Url"
                return
            }
        } catch {}
        if ($listener) { break }
        Start-Sleep -Seconds 1
    }
    throw "Could not verify the original service on $Port. Check .verification-logs."
}

function Wait-LocalDatabase {
    $ready = 'C:\Program Files\PostgreSQL\17\bin\pg_isready.exe'
    $deadline = [DateTime]::UtcNow.AddMinutes(3)
    do {
        & $ready -q -t 2 -h 127.0.0.1 -p 5432 -U postgres -d mediqueue_db
        if ($LASTEXITCODE -eq 0) { return }
        Start-Sleep -Seconds 3
    } while ([DateTime]::UtcNow -lt $deadline)
    throw 'Local PostgreSQL did not become ready in time.'
}

function Start-OriginalBackend([hashtable]$ChildEnv, [string]$ExpectedMarker = '') {
    if (!$env:DB_PASSWORD) { throw 'DB_PASSWORD must be configured before starting the original backend.' }
    New-Item -ItemType Directory -Path $logDir -Force | Out-Null
    $mvnCmd = (Get-Command mvn.cmd -ErrorAction Stop).Source
    if ($AtLogon) {
        Wait-LocalDatabase
        $listener = @(Get-NetTCPConnection -LocalPort 8080 -State Listen -ErrorAction SilentlyContinue)
        if ($listener.Count) {
            # A logon must never replace a running backend or take over a busy port.
            $ownerId = $listener[0].OwningProcess
            $marker = "\b$ownerId --- .*" + [regex]::Escape($ExpectedMarker)
            if ($listener.Count -ne 1 -or $listener[0].LocalAddress -ne '127.0.0.1' -or
                !(Select-String -LiteralPath $outLog -Pattern $marker -Quiet)) {
                throw 'Port 8080 is occupied. Existing service left untouched.'
            }
            $health = Invoke-RestMethod 'http://127.0.0.1:8080/actuator/health' -TimeoutSec 5 -MaximumRedirection 0
            if ($health.status -ne 'UP') { throw 'Existing MADEASI backend is not ready.' }
            Write-Output "Reusing healthy original backend ($ExpectedMarker)."
            return
        }
    } else {
        Stop-ExistingBackend
    }

    $psi = [Diagnostics.ProcessStartInfo]::new()
    $psi.FileName = $env:ComSpec
    $psi.Arguments = '/d /c ""' + $mvnCmd + '" -o "-Dmaven.repo.local=' + $root + '\.m2\repository" -B spring-boot:run > "' + $outLog + '" 2> "' + $errLog + '""'
    $psi.WorkingDirectory = $backendDir
    $psi.UseShellExecute = $false
    $psi.CreateNoWindow = $true

    # Clear inherited mail / Resend variables first so only explicit mode settings reach Spring Boot.
    $toRemove = @($psi.EnvironmentVariables.Keys | Where-Object {
        $_ -match '^(EMAIL_|RESEND_|SMTP_|APP_BASE_URL|ACCOUNT_BASE_URL|ACCOUNTS_BASE|SPRING_PROFILES_|SPRING_APPLICATION_JSON|SPRING_DATASOURCE_|BETA_|COMPOSE_)'
    })
    foreach ($k in $toRemove) { $psi.EnvironmentVariables.Remove($k) }

    $psi.EnvironmentVariables['DB_URL'] = 'jdbc:postgresql://127.0.0.1:5432/mediqueue_db'
    $psi.EnvironmentVariables['DB_USERNAME'] = 'postgres'
    # Keep unexpired local sessions valid when the original backend restarts.
    # Explicit JWT_SECRET still takes precedence. Never pass this key to Vite.
    if (!$env:JWT_SECRET -and $Action -eq 'StartResend') {
        Assert-MadeasiPrivatePath $privateDir
        $jwtFile = Join-Path $privateDir 'local-jwt.dpapi'
        if (!(Test-Path -LiteralPath $jwtFile)) {
            $bytes = New-Object byte[] 32
            $generator = [Security.Cryptography.RandomNumberGenerator]::Create()
            try {
                $generator.GetBytes($bytes)
                $protectedKey = ConvertTo-SecureString ([Convert]::ToBase64String($bytes)) -AsPlainText -Force
                $protectedKey | ConvertFrom-SecureString | Set-Content -LiteralPath $jwtFile -Encoding Ascii
            } finally { $generator.Dispose(); [Array]::Clear($bytes, 0, $bytes.Length) }
        }
        Assert-MadeasiPrivatePath $jwtFile
        $psi.EnvironmentVariables['JWT_SECRET'] = Read-ProtectedString (Get-Content -LiteralPath $jwtFile | ConvertTo-SecureString)
    }
    $psi.EnvironmentVariables['SPRING_PROFILES_ACTIVE'] = 'local'
    $psi.EnvironmentVariables['SERVER_ADDRESS'] = '127.0.0.1'
    $psi.EnvironmentVariables['SERVER_PORT'] = '8080'
    $psi.EnvironmentVariables['APP_BASE_URL'] = 'http://localhost:5173'
    $psi.EnvironmentVariables['AI_SERVICE_URL'] = 'http://127.0.0.1:8000'
    foreach ($entry in $ChildEnv.GetEnumerator()) {
        $psi.EnvironmentVariables[$entry.Key] = [string]$entry.Value
    }

    $proc = [Diagnostics.Process]::Start($psi)

    # Wait up to 90s for Spring Boot health on 127.0.0.1:8080.
    $healthy = $false
    for ($i = 0; $i -lt 90; $i++) {
        if ($proc.HasExited) { break }
        try {
            $resp = Invoke-WebRequest -Uri 'http://127.0.0.1:8080/actuator/health' -UseBasicParsing -TimeoutSec 2
            if ($resp.StatusCode -eq 200) { $healthy = $true; break }
        } catch {
            Start-Sleep -Seconds 1
        }
    }

    if (!$healthy) {
        throw 'Original backend did not report healthy on http://127.0.0.1:8080/actuator/health.'
    }
    if ($ExpectedMarker) {
        $matched = $false
        for ($j = 0; $j -lt 10; $j++) {
            if (Test-Path -LiteralPath $outLog) {
                $hit = Get-Content -LiteralPath $outLog -ErrorAction SilentlyContinue | Select-String -SimpleMatch $ExpectedMarker
                if ($hit) { $matched = $true; break }
            }
            Start-Sleep -Milliseconds 300
        }
        if (!$matched) {
            throw "Backend started but did not confirm expected mode marker: $ExpectedMarker"
        }
        Write-Output "Verified healthy original backend on http://127.0.0.1:8080 ($ExpectedMarker)."
    } else {
        Write-Output 'Verified healthy original backend on http://127.0.0.1:8080.'
    }
    if ($Foreground) {
        try {
            $proc.WaitForExit()
        } finally {
            Stop-ExistingBackend
        }
    }
}

if ($Action -in 'Check','StartResend') { $config = Read-PrivateConfig }

if ($Action -eq 'Check') {
    if (!$env:DB_PASSWORD) { throw 'DB_PASSWORD is not set in the current environment.' }
    $env:PGPASSWORD = $env:DB_PASSWORD
    try {
        $dbName = & 'C:\Program Files\PostgreSQL\17\bin\psql.exe' -X -w -h 127.0.0.1 -U postgres -d mediqueue_db -t -A -c 'select current_database();'
        if ($LASTEXITCODE -ne 0 -or $dbName.Trim() -ne 'mediqueue_db') {
            throw 'PostgreSQL mediqueue_db connectivity check failed.'
        }
    } finally {
        Remove-Item Env:PGPASSWORD -ErrorAction SilentlyContinue
    }
    Write-Output 'Original app Resend credentials, ACL permissions, and mediqueue_db connectivity passed. No emails sent.'
    return
}

if ($Action -eq 'StartMock') {
    Start-OriginalBackend @{
        'EMAIL_PROVIDER' = 'mock'
        'EMAIL_DEVELOPMENT' = 'true'
    } 'Started MediQueueBackendApplication'
    return
}

if ($Action -eq 'StartMailpit') {
    Start-OriginalBackend @{
        'EMAIL_PROVIDER' = 'smtp'
        'EMAIL_DEVELOPMENT' = 'true'
        'SMTP_HOST'      = '127.0.0.1'
        'SMTP_PORT'      = '1025'
        'SMTP_FROM'      = 'accounts@madeasi.example.test'
    } 'Started MediQueueBackendApplication'
    return
}

# Serialize manual and scheduled launches until all three services are ready.
$created = $false
$guard = [Threading.Mutex]::new($false, "Local\MADEASI-Start-$currentUser", [ref]$created)
if (!$created) { $guard.Dispose(); return }
try {
    $gmailPlain = Read-ProtectedString $config.GmailSecure
    $apiKeyPlain = Read-ProtectedString $config.ApiKeySecure
    Start-OriginalBackend @{
        'EMAIL_PROVIDER'           = 'resend'
        'EMAIL_DELIVERY_APPROVED'  = 'true'
        'EMAIL_WORKFLOW'           = 'persistent'
        'EMAIL_KEY_SOURCE'         = 'dashboard-file'
        'EMAIL_FROM'               = 'onboarding@resend.dev'
        'EMAIL_REPLY_TO'           = ''
        'EMAIL_APPROVED_RECIPIENT' = $gmailPlain
        'EMAIL_APPROVED_ACCOUNT'   = $gmailPlain
        'RESEND_API_KEY'           = $apiKeyPlain
    } 'Local provider=resend paired=true scope=persistent'
    if (!$StartApp) { return }
    # start-madeasi.cmd runs this script in a dedicated shell. Keep backend secrets out of Vite and AI.
    Remove-Item Env:DB_PASSWORD, Env:JWT_SECRET, Env:RESEND_API_KEY -ErrorAction SilentlyContinue
    Start-LocalService 8000 "$root\ai-service" "$root\ai-service\.venv\Scripts\python.exe" '-m uvicorn app.main:app --host 127.0.0.1 --port 8000 --no-access-log' 'http://127.0.0.1:8000/health' '"status"\s*:\s*"ok"'
    $env:VITE_ACCOUNTS = 'true'
    $env:VITE_BETA = 'false'
    $env:VITE_API_BASE_URL = '/api'
    Start-LocalService 5173 "$root\frontend" 'node.exe' 'node_modules/vite/bin/vite.js --host localhost --port 5173 --strictPort' 'http://localhost:5173' '<title>MADEASI'
} finally {
    $gmailPlain = $null
    $apiKeyPlain = $null
    $guard.Dispose()
}
