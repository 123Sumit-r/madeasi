# Run only after the local owner approves. No elevation or parent ACL changes.
[CmdletBinding(SupportsShouldProcess)]
param([ValidatePattern('^[a-z][a-z0-9]{2,15}$')][string]$Round)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$owner = [Security.Principal.WindowsIdentity]::GetCurrent().User
$system = [Security.Principal.SecurityIdentifier]::new('S-1-5-18')
$targets = @('.beta-private')
$suffixes = if ($Round) { @("-round-$Round") } else { @('', '-qa') }
foreach ($suffix in $suffixes) {
    $targets += ".env.beta$suffix"
    $targets += ".beta-private\madeasi-beta1$suffix.json"
}
$items = foreach ($relative in $targets) {
    $path = Join-Path $root $relative
    if (!(Test-Path -LiteralPath $path)) { continue }
    $item = Get-Item -Force -LiteralPath $path
    if ($item.Attributes -band [IO.FileAttributes]::ReparsePoint -or $item.LinkType) { throw 'Linked path refused' }
    if ($item.PSIsContainer -ne ($relative -eq '.beta-private')) { throw 'Unexpected file type' }
    $acl = Get-Acl -LiteralPath $path
    if ($acl.GetOwner([Security.Principal.SecurityIdentifier]) -ne $owner) { throw 'Run as the file owner' }
    $item
}
foreach ($item in $items) {
    $acl = Get-Acl -LiteralPath $item.FullName
    $acl.SetAccessRuleProtection($true, $false)
    foreach ($rule in @($acl.Access)) { $acl.RemoveAccessRuleSpecific($rule) }
    $flags = if ($item.PSIsContainer) { 'ContainerInherit, ObjectInherit' } else { 'None' }
    foreach ($sid in @($owner, $system)) {
        $acl.AddAccessRule([Security.AccessControl.FileSystemAccessRule]::new(
            $sid, 'FullControl', $flags, 'None', 'Allow'))
    }
    if ($PSCmdlet.ShouldProcess($item.Name, 'Restrict to owner and SYSTEM')) {
        Set-Acl -LiteralPath $item.FullName -AclObject $acl
        $actual = Get-Acl -LiteralPath $item.FullName
        $rules = $actual.GetAccessRules($true,$true,[Security.Principal.SecurityIdentifier])
        if (!$actual.AreAccessRulesProtected -or $rules.Count -ne 2 -or
            @($rules | Where-Object { $_.IdentityReference -notin @($owner,$system) }).Count) {
            throw 'Unexpected permissions after update'
        }
        Write-Output "Verified owner and SYSTEM only for $($item.Name)"
    }
}
