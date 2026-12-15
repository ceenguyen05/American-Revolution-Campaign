<#
.SYNOPSIS
  Send large files that git does not carry (for example the High-tier blob packs) from the laptop to the Jetson over scp.

.EXAMPLE
  $env:JETSON_HOST = "nvidia@jetson.local"
  .\tools\sync\jetson-send.ps1 -Path assets-src/blob-packs

.NOTES
  Reads JETSON_HOST (user@host, required) and JETSON_DIR (repo folder on the Jetson, default ~/American-Revolution-Campaign).
  Only these paths may be sent, so nothing raw or private leaves the laptop by accident:
    assets-src/blob-packs, assets-src/out, jetson-transfer
  Run from the repo root. See docs/WORKFLOW.md.
#>
param(
  [Parameter(Mandatory = $true)][string]$Path,
  [string]$Target = $env:JETSON_HOST,
  [string]$Dir = $(if ($env:JETSON_DIR) { $env:JETSON_DIR } else { '~/American-Revolution-Campaign' })
)

$ErrorActionPreference = 'Stop'
$allowed = @('assets-src/blob-packs', 'assets-src/out', 'jetson-transfer')

if (-not $Target) { throw 'Set JETSON_HOST first, for example: $env:JETSON_HOST = "nvidia@jetson.local"' }

$rel = ($Path -replace '\\', '/').TrimEnd('/')
if ($allowed -notcontains $rel) {
  throw "Path '$rel' is not allowed. Allowed: $($allowed -join ', ')"
}
if (-not (Test-Path -LiteralPath $rel)) { throw "Not found (run from the repo root): $rel" }

$parent = Split-Path -Path $rel -Parent
$parent = $parent -replace '\\', '/'
$remoteParent = if ($parent) { "$Dir/$parent" } else { $Dir }

Write-Host "Sending $rel to ${Target}:$remoteParent/"
ssh $Target "mkdir -p '$remoteParent'"
scp -r $rel "${Target}:${remoteParent}/"
Write-Host 'Done.'
