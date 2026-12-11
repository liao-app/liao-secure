# Copyright 2026 Liao Team
# SPDX-License-Identifier: AGPL-3.0-only
#
# Liao Secure: fetch an official Signal Desktop release, apply the Liao
# patches, build it for Windows and copy the program folder to -OutDir.
#
#   powershell -NoProfile -ExecutionPolicy Bypass -File scripts\apply-and-build.ps1 `
#       [-Version v8.38.0] [-SourceDir D:\b\sigsrc] [-OutDir D:\b\out] [-NodeDir D:\b\node]
#
# Defaults: -Version from UPSTREAM_VERSION, folders next to this repository
# (..\sigsrc, ..\sigout\<version>, ..\sigtools\node). Keep the paths short:
# node_modules goes deep and Windows still trips over long paths.
#
# Needs: git, Node.js of the version in the source's .nvmrc (pass -NodeDir),
# Visual Studio C++ build tools, Python 3. The script runs itself and every
# child at below-normal priority, and builds only one thing at a time.

param(
  [string]$Version,
  [string]$SourceDir,
  [string]$OutDir,
  [string]$NodeDir
)

$ErrorActionPreference = 'Stop'
$repo = Split-Path -Parent $PSScriptRoot
$parent = Split-Path -Parent $repo
if (-not $Version) { $Version = (Get-Content (Join-Path $repo 'UPSTREAM_VERSION') -Raw).Trim() }
if (-not $SourceDir) { $SourceDir = Join-Path $parent 'sigsrc' }
if (-not $OutDir) { $OutDir = Join-Path $parent ('sigout\' + $Version) }
if (-not $NodeDir) { $NodeDir = Join-Path $parent 'sigtools\node' }

# Below-normal priority for this process; children inherit it.
(Get-Process -Id $PID).PriorityClass = 'BelowNormal'

if (Test-Path (Join-Path $NodeDir 'node.exe')) { $env:PATH = "$NodeDir;$env:PATH" }
$env:COREPACK_ENABLE_DOWNLOAD_PROMPT = '0'
$env:CI = 'true'                     # no interactive prompts from pnpm
$env:ELECTRON_BUILDER_ALLOW_UNRESOLVED_DEPENDENCIES = 'true'

$started = Get-Date
function Step([string]$name) {
  $t = [int]((Get-Date) - $started).TotalSeconds
  Write-Host ("[{0,5}s] == {1}" -f $t, $name)
}
function Run([string]$exe, [string[]]$arguments) {
  & $exe @arguments
  if ($LASTEXITCODE -ne 0) { throw "$exe $($arguments -join ' ') failed with exit code $LASTEXITCODE" }
}
function Pnpm([string[]]$arguments) {
  Run 'corepack' (@('pnpm') + $arguments)
}

Step "Liao Secure build: Signal Desktop $Version"
Step "source $SourceDir -> program folder $OutDir"
Run 'node' @('--version')

# 1. Official source at the release tag, line endings exactly as upstream
if (-not (Test-Path (Join-Path $SourceDir '.git'))) {
  Step 'clone official source'
  Run 'git' @('-c', 'core.autocrlf=false', 'clone', '--quiet', '--depth', '1', '--branch', $Version,
    'https://github.com/signalapp/Signal-Desktop.git', $SourceDir)
  Run 'git' @('-C', $SourceDir, 'config', 'core.autocrlf', 'false')
} else {
  Step 'reset existing source to the release tag (node_modules kept)'
  Run 'git' @('-C', $SourceDir, 'config', 'core.autocrlf', 'false')
  Run 'git' @('-C', $SourceDir, 'fetch', '--quiet', '--depth', '1', 'origin', 'tag', $Version)
  Run 'git' @('-C', $SourceDir, 'checkout', '--quiet', '--force', $Version)
  $index = Join-Path $SourceDir '.git\index'
  if (Test-Path $index) { Remove-Item $index }
  Run 'git' @('-C', $SourceDir, 'reset', '--quiet', '--hard', $Version)
  Run 'git' @('-C', $SourceDir, 'clean', '-fdxq', '-e', 'node_modules')
}

# 2. Source patches
Step 'apply patches'
$patches = Get-ChildItem (Join-Path $repo 'patches') -Filter '*.patch' | Sort-Object Name
foreach ($p in $patches) {
  Write-Host "   $($p.Name)"
  Run 'git' @('-C', $SourceDir, 'apply', '--whitespace=nowarn', $p.FullName)
}

# 3. JSON edits: names, app id, updates off
Step 'liao-config'
Run 'node' @((Join-Path $PSScriptRoot 'liao-config.mjs'), $SourceDir)

Push-Location $SourceDir
try {
  # 4. Dependencies. Always run it: it also builds the workspace packages
  #    (packages/*/dist, e.g. windows-ucv) that the clean step above removed.
  #    With node_modules and the pnpm store already there it takes ~1 minute.
  Step 'pnpm install'
  Pnpm @('install', '--frozen-lockfile')

  # 5. Icons
  Step 'icons'
  Run 'node' @((Join-Path $PSScriptRoot 'liao-icons.mjs'), $SourceDir)
  Pnpm @('run', 'build:tray-icons')

  # 6. Generated code, bundles, styles
  Step 'generate'
  Pnpm @('run', 'generate')

  # 7. Program folder only (no installer, no signing)
  Step 'electron-builder --dir'
  $release = Join-Path $SourceDir 'release'
  if (Test-Path $release) { Remove-Item -Recurse -Force $release }
  # Same as upstream `pnpm run build:release`, called directly: on Windows its
  # `--config.extraMetadata.environment=$SIGNAL_ENV` is never expanded and the
  # app would ship with environment "%SIGNAL_ENV%".
  $env:SIGNAL_ENV = 'production'
  $env:NODE_OPTIONS = '--import=tsx'
  try {
    Pnpm @('exec', 'electron-builder', '--config.extraMetadata.environment=production',
      '--config.directories.output=release', '--win', '--x64', '--dir')
  } finally {
    Remove-Item Env:NODE_OPTIONS
  }
} finally {
  Pop-Location
}

# 8. Copy out
Step 'copy program folder'
$unpacked = Join-Path $SourceDir 'release\win-unpacked'
if (-not (Test-Path (Join-Path $unpacked 'LiaoSecure.exe'))) { throw "LiaoSecure.exe not found in $unpacked" }
if (Test-Path $OutDir) { Remove-Item -Recurse -Force $OutDir }
New-Item -ItemType Directory -Force -Path $OutDir | Out-Null
Copy-Item -Recurse -Force (Join-Path $unpacked '*') $OutDir

$size = (Get-ChildItem -Recurse -File $OutDir | Measure-Object Length -Sum).Sum
Step ("done: {0}\LiaoSecure.exe, {1:N0} MB" -f $OutDir, ($size / 1MB))
