$ErrorActionPreference = 'Stop'
$repoRoot = Split-Path $PSScriptRoot -Parent
$projectRoot = Split-Path $repoRoot -Parent
$runtimeRoot = Join-Path $projectRoot 'Live Coding'
$pythonExe = Join-Path $runtimeRoot '.venv\Scripts\python.exe'
if (-not (Test-Path -LiteralPath $pythonExe)) { throw 'Install requirements.txt into the project Live Coding .venv first.' }
try { $existing = Invoke-RestMethod 'http://127.0.0.1:18861/_live/status' -TimeoutSec 2 } catch { $existing = $null }
if (-not $existing) {
  $serverFile = Join-Path $PSScriptRoot 'server.py'
  $process = Start-Process -FilePath $pythonExe -ArgumentList @(('"' + $serverFile + '"')) -WorkingDirectory $PSScriptRoot -WindowStyle Hidden -RedirectStandardOutput (Join-Path $runtimeRoot 'server.stdout.log') -RedirectStandardError (Join-Path $runtimeRoot 'server.stderr.log') -PassThru
  $process.Id | Set-Content -LiteralPath (Join-Path $runtimeRoot 'server.pid')
}
Write-Host 'PicoAgents: http://127.0.0.1:18861/#/agents/codex-front-end'
Write-Host 'AgentField: http://127.0.0.1:18862/playground/codex-coder.build_page'
