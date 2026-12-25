# Before the long build: does this machine do everything that comes after it? Makes nothing that is kept.
#   xbox\tools\preflight.ps1             pack, sign, trust, verify, re-version and sign again, on a scrap package,
#                                        and the checks that sign.ps1 makes before signing: they pass a right one and refuse wrong ones
#   xbox\tools\preflight.ps1 -Install    the same, after looking at what the install test needs (Windows PowerShell 5.1)
# It does not install anything: that first happens with the real package.
param([switch]$Install)
$ErrorActionPreference = 'Stop'
. "$PSScriptRoot\say.ps1"
. "$PSScriptRoot\package.ps1"

if ($Install) {
  try { Get-Command Add-AppxPackage, Get-AppxPackage, Remove-AppxPackage -ErrorAction Stop | Out-Null; $there = @(Get-AppxPackage Veyrmarch.Shell) }
  catch { Stop-Check 'the app package commands' 'Add-, Get- and Remove-AppxPackage' "$_" 'They load in Windows PowerShell 5.1 only: the step needs shell: powershell.' }
  if ($there) { Stop-Check 'no Veyrmarch here yet' 'none installed' "$($there[0].Version)" 'The test installs, updates and removes the app, and would take this one with it. Use a clean machine.' }
  $service = Get-Service AppXSvc -ErrorAction SilentlyContinue
  if (-not $service -or "$($service.StartType)" -eq 'Disabled') { Stop-Check 'the Windows install service' 'AppXSvc, not disabled' "$(if ($service) { 'disabled' } else { 'no such service' })" 'This image cannot install app packages. Name another in xbox.yml.' }
  $policy = Get-ItemProperty 'HKLM:\SOFTWARE\Policies\Microsoft\Windows\Appx' -ErrorAction SilentlyContinue
  if ($policy -and $policy.AllowAllTrustedApps -eq 0) { Stop-Check 'apps from outside the Store' 'allowed' 'AllowAllTrustedApps is 0' 'The image forbids them by policy, so the install test cannot run on it.' }
  $view = 'HKLM:\SOFTWARE\WOW6432Node\Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}', 'HKCU:\SOFTWARE\Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}' |
    ForEach-Object { (Get-ItemProperty $_ -ErrorAction SilentlyContinue).pv } | Select-Object -First 1
  if ($view) { "WebView2 runtime $view" } else { Write-Note 'No WebView2 runtime is registered where it usually is. If the start test fails with an empty window, this is why.' }
  $why = ''
  for ($i = 0; $i -lt 3; $i++) {
    try { $why = "status $((Invoke-WebRequest 'https://veyrmarch.vercel.app/?platform=xbox' -UseBasicParsing -TimeoutSec 20).StatusCode)" } catch { $why = "$_" }
    if ($why -eq 'status 200') { break }
    Start-Sleep 5
  }
  if ($why -ne 'status 200') { Stop-Check 'the live game answers' 'status 200' $why 'The start test opens the real page. Once veyrmarch.vercel.app is up, re-run failed jobs.' }
}

