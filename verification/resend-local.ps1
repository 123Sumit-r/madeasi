# Windows PowerShell. Only the dashboard file supplies the application key.
[CmdletBinding()]
param(
    [ValidateSet('Configure','Check','SelfTest','Application')]
    [string]$Action='Check',
    [switch]$ApproveSixMessages,
    [switch]$ApproveOneReset,
    [switch]$ApproveChangeNotice,
    [switch]$ApproveRecoveryPair,
    [switch]$ApproveRegistrationFour,
    [switch]$KeyFromClipboard
)
$ErrorActionPreference='Stop'
if ($KeyFromClipboard -and $Action -ne 'Configure') {
    throw '-KeyFromClipboard is only available for Configure.'
}
$root = Split-Path -Parent $PSScriptRoot
$directory = Join-Path $root '.beta-private'
$keyPath = Join-Path $directory 'resend-dashboard.env'
$routePath = Join-Path $directory 'resend-routing.xml'
$currentUser = [Security.Principal.WindowsIdentity]::GetCurrent().User.Value

function Assert-MadeasiPrivatePath([string]$Path) {
    $item = Get-Item -LiteralPath $Path -Force
    $acl = Get-Acl -LiteralPath $Path
    $grants = $acl.GetAccessRules($true,$true,[Security.Principal.SecurityIdentifier])
    $others = @($grants | Where-Object {
        $_.AccessControlType -eq 'Allow' -and $_.IdentityReference.Value -notin @($currentUser,'S-1-5-18')
    })
    if (($item.Attributes -band [IO.FileAttributes]::ReparsePoint) -or $others.Count -gt 0 -or
        $acl.GetOwner([Security.Principal.SecurityIdentifier]).Value -ne $currentUser -or
        ($item.PSIsContainer -and !$acl.AreAccessRulesProtected)) {
        throw 'Restricted owner and SYSTEM permissions required. No secret was read.'
    }
}
function Read-MadeasiProtectedValue([Security.SecureString]$Value) {
    return [Net.NetworkCredential]::new('', $Value).Password
}
function Get-MadeasiClipboardKey {
    # Read exactly once, only on explicit opt-in. A masked pause also protects an accidental paste.
    $pause = Read-Host 'Copy only the Resend API key now, then press Enter here WITHOUT pasting' -AsSecureString
    if ($null -ne $pause -and $pause.Length -gt 0) {
        throw 'API key clipboard mode expects only Enter. Copy the key, then press Enter without pasting.'
    }
    try {
        # Windows PowerShell 5.1 normally splits clipboard text into lines. Preserve embedded line breaks.
        $text = Get-Clipboard -Raw -ErrorAction Stop
    } catch {
        throw 'API key clipboard read failed. Copy the key as plain text and retry in Windows PowerShell.'
    }
    if ($text -isnot [string] -or [string]::IsNullOrWhiteSpace($text)) {
        throw 'API key clipboard is empty or contains no text. Copy the full key before pressing Enter.'
    }
    return [Net.NetworkCredential]::new('', $text).SecurePassword
}
function Assert-MadeasiMailbox($Mailbox) {
    if ($Mailbox -isnot [Security.SecureString] -or $Mailbox.Length -eq 0) {
        throw 'Gmail address is empty. Enter the address verified on your Resend account.'
    }
    $address = Read-MadeasiProtectedValue $Mailbox
    if ($address.Contains('..') -or $address.Contains('.@') -or
        $address -cnotmatch '\A[a-zA-Z0-9][a-zA-Z0-9._%+-]{0,63}@gmail\.com\z') {
        throw 'Invalid Gmail address. Enter one verified @gmail.com address without quotes, spaces or a display name.'
    }
}
function Assert-MadeasiKey($Key) {
    if ($Key -isnot [Security.SecureString] -or $Key.Length -eq 0) {
        throw 'Resend API key is empty. Copy the full sending-only key.'
    }
    if ($Key.Length -eq 1) {
        throw 'Only one character reached the API key prompt. Copy the complete key.'
    }
    $value = Read-MadeasiProtectedValue $Key
    if ($value -cmatch '[\s\p{Cc}\p{Cf}]') {
        throw 'Resend API key contains internal whitespace, line breaks or invisible characters. Copy a single key.'
    }
    if ($value -cnotmatch '\Are_[a-zA-Z0-9_-]+\z') {
        throw 'Invalid Resend API key format. Copy the complete re_ value without quotes, a variable name or a masked preview.'
    }
}
function ConvertTo-MadeasiInput($Value, [switch]$Mailbox) {
    if ($Value -is [Security.SecureString]) {
        $clean = (Read-MadeasiProtectedValue $Value).Trim()
        if ($Mailbox) {
            # Preserve the local part. The backend expects the Gmail domain in lowercase.
            $clean = $clean -replace '@gmail\.com\z','@gmail.com'
        }
        $Value = [Net.NetworkCredential]::new('', $clean).SecurePassword
    }
    if ($Mailbox) {Assert-MadeasiMailbox $Value} else {Assert-MadeasiKey $Value}
    return $Value
}
function Assert-MadeasiRoute($Route) {
    if (($Route.PSObject.Properties.Name -join ',') -cne 'Account,Mailbox' -or
        $Route.Account -isnot [string] -or $Route.Account -cnotmatch '\Atester-[0-9a-f]{16}@beta\.example\.test\z') {
        throw 'A routing-only file with one approved demo account is required.'
    }
    Assert-MadeasiMailbox $Route.Mailbox
}
function Read-MadeasiDashboardKey {
    Assert-MadeasiPrivatePath $keyPath
    $inputFile = Get-Item -LiteralPath $keyPath -Force
    if ($inputFile.PSIsContainer -or $inputFile.Length -gt 4096) {throw 'Invalid dashboard key file.'}
    # Parse a single assignment as data. Never evaluate, dot-source, or import it into Compose.
    $lines = [IO.File]::ReadAllLines($keyPath)
    if ($lines.Length -ne 1 -or !$lines[0].StartsWith('RESEND_API_KEY=',[StringComparison]::Ordinal)) {
        throw 'Use exactly one RESEND_API_KEY= line in resend-dashboard.env.'
    }
    $value = [Net.NetworkCredential]::new('', $lines[0].Substring('RESEND_API_KEY='.Length)).SecurePassword
    Assert-MadeasiKey $value
    return $value
}

