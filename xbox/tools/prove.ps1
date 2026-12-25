# On a Windows build machine: the package installs, starts and opens the game; then an update signed with ANOTHER
# certificate goes over it, keeps the app's files, and starts too. Windows PowerShell 5.1 (Appx does not load in 7).
#   xbox\tools\prove.ps1 -Step start|update
# Run after the workflow's "sign": needs ship\, $env:MSIX, $env:VERSION and $env:KIT (the SDK's tools, set by toolchain.mjs).
param([Parameter(Mandatory)][ValidateSet('start', 'update')][string]$Step)
$ErrorActionPreference = 'Stop'
. "$PSScriptRoot\say.ps1"
$deps = @(Get-ChildItem ship\* -Include *.appx, *.msix | Where-Object Name -NotLike 'Veyrmarch_*' | ForEach-Object FullName)

function Install($path) {
  try { Add-AppxPackage -Path $path -DependencyPath $deps -ForceApplicationShutdown }
  catch { $why = "$_"; Get-AppxLog -ErrorAction SilentlyContinue | Select-Object -First 20 | Format-List TimeCreated, Message | Out-String; Stop-Check "install $(Split-Path $path -Leaf)" 'installed' $why 'The 0x code is the cause: xbox/RELEASE.md lists the common ones. The deployment log is above.' }
}

function Photograph($to) {
  Add-Type -AssemblyName System.Windows.Forms, System.Drawing
  try {
    $b = [Windows.Forms.Screen]::PrimaryScreen.Bounds
    $i = New-Object Drawing.Bitmap $b.Width, $b.Height
    [Drawing.Graphics]::FromImage($i).CopyFromScreen(0, 0, 0, 0, $i.Size)
    $i.Save("$pwd\$to")
  } catch { "no screen to photograph: $_" }
}

# Starts the app and waits for its own report from this version, with the game's picture in it. No GPU here, so SOFTWARE is right.
function Start-Game($version, $picture) {
  $app = Get-AppxPackage Veyrmarch.Shell
  if (-not $app -or "$($app.Version)" -ne $version) { Stop-Check 'installed version' $version "$($app.Version)" 'Another version is on this machine, or none.' }
  $kept = "$env:LOCALAPPDATA\Packages\$($app.PackageFamilyName)\LocalState\renderer.json"
  Start-Process "shell:AppsFolder\$($app.PackageFamilyName)!App"
  $r = $null
  for ($i = 0; $i -lt 75; $i++) {
    Start-Sleep 2
    # the app may be writing it at this moment: look again
    try { $r = (Get-Content $kept -Raw -ErrorAction Stop | ConvertFrom-Json).report } catch { continue }
    if ($r.shell -eq $version -and $r.drawn) { break }
  }
  Photograph $picture | Out-Host
  if (-not (Get-Process Veyrmarch -ErrorAction SilentlyContinue)) {
    Get-WinEvent -LogName Application -MaxEvents 15 | Format-List TimeCreated, ProviderName, Message | Out-Host
    Stop-Check 'the app stays open' 'running' 'closed by itself' 'The crash is in the event log above. If it names a missing type, see Properties\Default.rd.xml.'
  }
  if (-not $r) { Stop-Check 'the game answers' 'a renderer report' 'none in 150 seconds' 'Look at the screenshot. Is veyrmarch.vercel.app up? Then check Bridge\diag.js and MainPage.xaml.cs.' }
  $r | ConvertTo-Json -Compress | Out-Host
  if ($r.shell -ne $version -or $r.page -notlike '*platform=xbox*' -or -not $r.verdict -or -not $r.drawn) { Stop-Check 'the game is drawn by this version' "shell $version, page ?platform=xbox, a verdict and a drawn size" ($r | ConvertTo-Json -Compress) 'An empty drawn size means the page opened and the game did not start: look at the screenshot.' }
  return $r
}

if ($Step -eq 'start') {
  Install $env:MSIX
  $r = Start-Game $env:VERSION 'screen.png'
  $r | ConvertTo-Json | Set-Content proof.json
  return
}

