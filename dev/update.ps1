<#
.SYNOPSIS
  Installs or updates a zip install of the Minimal Pond plugin from its GitHub releases.

.DESCRIPTION
  Zip installs only. Rune does not update zip plugins; it only updates the app. This script downloads the latest
  release asset (minimal-pond-<version>.zip), backs up the installed folder, and replaces it. Minimal Pond's settings,
  chosen wallpaper paths and cached wallpaper copies live in Rune's plugin store, outside the plugin folder, so they are
  never touched.

  It refuses to run when Minimal Pond is installed as a package (opencode plugin add): update that one with
  "opencode plugin update". It also refuses to replace a junction or symbolic link (a development checkout or a
  package link).

.PARAMETER PluginsDir
  The Rune plugins folder. Default: %APPDATA%\rune-opencode\plugins

.PARAMETER Repo
  GitHub repository. Default: anak1n-twelf/rune-minimal-pond

.PARAMETER Check
  Only print the installed and latest versions.

.PARAMETER Force
  For a zip install, replace even when the installed version looks current. It never overrides a package install or
  a junction.

.EXAMPLE
  pwsh dev/update.ps1 -Check

.EXAMPLE
  pwsh dev/update.ps1
#>
param(
  [string]$PluginsDir = "$env:APPDATA\rune-opencode\plugins",
  [string]$Repo = "anak1n-twelf/rune-minimal-pond",
  [switch]$Check,
  [switch]$Force
)

$ErrorActionPreference = "Stop"
$target = Join-Path $PluginsDir "minimal-pond"
$headers = @{ "User-Agent" = "rune-minimal-pond-updater"; "Accept" = "application/vnd.github+json" }