Assert-Inputs
$at = "$pwd\rehearsal"
if (Test-Path $at) { Stop-Check 'room for the rehearsal' 'no folder named rehearsal' 'one is there' 'Look at what it holds and move it away.' }
New-Item -ItemType Directory "$at\files" | Out-Null
try {
  # /nv lets a package without an app through. It has the real one's identity and pictures, and one of the SDK's x64 programs under
  # the game's name. The pictures the real manifest names stand in a comment, where only our own check reads them.
  Copy-Item xbox/Veyrmarch/Assets "$at\files\Assets" -Recurse
  Copy-Item "$env:KIT\makepri.exe" "$at\files\Veyrmarch.exe"
  $named = @([regex]::Matches((Get-Content xbox/Veyrmarch/Package.appxmanifest -Raw), $NamesPicture) | ForEach-Object Value) -join ' '
  Set-Content "$at\files\AppxManifest.xml" -Encoding ascii -Value @"
<?xml version="1.0" encoding="utf-8"?>
<Package xmlns="http://schemas.microsoft.com/appx/manifest/foundation/windows10">
  <!-- $named -->
  <Identity Name="Veyrmarch.Shell" Publisher="CN=Veyrmarch" Version="$env:VERSION" ProcessorArchitecture="x64" />
  <Properties><DisplayName>Rehearsal</DisplayName><PublisherDisplayName>Veyrmarch</PublisherDisplayName><Logo>Assets\StoreLogo.png</Logo></Properties>
  <Resources><Resource Language="en-us" /></Resources>
  <Dependencies><TargetDeviceFamily Name="Windows.Universal" MinVersion="10.0.17763.0" MaxVersionTested="10.0.22621.0" /></Dependencies>
</Package>
"@
  Invoke-Kit makeappx @('pack', '/o', '/nv', '/d', "$at\files", '/p', "$at\first.msix") 'rehearsal: pack' 'The rehearsal''s own manifest is in xbox/tools/preflight.ps1.'
  $v = [version]$env:VERSION
  $up = "$($v.Major).$($v.Minor).$($v.Build).$($v.Revision + 1)"
  # what the checks before signing say of it, and of three that are wrong
  function Test-Checks([string]$What, [string]$Package, [string]$Version, [string]$Want) {
    $f = Get-PackageFault "$at\$Package.msix" $Version
    $got = if ($f) { "$($f.Check): $($f.Actual)" } else { 'nothing wrong' }
    if ($got -notlike "$Want*") { Stop-Check "rehearsal: the checks before signing, $What" $Want $got 'Pictures: look in xbox/Veyrmarch/Assets first. Otherwise Get-PackageFault in xbox/tools/package.ps1 does not work in this PowerShell.' }
  }
  Test-Checks 'a right package' first $env:VERSION 'nothing wrong'
  Test-Checks 'another version' first $up 'the built package''s identity'
  Set-Content "$at\files\Veyrmarch.exe" 'not a program'
  Invoke-Kit makeappx @('pack', '/o', '/nv', '/d', "$at\files", '/p', "$at\program.msix") 'rehearsal: pack a wrong program' 'See xbox/tools/preflight.ps1.'
  Test-Checks 'a wrong program' program $env:VERSION 'the built program'
  Copy-Item "$env:KIT\makepri.exe" "$at\files\Veyrmarch.exe" -Force
  Set-Content "$at\files\Assets\StoreLogo.png" 'not a picture'
  Invoke-Kit makeappx @('pack', '/o', '/nv', '/d', "$at\files", '/p', "$at\picture.msix") 'rehearsal: pack a wrong picture' 'See xbox/tools/preflight.ps1.'
  Test-Checks 'a wrong picture' picture $env:VERSION 'picture in the package: Assets/StoreLogo.png'
  Set-Signature "$at\first.msix" "$at\first.cer" 2
  Set-Trust "$at\first.msix" "$at\first.cer"
  New-Update "$at\first.msix" "$at\second.msix" $up "$at\again"
  Test-Checks 'a re-versioned package' second $up 'nothing wrong'
  Set-Signature "$at\second.msix" "$at\second.cer" 2
  Set-Trust "$at\second.msix" "$at\second.cer"
  if ((Get-Thumbprint "$at\first.cer") -eq (Get-Thumbprint "$at\second.cer")) { Stop-Check 'rehearsal: two certificates' 'one for each package' 'the same twice' 'See Set-Signature in xbox/tools/package.ps1.' }
} finally {
  Remove-Trust "$at\first.cer"
  Remove-Trust "$at\second.cer"
  Remove-Item $at -Recurse -Force
}
"PowerShell $($PSVersionTable.PSVersion): packed, checked, signed, verified, re-versioned and signed again; keys and certificates removed"