# ---- update: the same contents, one version up, signed by a certificate made for this and thrown away
$v = [version]$env:VERSION
$up = "$($v.Major).$($v.Minor).$($v.Build).$($v.Revision + 1)"
$sdk = $env:KIT
& "$sdk\makeappx.exe" unpack /o /p $env:MSIX /d update | Select-Object -Last 3
if ($LASTEXITCODE) { Stop-Check 'unpack for the update test' 'makeappx to end with 0' "$LASTEXITCODE" 'Read makeappx''s lines above.' }
foreach ($made in 'AppxSignature.p7x', 'AppxBlockMap.xml', '[Content_Types].xml', 'AppxMetadata') { Remove-Item -LiteralPath "update\$made" -Recurse -ErrorAction SilentlyContinue }
$at = "$pwd\update\AppxManifest.xml"
$m = New-Object Xml.XmlDocument
$m.PreserveWhitespace = $true
$m.Load($at)
$m.Package.Identity.SetAttribute('Version', $up)
$m.Save($at)
& "$sdk\makeappx.exe" pack /o /d update /p update.msix | Select-Object -Last 3
if ($LASTEXITCODE) { Stop-Check 'pack the update' 'makeappx to end with 0' "$LASTEXITCODE" 'Read makeappx''s lines above.' }
$cert = New-SelfSignedCertificate -Type Custom -Subject 'CN=Veyrmarch' -KeyUsage DigitalSignature -FriendlyName 'Veyrmarch update test' -KeyExportPolicy NonExportable -CertStoreLocation Cert:\CurrentUser\My -NotAfter (Get-Date).AddDays(2) -TextExtension @('2.5.29.37={text}1.3.6.1.5.5.7.3.3', '2.5.29.19={text}')
try {
  $first = (New-Object Security.Cryptography.X509Certificates.X509Certificate2 (Get-Item ship\*.cer).FullName).Thumbprint
  if ($first -eq $cert.Thumbprint) { Stop-Check 'the update test''s certificate' 'another than the package''s' $first 'The test proves nothing with the same one.' }
  & "$sdk\signtool.exe" sign /fd SHA256 /sha1 $cert.Thumbprint update.msix
  if ($LASTEXITCODE) { Stop-Check 'sign the update' 'signtool to end with 0' "$LASTEXITCODE" 'Read signtool''s lines above.' }
  Export-Certificate -Cert $cert -FilePath update.cer | Out-Null
  Import-Certificate -FilePath update.cer -CertStoreLocation Cert:\LocalMachine\TrustedPeople | Out-Null
  Import-Certificate -FilePath update.cer -CertStoreLocation Cert:\LocalMachine\Root | Out-Null
} finally { Remove-Item "Cert:\CurrentUser\My\$($cert.Thumbprint)" -DeleteKey }

$before = Get-AppxPackage Veyrmarch.Shell
$state = "$env:LOCALAPPDATA\Packages\$($before.PackageFamilyName)\LocalState"
Set-Content "$state\keep.txt" 'kept'
Get-Process Veyrmarch -ErrorAction SilentlyContinue | Stop-Process -Force
Start-Sleep 5
Install "$pwd\update.msix"
$after = @(Get-AppxPackage Veyrmarch.Shell)
if ($after.Count -ne 1 -or $after[0].PackageFamilyName -ne $before.PackageFamilyName) { Stop-Check 'one app after the update' $before.PackageFamilyName (($after | ForEach-Object PackageFamilyName) -join ', ') 'The name or publisher changed. Put them back: a console would keep the old app and its saves apart.' }
if ((Get-Content "$state\keep.txt" -ErrorAction SilentlyContinue) -ne 'kept') { Stop-Check 'files kept by the update' 'LocalState\keep.txt' 'gone' 'Do not hand this out: saves are kept beside that file.' }
Start-Game $up 'screen-update.png' | Out-Null
"$($before.Version) to $up under another certificate: one app, files kept, starts"
