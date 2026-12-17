# Refreshes the two committed transport/Family Quarter CSV artifacts.
#
# The transport tab is fetched live from the public Google gviz CSV endpoint.
# The Family Quarter tab is intentionally copied from the preserved
# scraped_google_sheet/Family_Quarter.csv: the live tab now contains 1-4 Shed
# data, and the preserved 336-row copy is the confirmed source.
#
# Usage:
#   powershell -ExecutionPolicy Bypass -File scripts/fetch_transport_family_sheets.ps1
#   powershell -ExecutionPolicy Bypass -File scripts/fetch_transport_family_sheets.ps1 -FamilySource C:\path\Family_Quarter.csv

param(
    [string]$FamilySource = (Join-Path $PSScriptRoot '..\..\scraped_google_sheet\Family_Quarter.csv')
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

$repoRoot = Split-Path -Parent $PSScriptRoot
$dataDir = Join-Path $repoRoot 'database\data'
$transportPath = Join-Path $dataDir 'Update_Transport_20.10.2026.csv'
$familyPath = Join-Path $dataDir 'Family_Quarter.csv'
$transportUrl = 'https://docs.google.com/spreadsheets/d/1jViteA4nr71LlJYQ-Erv5UEH88Le72GqxE1E_IO2AHI/gviz/tq?tqx=out:csv&sheet=Update%20Transport%2020.10.2026'

if (-not (Test-Path -LiteralPath $dataDir)) {
    New-Item -ItemType Directory -Path $dataDir | Out-Null
}

if (-not (Test-Path -LiteralPath $FamilySource)) {
    throw "Family source CSV not found: $FamilySource"
}

Write-Host "Fetching transport tab..."
$response = Invoke-WebRequest -Uri $transportUrl -UseBasicParsing
$transportContent = [string]$response.Content

if ($transportContent -notmatch 'Transport Category Item Information' -or $transportContent -notmatch 'Store Stock \(Use\)') {
    throw 'The transport response does not look like the expected sheet header.'
}

$utf8NoBom = New-Object System.Text.UTF8Encoding($false)
[System.IO.File]::WriteAllText($transportPath, $transportContent, $utf8NoBom)
Copy-Item -LiteralPath $FamilySource -Destination $familyPath -Force

$transportHeaders = @('c0','c1','c2','c3','c4','c5','c6','c7','c8','c9','c10','c11','c12','c13','c14','c15','c16','c17','c18','c19','c20','c21','c22','c23','c24')
$familyHeaders = @('c0','c1','c2','c3','c4','c5','c6')

function Convert-ToQty([string]$value) {
    $trimmed = $value.Trim().Replace(',', '')
    if ($trimmed -eq '') { return 0.0 }
    return [double]$trimmed
}

function Get-SheetStats([string]$path, [string[]]$headers) {
    $rows = Import-Csv -LiteralPath $path -Header $headers
    $valid = @()
    foreach ($row in $rows) {
        $code = [string]$row.c0
        $name = [string]$row.c1
        if ($code -match 'Item Code' -or $name -match 'Item Name' -or $name.Trim() -eq '') { continue }
        $valid += $row
    }

    $good = 0.0
    $used = 0.0
    foreach ($row in $valid) {
        $good += Convert-ToQty ([string]$row.c2)
        $used += Convert-ToQty ([string]$row.c4)
    }

    return [pscustomobject]@{
        Lines = (Get-Content -LiteralPath $path).Count
        ValidRows = $valid.Count
        Good = [math]::Round($good, 4)
        Used = [math]::Round($used, 4)
    }
}

$transportStats = Get-SheetStats $transportPath $transportHeaders
$familyStats = Get-SheetStats $familyPath $familyHeaders

Write-Host ''
Write-Host 'Transport:'
$transportStats | Format-List
Write-Host 'Family Quarter (preserved copy):'
$familyStats | Format-List

if ($transportStats.ValidRows -lt 400) {
    throw "Transport row count looks too low: $($transportStats.ValidRows)"
}
if ($familyStats.ValidRows -lt 300) {
    throw "Family Quarter row count looks too low: $($familyStats.ValidRows)"
}

Write-Host "Wrote $transportPath"
Write-Host "Wrote $familyPath"
