# Internal helper called only after the ACL, DPAPI and synthetic pairing checks.
$ErrorActionPreference='Stop'
if ($MyInvocation.ScriptName -ne (Join-Path $PSScriptRoot 'resend-local.ps1') -or
    $approvedScopes.Count -ne 1 -or $Action -ne 'Application') {throw 'Use resend-local.ps1 with explicit approval.'}
Assert-MadeasiRoute $route
Assert-MadeasiKey $dashboardKey
Set-Location -LiteralPath $root
$workflow = if ($ApproveOneReset) {'reset-once'}
    elseif ($ApproveChangeNotice) {'change-once'}
    elseif ($ApproveRecoveryPair) {'recovery-only'}
    elseif ($ApproveRegistrationFour) {'registration-only'}
    else {'day13'}
$sessionFile = switch ($workflow) {
    'reset-once' {'resend-dashboard-reset.started'}
    'change-once' {'resend-dashboard-change.started'}
    'recovery-only' {'resend-dashboard-recovery.started'}
    'registration-only' {'resend-dashboard-registration.started'}
    'day13' {'resend-dashboard.started'}
}
$session = Join-Path $directory $sessionFile
if (Test-Path -LiteralPath $session) {throw 'Session already authorized. Do not start another workflow.'}
$account = $route.Account
if ($ApproveRegistrationFour) {
    # Use a fresh synthetic login only for this registration session. Keep the protected inbox unchanged.
    $account = 'tester-'+[guid]::NewGuid().ToString('N').Substring(0,16)+'@beta.example.test'
}
$projectFile = Join-Path $directory 'madeasi-v11.env'
if ((Get-Content -LiteralPath $projectFile | Where-Object {$_ -match '^BETA_ORIGIN='}) -cne 'BETA_ORIGIN=http://127.0.0.1:18113') {
    throw 'Unexpected V1.1 origin.'
}
foreach ($item in Get-ChildItem Env:) {
    if ($item.Name -match '^(BETA_|COMPOSE_|DOCKER_HOST|LOCAL_EMAIL_PROVIDER|EMAIL_|RESEND_)') {
        [Environment]::SetEnvironmentVariable($item.Name,$null,'Process')
    }
}
$env:BETA_PORT='18113'
$env:INBOX_PORT='18115'
$env:EMAIL_DELIVERY_APPROVED='true'
$env:EMAIL_WORKFLOW=$workflow
$compose=@('--context','desktop-linux','compose','--project-name','madeasi-v11','--env-file',$projectFile,
    '-f','docker-compose.beta.yml','-f','docker-compose.accounts.yml','-f','docker-compose.resend.yml')
function Invoke-LocalCompose {
    & docker @compose @args
    if ($LASTEXITCODE) { throw 'V1.1 Compose operation failed. No automatic retry.' }
}
Invoke-LocalCompose config --quiet
$postgres = (docker --context desktop-linux inspect madeasi-v11-postgres-1 | ConvertFrom-Json)[0]
if ($postgres.State.Health.Status -ne 'healthy' -or $postgres.Mounts.Name -notcontains 'madeasi-v11_records') {
    throw 'Expected the healthy, separate V1.1 database.'
}
Invoke-LocalCompose up -d --no-build --no-deps --force-recreate backend
$id = Invoke-LocalCompose ps -q backend
if ($id -notmatch '^[a-f0-9]{64}$') {throw 'Unexpected backend container ID.'}
$container = (docker --context desktop-linux inspect $id | ConvertFrom-Json)[0]
if ($container.Config.Env -cnotcontains 'APP_BASE_URL=http://127.0.0.1:18113' -or
    $container.Config.Env -cnotcontains "EMAIL_WORKFLOW=$workflow" -or
    $container.Config.Env -cnotcontains 'EMAIL_KEY_SOURCE=dashboard-file' -or
    ($container.Config.Env -match '^(RESEND_API_KEY|EMAIL_APPROVED_RECIPIENT|EMAIL_APPROVED_ACCOUNT)=') -or
    $container.Config.Env -cnotcontains 'EMAIL_PROVIDER=resend' -or
    $container.Config.Image -ne 'madeasi-v11-backend' -or
    $container.HostConfig.PortBindings.PSObject.Properties.Name -or
    $container.HostConfig.Tmpfs.PSObject.Properties.Name -notcontains '/tmp') {
    throw 'Unexpected backend environment or isolation.'
}
# Pipe three strictly validated ASCII values to a private tmpfs file. No secrets in CLI args,
# Compose metadata, Docker build context, browser, or additional plaintext files.
$start = [Diagnostics.ProcessStartInfo]::new()
$start.FileName = 'docker.exe'
$start.Arguments = '--context desktop-linux exec -i '+$id+' bash -ec "umask 077; cat > /tmp/mail.partial; mv /tmp/mail.partial /tmp/mail.ready"'
$start.UseShellExecute = $false
$start.RedirectStandardInput = $true
$start.CreateNoWindow = $true
$child = [Diagnostics.Process]::Start($start)
try {
    $child.StandardInput.NewLine = [string][char]10
    $child.StandardInput.WriteLine((Read-MadeasiProtectedValue $dashboardKey))
    $child.StandardInput.WriteLine((Read-MadeasiProtectedValue $route.Mailbox))
    $child.StandardInput.WriteLine($account)
    $child.StandardInput.Close()
    if (!$child.WaitForExit(15000) -or $child.ExitCode) {throw 'Private backend handoff failed.'}
} finally { $child.Dispose() }
Invoke-LocalCompose up -d --no-build --no-deps --no-recreate --wait --wait-timeout 150 backend
$started = docker --context desktop-linux logs --tail 250 $id 2>&1 | Select-String -SimpleMatch "Day13 provider=resend supervised=true paired=true scope=$workflow"
if (!$started) {throw 'Backend did not confirm the approved delivery scope. Do not submit a request.'}
Invoke-LocalCompose up -d --no-build --no-deps --force-recreate --wait --wait-timeout 60 frontend
Invoke-LocalCompose --profile mailpit stop mailpit
$marker = [IO.File]::Open($session,[IO.FileMode]::CreateNew,[IO.FileAccess]::Write)
try {
    if ($ApproveRegistrationFour) {
        $bytes = [Text.Encoding]::ASCII.GetBytes($account)
        $marker.Write($bytes,0,$bytes.Length)
    }
} finally { $marker.Dispose() }
Write-Output 'V1.1 supervised Resend session started. No workflow requests issued.'