# JSONC (comments and trailing commas) as text, or $null when the file cannot be read.
function Read-ConfigText([string]$Path) {
  try {
    $raw = Get-Content -Path $Path -Raw -ErrorAction Stop
  } catch {
    return $null
  }
  $out = New-Object System.Text.StringBuilder
  $inString = $false
  $escape = $false
  $i = 0
  while ($i -lt $raw.Length) {
    $c = $raw[$i]
    if ($inString) {
      [void]$out.Append($c)
      if ($escape) { $escape = $false }
      elseif ($c -eq '\') { $escape = $true }
      elseif ($c -eq '"') { $inString = $false }
      $i += 1
    } elseif ($c -eq '"') {
      $inString = $true
      [void]$out.Append($c)
      $i += 1
    } elseif ($c -eq '/' -and $i + 1 -lt $raw.Length -and $raw[$i + 1] -eq '/') {
      while ($i -lt $raw.Length -and $raw[$i] -ne "`n") { $i += 1 }
    } elseif ($c -eq '/' -and $i + 1 -lt $raw.Length -and $raw[$i + 1] -eq '*') {
      $i += 2
      while ($i + 1 -lt $raw.Length -and -not ($raw[$i] -eq '*' -and $raw[$i + 1] -eq '/')) { $i += 1 }
      $i += 2
    } else {
      [void]$out.Append($c)
      $i += 1
    }
  }
  return $out.ToString()
}

# A Minimal Pond entry in OpenCode's "plugins" config (a package install), or $null.
function Get-PackagePlugin {
  $dirs = @()
  if ($env:XDG_CONFIG_HOME) { $dirs += (Join-Path $env:XDG_CONFIG_HOME "opencode") }
  if ($env:USERPROFILE) { $dirs += (Join-Path $env:USERPROFILE ".config\opencode") }
  if ($env:HOME) { $dirs += (Join-Path $env:HOME ".config\opencode") }
  $seen = @{}
  foreach ($dir in $dirs) {
    if ($seen.ContainsKey($dir)) { continue }
    $seen[$dir] = $true
    foreach ($name in @("opencode.jsonc", "opencode.json")) {
      $path = Join-Path $dir $name
      if (-not (Test-Path -LiteralPath $path)) { continue }
      $text = Read-ConfigText $path
      if ($null -eq $text) { continue }
      $config = $null
      try { $config = ([regex]::Replace($text, ',(?=\s*[}\]])', '') | ConvertFrom-Json) } catch { $config = $null }
      if ($null -ne $config) {
        $prop = $config.PSObject.Properties["plugins"]
        if ($null -ne $prop) {
          foreach ($entry in @($prop.Value)) {
            if ($entry -is [string] -and $entry -match 'minimal-pond') {
              return @{ Path = $path; Entry = $entry }
            }
          }
        }
      } elseif ($text -match '"plugins"\s*:\s*\[[^\]]*minimal-pond') {
        return @{ Path = $path; Entry = "minimal-pond" }
      }
    }
  }
  return $null
}

function Get-InstalledVersion {
  $manifest = Join-Path $target "plugin.toml"
  if (-not (Test-Path $manifest)) { return $null }
  $m = Select-String -Path $manifest -Pattern '^\s*version\s*=\s*"([^"]+)"' | Select-Object -First 1
  if ($m) { return $m.Matches[0].Groups[1].Value }
  return "unknown"
}

# A package install lives in OpenCode's cache and is listed in its config. A zip copy next to it would
# duplicate the plugin ID, so this script leaves package installs alone completely.
$package = Get-PackagePlugin
if ($package) {
  Write-Host "Minimal Pond is installed as a package ($($package.Entry)) in $($package.Path)."
  Write-Host "This script only updates zip installs and will not touch it."
  Write-Host "Update the package with: opencode plugin update"
  if ($Check) { return }
  throw "Minimal Pond is installed as a package. Update it with 'opencode plugin update'; to use the zip instead, remove the package first with 'opencode plugin remove'."
}

Write-Host "Querying https://github.com/$Repo/releases/latest ..."
$release = Invoke-RestMethod -Uri "https://api.github.com/repos/$Repo/releases/latest" -Headers $headers
$asset = $release.assets | Where-Object { $_.name -match '^minimal-pond-.*\.zip$' } | Select-Object -First 1
if (-not $asset) { throw "The latest release ($($release.tag_name)) has no minimal-pond-*.zip asset." }

$installed = Get-InstalledVersion
Write-Host "Installed: $(if ($installed) { $installed } else { 'none' })"
Write-Host "Latest:    $($release.tag_name)  ($($asset.name), $([math]::Round($asset.size / 1KB)) KB)"

if ($Check) { return }

if ($installed -eq $release.tag_name.TrimStart("v") -and -not $Force) {
  Write-Host "Already up to date. Use -Force to reinstall."
  return
}

if (Test-Path $target) {
  $item = Get-Item $target -Force
  if ($item.Attributes -band [IO.FileAttributes]::ReparsePoint) {
    throw "$target is a junction or symbolic link (development checkout or package link). This script only updates zip installs and will not replace it."
  }
}

$tmp = Join-Path $env:TEMP ("rune-minimal-pond-update-" + [guid]::NewGuid().ToString("N"))
New-Item -ItemType Directory -Force $tmp | Out-Null
$zip = Join-Path $tmp $asset.name
Write-Host "Downloading $($release.tag_name) ..."
Invoke-WebRequest -Uri $asset.browser_download_url -Headers @{ "User-Agent" = "rune-minimal-pond-updater" } -OutFile $zip
Expand-Archive -Path $zip -DestinationPath $tmp -Force

$staged = Join-Path $tmp "minimal-pond"
if (-not (Test-Path (Join-Path $staged "plugin.toml"))) { throw "The release does not contain minimal-pond/plugin.toml." }
if (-not (Test-Path (Join-Path $staged "init.js"))) { throw "The release does not contain minimal-pond/init.js." }

$stamp = Get-Date -Format "yyyyMMdd-HHmmss"
$backups = Join-Path (Split-Path $PluginsDir -Parent) "plugin-backups"
if (Test-Path $target) {
  New-Item -ItemType Directory -Force $backups | Out-Null
  $backup = Join-Path $backups ("minimal-pond-" + $stamp)
  Copy-Item $target $backup -Recurse -Force
  Write-Host "Backup: $backup"
  Remove-Item $target -Recurse -Force
}

New-Item -ItemType Directory -Force $PluginsDir | Out-Null
Move-Item $staged $target
Remove-Item $tmp -Recurse -Force -ErrorAction SilentlyContinue

Write-Host ""
Write-Host "Installed $($release.tag_name) at $target"
Write-Host "Reload it in Rune: Settings > Extensions > Plugins > Minimal Pond > Reload, or restart Rune."
Write-Host "Minimal Pond's settings and cached wallpapers in Rune's plugin store were not touched."
