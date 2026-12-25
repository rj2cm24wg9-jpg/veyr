# Before the long build: does this machine do everything that comes after it? Makes nothing that is kept.
#   xbox\tools\preflight.ps1             pack, sign, trust, verify, re-version and sign again, on a package with one text file in it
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

$at = "$pwd\rehearsal"
if (Test-Path $at) { Stop-Check 'room for the rehearsal' 'no folder named rehearsal' 'one is there' 'Look at what it holds and move it away.' }
New-Item -ItemType Directory "$at\files" | Out-Null
try {
  # /nv lets a package without an app through. It has the real one's publisher, which signing compares with the certificate.
  Set-Content "$at\files\logo.png" 'not a picture'
  Set-Content "$at\files\AppxManifest.xml" -Encoding ascii -Value @'
<?xml version="1.0" encoding="utf-8"?>
<Package xmlns="http://schemas.microsoft.com/appx/manifest/foundation/windows10">
  <Identity Name="Veyrmarch.Rehearsal" Publisher="CN=Veyrmarch" Version="1.0.0.0" ProcessorArchitecture="x64" />
  <Properties><DisplayName>Rehearsal</DisplayName><PublisherDisplayName>Veyrmarch</PublisherDisplayName><Logo>logo.png</Logo></Properties>
  <Resources><Resource Language="en-us" /></Resources>
  <Dependencies><TargetDeviceFamily Name="Windows.Universal" MinVersion="10.0.17763.0" MaxVersionTested="10.0.22621.0" /></Dependencies>
</Package>
'@
  Invoke-Kit makeappx @('pack', '/o', '/nv', '/d', "$at\files", '/p', "$at\first.msix") 'rehearsal: pack' 'The rehearsal''s own manifest is in xbox/tools/preflight.ps1.'
  Set-Signature "$at\first.msix" "$at\first.cer" 2
  Set-Trust "$at\first.msix" "$at\first.cer"
  New-Update "$at\first.msix" "$at\second.msix" '1.0.0.1' "$at\again"
  Set-Signature "$at\second.msix" "$at\second.cer" 2
  Set-Trust "$at\second.msix" "$at\second.cer"
  if ((Get-Thumbprint "$at\first.cer") -eq (Get-Thumbprint "$at\second.cer")) { Stop-Check 'rehearsal: two certificates' 'one for each package' 'the same twice' 'See Set-Signature in xbox/tools/package.ps1.' }
} finally {
  Remove-Trust "$at\first.cer"
  Remove-Trust "$at\second.cer"
  Remove-Item $at -Recurse -Force
}
"PowerShell $($PSVersionTable.PSVersion): packed, signed, verified, re-versioned and signed again; keys and certificates removed"
