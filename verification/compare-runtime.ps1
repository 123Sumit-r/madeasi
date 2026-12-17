# Offline comparison against the earlier Day 10 candidate on this workstation.
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.IO.Compression.FileSystem
$project = $env:E2E_PROJECT
if ($project -notmatch '^mqday10-[a-f0-9]{8,16}$') { throw 'Unexpected project' }
$previous = Get-Content -Raw docs/day-10/images.json | ConvertFrom-Json
$report = [ordered]@{project=$project; comparedTo=$previous.project; services=[ordered]@{}}
$scratch = ".verification-logs/$project"
New-Item -ItemType Directory -Path $scratch -Force | Out-Null
function Get-ImageLayers([string]$id) {
    $lines = docker --context desktop-linux image inspect -f '{{json .RootFS.Layers}}' $id
    if ($LASTEXITCODE) { throw 'Missing local image' }
    return ($lines | ConvertFrom-Json)
}
function Get-BackendLibraries([string]$container,[string]$file) {
    docker --context desktop-linux cp "${container}:/app/app.jar" $file
    if ($LASTEXITCODE) { throw 'Unable to read backend artifact' }
    $jar = [IO.Compression.ZipFile]::OpenRead((Resolve-Path $file).Path)
    try {
        foreach ($entry in $jar.Entries) {
            if ($entry.FullName -notlike 'BOOT-INF/lib/*.jar') { continue }
            $stream = $entry.Open()
            try { $hash = (Get-FileHash -InputStream $stream -Algorithm SHA256).Hash }
            finally { $stream.Dispose() }
            "$hash  $($entry.Name)"
        }
    } finally { $jar.Dispose() }
}
foreach ($service in 'frontend','postgres','ai-service','backend') {
    $container = "$project-$service-1"
    $oldId = 'sha256:' + $previous.imageIdSHA256.$service
    $id = docker --context desktop-linux inspect -f '{{.Image}}' $container
    if ($LASTEXITCODE) { throw "Missing $container" }
    $old = @(Get-ImageLayers $oldId)
    $current = @(Get-ImageLayers $id)
    $same = 0
    while ($same -lt $old.Count -and $same -lt $current.Count -and $old[$same] -eq $current[$same]) { $same++ }
    $report.services[$service] = [ordered]@{image=$id; earlierImage=$oldId; matchingInitialLayers=$same; layers=$current.Count; earlierLayers=$old.Count}
}
$prior = "$($previous.project)-backend-1"
if ((docker --context desktop-linux inspect -f '{{.Image}}' $prior) -ne $report.services.backend.earlierImage) { throw 'Unexpected comparison image' }
$oldLibraries = @(Get-BackendLibraries $prior "$scratch/previous.jar" | Sort-Object)
$newLibraries = @(Get-BackendLibraries "$project-backend-1" "$scratch/current.jar" | Sort-Object)
if ($newLibraries.Count -eq 0 -or $oldLibraries.Count -eq 0) { throw 'No nested libraries' }
$report.backendLibraries = $newLibraries.Count
$report.libraryDifferences = @(Compare-Object $oldLibraries $newLibraries).Count
$newLibraries | Set-Content -Encoding ascii "docs/day-10/$project/libraries.txt"
$report | ConvertTo-Json -Depth 5 | Set-Content -Encoding ascii "docs/day-10/$project/images.json"
Get-Content "docs/day-10/$project/images.json"
