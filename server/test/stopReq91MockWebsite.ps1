# Stops only the exact local processes recorded during this agent's test session.
# Never discovers/kills an arbitrary port owner. Reused PIDs are refused.
param([switch]$VerifyOnly, [ValidateSet('all', 'backend', 'frontend')][string]$Service = 'all')
$ErrorActionPreference = 'Stop'
$req91Root = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '../..')).Path
$req91Lease = Join-Path $req91Root '.req91-local/running-processes.json'
if (-not (Test-Path -LiteralPath $req91Lease)) { throw 'No owned mock-session process record. Stop your own launcher terminals with Ctrl+C.' }
$req91Processes = Get-Content -LiteralPath $req91Lease -Raw | ConvertFrom-Json
foreach ($req91Entry in $req91Processes) {
    if ($Service -eq 'backend' -and $req91Entry.commandLine -notmatch 'req91MockWebsite.mjs backend') { continue }
    if ($Service -eq 'frontend' -and $req91Entry.commandLine -notmatch 'req91MockWebsite.mjs frontend|vite[/\\]bin[/\\]vite.js') { continue }
    $req91Process = Get-CimInstance Win32_Process -Filter ('ProcessId=' + [int]$req91Entry.processId)
    if (-not $req91Process) { continue }
    if ($req91Process.CreationDate.ToUniversalTime().ToString('o') -ne $req91Entry.createdAt -or $req91Process.CommandLine -cne $req91Entry.commandLine) {
        throw ('Process identity changed; refusing to stop PID ' + $req91Entry.processId)
    }
    if (-not $VerifyOnly) { Stop-Process -Id $req91Process.ProcessId }
}
if ($VerifyOnly) { Write-Output 'All recorded process identities verified; nothing stopped.' }
else { Write-Output 'Recorded local mock processes stopped. Normal .env files, other services and database files were not changed.' }
