param([string]$Name = 'MADEASI-V1.0.0-local')
$ErrorActionPreference = 'Stop'
if ($Name -notmatch '^[A-Za-z0-9][A-Za-z0-9_.-]+$') { throw 'Invalid archive name' }
Add-Type -AssemblyName System.IO.Compression.FileSystem
$root = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$dest = Join-Path $root 'release'
New-Item -ItemType Directory -Path $dest -Force | Out-Null
$zip = Join-Path $dest "$Name.zip"
if (Test-Path -LiteralPath $zip) { throw 'Choose a new name to preserve the existing package' }

# Include only source, build inputs, guides and curated verification evidence.
$dirs = @('backend/src','backend/.mvn','frontend/src','frontend/public','frontend/tests',
    'frontend/e2e','ai-service/app','ai-service/tests','database','documentation','docs','verification')
$files = @('.env.example','.gitignore','docker-compose.yml','backend/pom.xml','backend/mvnw',
    'backend/mvnw.cmd','frontend/package.json','frontend/package-lock.json','frontend/.oxlintrc.json',
    'frontend/vite.config.js','frontend/nginx.conf','frontend/index.html','ai-service/requirements.txt',
    'ai-service/constraints-linux.txt')
foreach ($service in 'ai-service','backend','frontend') {
    $files += "$service/Dockerfile","$service/.dockerignore","$service/.env.example"
}
$files += (Get-ChildItem -LiteralPath $root -Filter '*.md' -File).Name
foreach ($dir in $dirs) {
    foreach ($item in Get-ChildItem -LiteralPath (Join-Path $root $dir) -Recurse -Force -File) {
        if ($item.Attributes -band [IO.FileAttributes]::ReparsePoint) { throw 'Unexpected link' }
        $path = $item.FullName.Substring($root.Length+1).Replace('\','/')
        if ($path -match '(^|/)(__pycache__|node_modules|target|dist|\.git|\.m2|\.verification-logs)/') { continue }
        if ($item.Name -eq 'Dockerfile' -or $item.Extension -match '^\.(java|properties|js|jsx|mjs|cjs|css|html|svg|png|ico|py|sql|md|txt|csv|sarif|json|ps1|gitkeep)$') {
            $files += $path
        }
    }
}
$expected = @{}
$partial = "$zip.partial"
$archive = [IO.Compression.ZipFile]::Open($partial,'Create')
try {
    foreach ($path in ($files | Sort-Object -Unique)) {
        $source = Join-Path $root $path
        if ($path -notmatch '\.(png|ico)$') {
            $body = [IO.File]::ReadAllText($source)
            if ($body -match '(?m)^[ \t]*(POSTGRES_PASSWORD|DB_PASSWORD|JWT_SECRET)[ \t]*=[ \t]*\S+' -or
                $body -match '-----BEGIN (RSA |EC |OPENSSH )?PRIVATE KEY-----|\beyJ[\w-]{12,}\.[\w-]{12,}\.[\w-]{24,}') {
                throw "Review secret pattern in $path"
            }
        }
        $expected[$path] = (Get-FileHash -LiteralPath $source -Algorithm SHA256).Hash
        [IO.Compression.ZipFileExtensions]::CreateEntryFromFile($archive,$source,$path) | Out-Null
    }
} finally { $archive.Dispose() }

$reader = [IO.Compression.ZipFile]::OpenRead($partial)
try {
    if ($reader.Entries.Count -ne $expected.Count) { throw 'Unexpected entry count' }
    foreach ($entry in $reader.Entries) {
        $stream = $entry.Open()
        try { $hash = (Get-FileHash -InputStream $stream -Algorithm SHA256).Hash }
        finally { $stream.Dispose() }
        if ($expected[$entry.FullName] -ne $hash) { throw "Archive mismatch at $($entry.FullName)" }
    }
} finally { $reader.Dispose() }
[IO.File]::Move($partial,$zip)
$digest = (Get-FileHash -LiteralPath $zip -Algorithm SHA256).Hash.ToLowerInvariant()
"$digest  $Name.zip" | Set-Content -LiteralPath "$zip.sha256" -Encoding ascii
Write-Output "Verified $($expected.Count) files in $zip"
Write-Output $digest
