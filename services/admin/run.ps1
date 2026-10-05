param([switch]$Install)
$ErrorActionPreference = 'Stop'
$panelRoot = (Resolve-Path (Join-Path $PSScriptRoot '../..')).Path
Set-Location -LiteralPath $panelRoot
if (-not (Test-Path -LiteralPath '.env.admin.local') -or -not (Test-Path -LiteralPath '.env.local')) {
    throw 'Configure .env.admin.local and .env.local first. See docs/admin-panel.md.'
}
$panelPython = Join-Path $panelRoot '.venv-admin/Scripts/python.exe'
if (-not (Test-Path -LiteralPath $panelPython)) {
    python -m venv .venv-admin
    $Install = $true
}
if ($Install) {
    & $panelPython -m pip install -r services/admin/requirements.txt
    if ($LASTEXITCODE -ne 0) { throw 'Python dependency installation failed.' }
}
$panelNodeCommand = Get-Command node -ErrorAction SilentlyContinue
$panelNode = if ($panelNodeCommand) { $panelNodeCommand.Source } else { Join-Path $env:USERPROFILE '.cache/codex-runtimes/codex-primary-runtime/dependencies/node/bin/node.exe' }
if (-not (Test-Path -LiteralPath $panelNode)) { throw 'Node.js 20.9+ is required.' }
New-Item -ItemType Directory -Path '.admin-runtime' -Force | Out-Null
$panelServices = @(
    @{Name='backend'; Port=8040; Health='http://127.0.0.1:8040/admin/health'; Service='ghestiroo-admin'; File=$panelPython; Args=@('-m','uvicorn','services.admin.app:app','--host','127.0.0.1','--port','8040')},
    @{Name='frontend'; Port=3040; Health='http://127.0.0.1:3040/api/health'; Service='ghestiroo'; File=$panelNode; Args=@('node_modules/next/dist/bin/next','dev','--hostname','127.0.0.1','--port','3040')}
)
foreach ($panelService in $panelServices) {
    if (Get-NetTCPConnection -LocalPort $panelService.Port -State Listen -ErrorAction SilentlyContinue) {
        $panelHealth = Invoke-RestMethod -Uri $panelService.Health -TimeoutSec 10
        if ($panelHealth.service -ne $panelService.Service) { throw "Port $($panelService.Port) is used by another service." }
        Write-Host "$($panelService.Name) is already running."
        continue
    }
    $panelProcess=Start-Process -FilePath $panelService.File -ArgumentList $panelService.Args -WorkingDirectory $panelRoot -WindowStyle Hidden -RedirectStandardOutput ".admin-runtime/$($panelService.Name).log" -RedirectStandardError ".admin-runtime/$($panelService.Name)-error.log" -PassThru
    $panelProcess.Id | Set-Content ".admin-runtime/$($panelService.Name).pid"
    Write-Host "Started $($panelService.Name); PID $($panelProcess.Id)."
}
Write-Host 'Panel: http://localhost:3040/admin | Customer cases: http://localhost:3040/dashboard/requests'
