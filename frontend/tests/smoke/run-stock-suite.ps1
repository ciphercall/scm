param(
  [switch]$SkipSeed,
  [switch]$SkipBatch09,
  [switch]$SkipBatch10
)

$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest

$frontendRoot = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
$workspaceRoot = Split-Path -Parent $frontendRoot
$artifactsDir = Join-Path $frontendRoot 'tests\artifacts\stock-suite'
$udwScript = Join-Path $workspaceRoot 'Universal Docker World\udw.ps1'
$seedCommand = @(
  '-ExecutionPolicy', 'Bypass',
  '-File', $udwScript,
  '-Action', 'exec',
  '-PhpVersion', '8.3',
  '-Project', 'backend',
  'php', 'artisan', 'db:seed', '--class=Batch08LocalSmokeSeeder'
)

New-Item -ItemType Directory -Force -Path $artifactsDir | Out-Null

$stamp = Get-Date -Format 'yyyyMMdd-HHmmss'
$suiteLog = Join-Path $artifactsDir "stock-suite-$stamp.log"
$summaryPath = Join-Path $artifactsDir "stock-suite-$stamp-summary.json"
$steps = @()

Set-Content -Path $suiteLog -Value '' -Encoding UTF8

function Invoke-Step {
  param(
    [string]$Name,
    [scriptblock]$Script
  )

  $startedAt = Get-Date
  Add-Content -Path $suiteLog -Value "[$($startedAt.ToString('s'))] START $Name" -Encoding UTF8

  try {
    & $Script
    $endedAt = Get-Date
    Add-Content -Path $suiteLog -Value "[$($endedAt.ToString('s'))] PASS  $Name" -Encoding UTF8
    $script:steps += [pscustomobject]@{
      name = $Name
      status = 'passed'
      startedAt = $startedAt.ToString('s')
      endedAt = $endedAt.ToString('s')
      durationSeconds = [math]::Round(($endedAt - $startedAt).TotalSeconds, 2)
    }
  }
  catch {
    $endedAt = Get-Date
    Add-Content -Path $suiteLog -Value "[$($endedAt.ToString('s'))] FAIL  $Name" -Encoding UTF8
    Add-Content -Path $suiteLog -Value $_.Exception.ToString() -Encoding UTF8
    $script:steps += [pscustomobject]@{
      name = $Name
      status = 'failed'
      startedAt = $startedAt.ToString('s')
      endedAt = $endedAt.ToString('s')
      durationSeconds = [math]::Round(($endedAt - $startedAt).TotalSeconds, 2)
      error = $_.Exception.Message
    }
    throw
  }
}

function Invoke-Seed {
  $stepLog = Join-Path $artifactsDir "seed-$([guid]::NewGuid().ToString('N')).log"
  & powershell.exe @seedCommand *> $stepLog
  if (Test-Path $stepLog) {
    Add-Content -Path $suiteLog -Value (Get-Content -Path $stepLog -Raw) -Encoding UTF8
  }
  if ($LASTEXITCODE -ne 0) {
    throw 'Batch08LocalSmokeSeeder failed.'
  }
}

function Invoke-Smoke {
  param([string]$ScriptName)

  $stepLog = Join-Path $artifactsDir ("{0}-{1}.log" -f ($ScriptName -replace ':', '-'), [guid]::NewGuid().ToString('N'))

  Push-Location $frontendRoot
  try {
    & npm.cmd run $ScriptName *> $stepLog
    if (Test-Path $stepLog) {
      Add-Content -Path $suiteLog -Value (Get-Content -Path $stepLog -Raw) -Encoding UTF8
    }
    if ($LASTEXITCODE -ne 0) {
      throw "$ScriptName failed."
    }
  }
  finally {
    Pop-Location
  }
}

try {
  if (-not $SkipBatch09) {
    if (-not $SkipSeed) {
      Invoke-Step -Name 'seed-before-batch09' -Script { Invoke-Seed }
    }
    Invoke-Step -Name 'smoke-batch09' -Script { Invoke-Smoke -ScriptName 'smoke:batch09' }
  }

  if (-not $SkipBatch10) {
    if (-not $SkipSeed) {
      Invoke-Step -Name 'seed-before-batch10' -Script { Invoke-Seed }
    }
    Invoke-Step -Name 'smoke-batch10' -Script { Invoke-Smoke -ScriptName 'smoke:batch10' }
  }

  $summary = [pscustomobject]@{
    status = 'passed'
    log = $suiteLog
    steps = $steps
  }
  $summary | ConvertTo-Json -Depth 5 | Set-Content -Path $summaryPath -Encoding UTF8
  Write-Host "Stock suite passed. Summary: $summaryPath"
}
catch {
  $summary = [pscustomobject]@{
    status = 'failed'
    log = $suiteLog
    steps = $steps
    error = $_.Exception.Message
  }
  $summary | ConvertTo-Json -Depth 5 | Set-Content -Path $summaryPath -Encoding UTF8
  Write-Error "Stock suite failed. Summary: $summaryPath"
  throw
}