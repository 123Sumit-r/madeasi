# Windows PowerShell, from the original development workspace only.
[CmdletBinding()]
param([Parameter(Mandatory=$true)][switch]$Reconcile)
$ErrorActionPreference='Stop'
if (!$Reconcile -or $PWD.Path -ne 'C:\mediqueue' -or $env:SPRING_PROFILES_ACTIVE -cne 'local,accounts' -or !$env:DB_PASSWORD) {
    throw 'Requires the original local,accounts development environment and local PostgreSQL configuration.'
}
$classpath = Get-ChildItem .m2/repository -Recurse -File -Filter '*.jar' |
    Where-Object { $_.Name -match '^(postgresql-42\.7\.14|spring-security-crypto-7\.2\.0|pdfbox-3\.0\.7|pdfbox-io-3\.0\.7|fontbox-3\.0\.7|commons-logging-1\.4\.0)\.jar$' } |
    ForEach-Object FullName
if ($classpath.Count -ne 6) { throw 'Build the original backend first.' }
# DPAPI protects these per-user, per-machine credentials. Never print them or put them on command lines.
$vault = Join-Path $env:LOCALAPPDATA 'MADEASI-LocalDemo'
[void](New-Item -Type Directory -Path $vault -Force)
$rng = [Security.Cryptography.RandomNumberGenerator]::Create()
try {
    $admins = foreach ($n in 1..9) {
        $file = Join-Path $vault "MDEMO-H0$n.clixml"
        $email = "mdemo-h0$n@demo.invalid"
        if (!(Test-Path -LiteralPath $file)) {
            $bytes = New-Object byte[] 32
            $rng.GetBytes($bytes)
            $secret = ConvertTo-SecureString ([Convert]::ToBase64String($bytes)) -AsPlainText -Force
            [pscredential]::new($email,$secret) | Export-Clixml -LiteralPath $file -NoClobber
            [Array]::Clear($bytes,0,$bytes.Length)
        }
        $account = Import-Clixml -LiteralPath $file
        if ($account.UserName -cne $email) { throw 'Unexpected demo credential identity.' }
        $account
    }
    $admins | ForEach-Object { $_.GetNetworkCredential().Password } |
        java '-Djava.awt.headless=true' --class-path ($classpath -join ';') verification/LocalDemoHospitals.java --local-demo-only
    if ($LASTEXITCODE -ne 0) { throw 'Demo reconciliation failed.' }
} finally {
    $rng.Dispose()
}
