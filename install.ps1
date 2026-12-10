<#
.SYNOPSIS
  CLI installer for Antigravity Clawd Mascot (Windows).

.EXAMPLE
  .\install.ps1 -Action status
  .\install.ps1 -Action verify
  .\install.ps1 -Action install
  .\install.ps1 -Action uninstall
#>
param(
  [ValidateSet('install', 'uninstall', 'restore', 'status', 'verify')]
  [string]$Action = 'install',

  [string]$Path = ''
)

$ErrorActionPreference = 'Stop'

function Resolve-NodeExecutable {
  $nodeCmd = Get-Command node -ErrorAction SilentlyContinue
  if ($nodeCmd -and $nodeCmd.Source) { return $nodeCmd.Source }

  $candidates = @()
  if ($env:ProgramFiles) { $candidates += (Join-Path $env:ProgramFiles 'nodejs\node.exe') }
  if (${env:ProgramFiles(x86)}) { $candidates += (Join-Path ${env:ProgramFiles(x86)} 'nodejs\node.exe') }
  if ($env:LOCALAPPDATA) { $candidates += (Join-Path $env:LOCALAPPDATA 'Programs\nodejs\node.exe') }
  if ($env:NVM_SYMLINK) { $candidates += (Join-Path $env:NVM_SYMLINK 'node.exe') }
  if ($env:USERPROFILE) { $candidates += (Join-Path $env:USERPROFILE 'scoop\shims\node.exe') }

  foreach ($c in $candidates) {
    if ($c -and (Test-Path -LiteralPath $c)) { return $c }
  }
  return $null
}

$nodeExe = Resolve-NodeExecutable
if (-not $nodeExe) {
  Write-Host "Error: Node.js 18+ is required, but 'node' was not found." -ForegroundColor Red
  exit 1
}

$nodeMajor = [int](& $nodeExe -p "process.versions.node.split('.')[0]")
if ($nodeMajor -lt 18) {
  Write-Host "Error: Node.js 18+ is required." -ForegroundColor Red
  exit 1
}

if ($Action -in @('install', 'uninstall', 'restore')) {
  $running = Get-Process -Name 'Antigravity' -ErrorAction SilentlyContinue
  if ($running) {
    Write-Host "Error: Cannot $Action while Antigravity is running." -ForegroundColor Red
    Write-Host "Close Antigravity completely (including the system tray icon) and try again." -ForegroundColor Yellow
    exit 1
  }
}

$cliPath = Join-Path $PSScriptRoot 'manage-clawd.cjs'
$argsList = @($cliPath, $Action)
if ($Path) { $argsList += $Path }

& $nodeExe @argsList
exit $LASTEXITCODE
