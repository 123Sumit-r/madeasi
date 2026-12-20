# Windows PowerShell 5.1. Test the actual Configure and Check paths in a private, disposable fixture.
$ErrorActionPreference = 'Stop'
$private = Join-Path (Split-Path -Parent $PSScriptRoot) '.beta-private'
$sandbox = Join-Path $private ('input-check-' + [guid]::NewGuid().ToString('N'))
$bin = Join-Path $sandbox 'verification'
$store = Join-Path $sandbox '.beta-private'
$tool = Join-Path $bin 'resend-local.ps1'
$xml = Join-Path $store 'resend-routing.xml'
$dashboard = Join-Path $store 'resend-dashboard.env'
$address = 'Demo+alias@gmail.com'
$secret = 're_' + [guid]::NewGuid().ToString('N') + 'X_-'
$passed = 0

function Read-Host([string]$Prompt,[switch]$AsSecureString) {
    if (!$AsSecureString) {throw 'Unmasked input requested.'}
    $value = if ($Prompt.StartsWith('Exact Gmail')) { $mail } else { $entry }
    return [Net.NetworkCredential]::new('', [string]$value).SecurePassword
}
function Get-Clipboard([switch]$Raw) {
    if (!$Raw -or !$useClipboard) {throw 'Unexpected clipboard access.'}
    if ($null -eq $clip) {throw 'Simulated clipboard unavailable.'}
    return $clip
}
function Test-InputCase([string]$name, [string]$mail, [string]$entry, $clip, [string]$expected) {
    $useClipboard = $PSBoundParameters.ContainsKey('clip')
    $result = try {
        & $tool -Action Configure -KeyFromClipboard:$useClipboard
    } catch { $_.Exception.Message }
    if ($result -isnot [string] -or !$result.StartsWith($expected) -or
            $result.Contains($address) -or $result.Contains($secret)) {
        throw "Unexpected result in $name. Values withheld."
    }
    if ($expected -eq 'Encrypted routing') {
        $saved = Import-Clixml -LiteralPath $xml
        if ([Net.NetworkCredential]::new('', $saved.Mailbox).Password -cne $address -or
                $saved.PSObject.Properties.Name -contains 'Key' -or
                [IO.File]::ReadAllText($dashboard) -cne ('RESEND_API_KEY='+$secret)) {
            throw 'Round-trip mismatch. Values withheld.'
        }
        $null = & $tool -Action Check
        Remove-Item -LiteralPath $xml,$dashboard
    } elseif ((Test-Path -LiteralPath $xml) -or (Test-Path -LiteralPath $dashboard)) {throw 'Invalid input was saved.'}
    $script:passed++
}

try {
    $null = New-Item -ItemType Directory -Path $sandbox
    $null = New-Item -ItemType Directory -Path $bin,$store
    Set-Acl -LiteralPath $store -AclObject (Get-Acl -LiteralPath $private)
    Copy-Item -LiteralPath (Join-Path $PSScriptRoot 'resend-local.ps1') -Destination $tool
    Test-InputCase 'masked entry' $address $secret -expected 'Encrypted routing'
    Test-InputCase 'clipboard' " Demo+alias@GMAIL.COM " '' " `t$secret`r`n" 'Encrypted routing'
    Test-InputCase 'Ctrl+V' $address ([string][char]22) -expected 'Only one character'
    Test-InputCase 'empty key' $address '  ' -expected 'Resend API key is empty'
    Test-InputCase 'empty email' ' ' $secret -expected 'Gmail address is empty'
    Test-InputCase 'other domain' 'other@example.test' $secret -expected 'Invalid Gmail address'
    Test-InputCase 'dot sequence' 'a..b@gmail.com' $secret -expected 'Invalid Gmail address'
    Test-InputCase 'wrong prefix' $address 'RE_bad' -expected 'Invalid Resend API key format'
    Test-InputCase 'quoted key' $address ('"'+$secret+'"') -expected 'Invalid Resend API key format'
    Test-InputCase 'embedded whitespace' $address 're_ab cd' -expected 'Resend API key contains'
    Test-InputCase 'two clipboard lines' $address '' "$secret`r`n$secret" 'Resend API key contains'
    Test-InputCase 'empty clipboard' $address '' ' ' 'API key clipboard is empty'
    Test-InputCase 'clipboard unavailable' $address '' $null 'API key clipboard read failed'
    Test-InputCase 'paste during pause' $address $secret $secret 'API key clipboard mode expects'
    Write-Output "$passed synthetic input checks passed. No real clipboard access or delivery."
    # A valid ambient key and an obsolete fixture must never fill a blank or missing dashboard file.
    $previous = $env:RESEND_API_KEY
    $legacy = Join-Path $store 'resend-test.xml'
    try {
        $env:RESEND_API_KEY = $secret
        $mail = $address
        $entry = $secret
        $null = & $tool -Action Configure
        [IO.File]::WriteAllText($legacy,'invalid legacy data')
        $null = & $tool -Action Check
        foreach($bad in @('', 'RESEND_API_KEY=', 'RESEND_API_KEY=bad', "RESEND_API_KEY=$secret`nRESEND_API_KEY=$secret",
                "RESEND_API_KEY=$secret ", "OTHER=$secret")) {
            [IO.File]::WriteAllText($dashboard,$bad)
            $failed=$false
            try {$null = & $tool -Action Check} catch {
                if ($_.Exception.Message.Contains($secret)) {throw 'Sensitive input appeared in an error.'}
                $failed=$true
            }
            if (!$failed) {throw 'Invalid dashboard input was accepted.'}
        }
        Remove-Item -LiteralPath $dashboard
        try {$null = & $tool -Action Check; throw 'Missing file was accepted.'} catch {
            if (!$_.Exception.Message.StartsWith('Dashboard key file')) {throw 'Unexpected missing file handling.'}
        }
        Write-Output 'File-only key checks passed. No fallback or network access.'
    } finally {
        $env:RESEND_API_KEY = $previous
        if (Test-Path -LiteralPath $legacy) {Remove-Item -LiteralPath $legacy}
    }
} finally {
    foreach ($path in @($dashboard,$xml,$tool,$store,$bin,$sandbox)) {
        if (Test-Path -LiteralPath $path) {Remove-Item -LiteralPath $path}
    }
}
