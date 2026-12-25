# On a Windows build machine: the package installs, starts and opens the game; then an update signed with ANOTHER
# certificate goes over it, keeps the app's files, and starts too. Windows PowerShell 5.1 (Appx does not load in 7).
#   xbox\tools\prove.ps1 -Step start|update|clean
# Run after the workflow's "sign": needs ship\, $env:MSIX, $env:VERSION and $env:KIT (the SDK's tools, set by toolchain.mjs).
param([Parameter(Mandatory)][ValidateSet('start', 'update', 'clean')][string]$Step)
$ErrorActionPreference = 'Stop'
. "$PSScriptRoot\say.ps1"
. "$PSScriptRoot\package.ps1"
$ours = "$pwd\installed-by-test"

# Takes away only what this script put on the machine. The packages and certificates in ship\ stay as they are.
if ($Step -eq 'clean') {
  if (Test-Path $ours) {
    Get-Process Veyrmarch -ErrorAction SilentlyContinue | Stop-Process -Force
    Get-AppxPackage Veyrmarch.Shell | Remove-AppxPackage
  }
  foreach ($cer in @(Get-ChildItem ship\*.cer, making\*.cer, update.cer -ErrorAction SilentlyContinue)) { Remove-Trust $cer.FullName }
  "removed: the app and the trust in this build's certificates"
  return
}
if (-not $env:MSIX -or -not (Test-Path -LiteralPath $env:MSIX)) { Stop-Check 'a signed package to test' 'MSIX, set by the sign step' "'$env:MSIX'" 'Run sign.ps1 first.' }
$deps = @(Get-ChildItem ship\* -Include *.appx, *.msix | Where-Object Name -NotLike 'Veyrmarch_*' | ForEach-Object FullName)

# What is on the machine now: after a refused update this says whether Windows put the old one back.
function Get-State {
  $a = Get-AppxPackage Veyrmarch.Shell
  if (-not $a) { return 'nothing is installed' }
  "installed now: $($a.Version); its test file: $(if (Test-Path "$env:LOCALAPPDATA\Packages\$($a.PackageFamilyName)\LocalState\keep.txt") { 'there' } else { 'not there' })"
}
function Install($path) {
  try { Add-AppxPackage -Path $path -DependencyPath $deps -ForceApplicationShutdown }
  catch {
    $why = "$_"
    Get-AppxLog -ErrorAction SilentlyContinue | Select-Object -First 20 | Format-List TimeCreated, Message | Out-Host
    Stop-Check "install $(Split-Path $path -Leaf)" 'installed' "$why`n$(Get-State)" 'The 0x code is the cause: xbox/RELEASE.md lists the common ones. The deployment log is above.'
  }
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
  if (Get-AppxPackage Veyrmarch.Shell) { Stop-Check 'no Veyrmarch here yet' 'none installed' (Get-State) 'This would test, and then remove, somebody''s own app. Use a clean machine.' }
  Set-Content $ours 'by prove.ps1: -Step clean may remove the app'
  Install $env:MSIX
  $r = Start-Game $env:VERSION 'screen.png'
  $r | ConvertTo-Json | Set-Content proof.json
  return
}

# ---- update: the same contents, one version up, signed by a certificate made for this and thrown away
$v = [version]$env:VERSION
$up = "$($v.Major).$($v.Minor).$($v.Build).$($v.Revision + 1)"
New-Update $env:MSIX "$pwd\update.msix" $up "$pwd\update"
Set-Signature "$pwd\update.msix" "$pwd\update.cer" 2
$first = Get-Thumbprint (Get-Item ship\*.cer).FullName
if ($first -eq (Get-Thumbprint "$pwd\update.cer")) { Stop-Check 'the update test''s certificate' 'another than the package''s' $first 'The test proves nothing with the same one.' }
Set-Trust "$pwd\update.msix" "$pwd\update.cer"

$before = Get-AppxPackage Veyrmarch.Shell
if (-not $before) { Stop-Check 'something to update' $env:VERSION 'nothing is installed' 'Run -Step start first, on the same machine.' }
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