Assert-MadeasiPrivatePath $directory
foreach ($name in 'resend-dashboard.env','resend-routing.xml') {
    git -C $root check-ignore -q -- ".beta-private/$name"
    if ($LASTEXITCODE -ne 0) {throw 'Both private files must be ignored and untracked.'}
}
if ($Action -eq 'SelfTest') {
    $temporary = Join-Path $directory ('resend-selftest-'+[guid]::NewGuid().ToString('N')+'.xml')
    $sample = [pscustomobject]@{
        Account='tester-0000000000000000@beta.example.test'
        Mailbox=[Net.NetworkCredential]::new('', 'synthetic@gmail.com').SecurePassword
    }
    $sample | Export-Clixml -LiteralPath $temporary -NoClobber
    try {
        Assert-MadeasiPrivatePath $temporary
        Assert-MadeasiRoute (Import-Clixml -LiteralPath $temporary)
        Write-Output 'Synthetic routing round-trip passed. No email sent.'
    } finally {Remove-Item -LiteralPath $temporary}
    return
}
if ($Action -eq 'Configure') {
    # Optional first-time input for a new workspace. Never overwrite an existing file.
    if ((Test-Path -LiteralPath $keyPath) -or (Test-Path -LiteralPath $routePath)) {
        throw 'Configuration exists. Edit only the RESEND_API_KEY line in resend-dashboard.env.'
    }
    $mailbox = Read-Host 'Exact Gmail address verified on your Resend account (hidden)' -AsSecureString
    $mailbox = ConvertTo-MadeasiInput -Value $mailbox -Mailbox
    $key = if ($KeyFromClipboard) {Get-MadeasiClipboardKey} else {
        Read-Host 'Dashboard key for the private plaintext file (hidden)' -AsSecureString
    }
    $key = ConvertTo-MadeasiInput -Value $key
    $route=[pscustomobject]@{
        Account='tester-'+[guid]::NewGuid().ToString('N').Substring(0,16)+'@beta.example.test'
        Mailbox=$mailbox
    }
    $route | Export-Clixml -LiteralPath $routePath -NoClobber
    $stream = [IO.File]::Open($keyPath,[IO.FileMode]::CreateNew,[IO.FileAccess]::Write)
    try {
        Assert-MadeasiPrivatePath $keyPath
        $bytes = [Text.Encoding]::ASCII.GetBytes('RESEND_API_KEY='+(Read-MadeasiProtectedValue $key))
        $stream.Write($bytes,0,$bytes.Length)
    } finally {$stream.Dispose()}
    Write-Output 'Encrypted routing saved. Key stored in the private plaintext dashboard file.'
}
$approvedScopes = @(@($ApproveSixMessages,$ApproveOneReset,$ApproveChangeNotice,$ApproveRecoveryPair,$ApproveRegistrationFour) |
    Where-Object { $_.IsPresent })
if ($Action -eq 'Application' -and $approvedScopes.Count -ne 1) {
    throw 'Explicit approval for exactly one scope is required. No delivery attempted.'
}
if (!(Test-Path -LiteralPath $keyPath) -or !(Test-Path -LiteralPath $routePath)) {
    throw 'Dashboard key file and separate routing file required. No fallback or delivery.'
}
Assert-MadeasiPrivatePath $routePath
$route = Import-Clixml -LiteralPath $routePath
Assert-MadeasiRoute $route
$dashboardKey = Read-MadeasiDashboardKey
if ($Action -eq 'Application') {
    & (Join-Path $PSScriptRoot 'resend-application.ps1')
} elseif ($Action -eq 'Check') {
    Write-Output 'Local format, routing and permissions passed. No authentication or delivery attempted.'
}
