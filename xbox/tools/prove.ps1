# On a Windows build machine: the package installs, starts and opens the game; then an update signed with ANOTHER
# certificate goes over it, keeps the app's files, and starts too. Windows PowerShell 5.1 (Appx does not load in 7).
#   xbox\tools\prove.ps1 -Step start|update
# Run after the workflow's "sign": needs ship\, $env:MSIX and $env:VERSION.
param([Parameter(Mandatory)][ValidateSet('start', 'update')][string]$Step)
$ErrorActionPreference = 'Stop'
$deps = @(Get-ChildItem ship\* -Include *.appx, *.msix | Where-Object Name -NotLike 'Veyrmarch_*' | ForEach-Object FullName)

function Install($path) {
  try { Add-AppxPackage -Path $path -DependencyPath $deps -ForceApplicationShutdown }
  catch { $_ | Out-String; Get-AppxLog -ErrorAction SilentlyContinue | Select-Object -First 20 | Format-List TimeCreated, Message | Out-String; throw 'it did not install' }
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
  if (-not $app -or "$($app.Version)" -ne $version) { throw "installed: '$($app.Version)', wanted $version" }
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
    throw 'it did not stay open'
  }
  if (-not $r) { throw 'no renderer report: the page did not open, or did not answer' }
  $r | ConvertTo-Json -Compress | Out-Host
  if ($r.shell -ne $version -or $r.page -notlike '*platform=xbox*' -or -not $r.verdict -or -not $r.drawn) { throw 'the report is not from this build with the game drawn' }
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
$sdk = Split-Path (Get-ChildItem "${env:ProgramFiles(x86)}\Windows Kits\10\bin\*\x64\signtool.exe" | Sort-Object FullName | Select-Object -Last 1).FullName
& "$sdk\makeappx.exe" unpack /o /p $env:MSIX /d update | Select-Object -Last 3
if ($LASTEXITCODE) { throw 'the package was not unpacked' }
foreach ($made in 'AppxSignature.p7x', 'AppxBlockMap.xml', '[Content_Types].xml', 'AppxMetadata') { Remove-Item -LiteralPath "update\$made" -Recurse -ErrorAction SilentlyContinue }
$at = "$pwd\update\AppxManifest.xml"
$m = New-Object Xml.XmlDocument
$m.PreserveWhitespace = $true
$m.Load($at)
$m.Package.Identity.SetAttribute('Version', $up)
$m.Save($at)
& "$sdk\makeappx.exe" pack /o /d update /p update.msix | Select-Object -Last 3
if ($LASTEXITCODE) { throw 'the update was not packed' }
$cert = New-SelfSignedCertificate -Type Custom -Subject 'CN=Veyrmarch' -KeyUsage DigitalSignature -FriendlyName 'Veyrmarch update test' -KeyExportPolicy NonExportable -CertStoreLocation Cert:\CurrentUser\My -NotAfter (Get-Date).AddDays(2) -TextExtension @('2.5.29.37={text}1.3.6.1.5.5.7.3.3', '2.5.29.19={text}')
try {
  $first = (New-Object Security.Cryptography.X509Certificates.X509Certificate2 (Get-Item ship\*.cer).FullName).Thumbprint
  if ($first -eq $cert.Thumbprint) { throw 'the update needs a certificate of its own' }
  & "$sdk\signtool.exe" sign /fd SHA256 /sha1 $cert.Thumbprint update.msix
  if ($LASTEXITCODE) { throw 'the update was not signed' }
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
if ($after.Count -ne 1 -or $after[0].PackageFamilyName -ne $before.PackageFamilyName) { throw 'the update became a second app' }
if ((Get-Content "$state\keep.txt" -ErrorAction SilentlyContinue) -ne 'kept') { throw "the update lost the app's files" }
Start-Game $up 'screen-update.png' | Out-Null
"$($before.Version) to $up under another certificate: one app, files kept, starts"
