<#
.SYNOPSIS
  Fetch non-text results (screenshots, traces, big reports) from the Jetson into jetson-transfer/ on the laptop.

.EXAMPLE
  $env:JETSON_HOST = "nvidia@jetson.local"
  .\tools\sync\jetson-fetch.ps1 -Remote jetson-transfer

.NOTES
  Reads JETSON_HOST (user@host, required) and JETSON_DIR (repo folder on the Jetson, default ~/American-Revolution-Campaign).
  -Remote is a path inside the repo on the Jetson; the copy lands in ./jetson-transfer/ (gitignored).
  Small text reports belong in docs/jetson/reports/ and travel through git instead.
#>
param(
  [string]$Remote = 'jetson-transfer',
  [string]$Target = $env:JETSON_HOST,
  [string]$Dir = $(if ($env:JETSON_DIR) { $env:JETSON_DIR } else { '~/American-Revolution-Campaign' })
)

$ErrorActionPreference = 'Stop'
if (-not $Target) { throw 'Set JETSON_HOST first, for example: $env:JETSON_HOST = "nvidia@jetson.local"' }

$remotePath = ($Remote -replace '\\', '/').TrimStart('/')
if ($remotePath -match '\.\.') { throw 'Remote path must stay inside the repo.' }

New-Item -ItemType Directory -Force -Path 'jetson-transfer' | Out-Null
Write-Host "Fetching ${Target}:$Dir/$remotePath into jetson-transfer/"
scp -r "${Target}:${Dir}/${remotePath}" 'jetson-transfer/'
Write-Host 'Done.'
