# On a throw-away Windows machine: the package installs and starts, and what it shows is photographed. Windows PowerShell 5.1.
#   prove.ps1 -Folder <folder with the msix> -Name <picture name> [-Seconds 40] [-Engine] [-Arguments '...'] [-Report]
# For tests\like_a_console.ps1: -StandIn <when the graphics card goes away>, and -Loss if the app must then say so and stay open.
# This proves the package and the code in an app container. It says nothing about speed: there is no graphics card here.
param([Parameter(Mandatory)][string]$Folder, [Parameter(Mandatory)][string]$Name, [int]$Seconds = 40, [switch]$Engine, [string]$Arguments, [switch]$Report, [string]$StandIn, [switch]$Loss)
$ErrorActionPreference = 'Stop'
$msix = (Get-ChildItem "$Folder\Veyrmarch_*.msix").FullName
if (-not (Get-AppxPackage Veyrmarch.Game)) {
  $cer = (Get-ChildItem "$Folder\*.cer").FullName
  foreach ($store in 'TrustedPeople', 'Root') { Import-Certificate -FilePath $cer -CertStoreLocation "Cert:\LocalMachine\$store" | Out-Null }
  try { Add-AppxPackage -Path $msix -DependencyPath (Get-ChildItem "$Folder\Microsoft.VCLibs*.appx").FullName }
  catch { Get-AppxLog | Select-Object -First 15 | Format-List Message | Out-Host; throw }
}
$app = Get-AppxPackage Veyrmarch.Game
"installed: $($app.PackageFullName)"
$state = "$env:LOCALAPPDATA\Packages\$($app.PackageFamilyName)\LocalState"
New-Item -ItemType Directory -Force $state | Out-Null
if ($Arguments) { Set-Content "$state\engine-arguments.txt" $Arguments }
if ($Report) { Set-Content "$state\show-report.txt" 'yes' }
if ($StandIn) { Set-Content "$state\stand-in.txt" $StandIn }
Start-Process "shell:AppsFolder\$($app.PackageFamilyName)!App"

Add-Type -AssemblyName System.Windows.Forms, System.Drawing
function Photograph($to) {
  try {
    $b = [Windows.Forms.Screen]::PrimaryScreen.Bounds
    $i = New-Object Drawing.Bitmap $b.Width, $b.Height
    [Drawing.Graphics]::FromImage($i).CopyFromScreen(0, 0, 0, 0, $i.Size)
    $i.Save($to)
  } catch { "no screen to photograph: $_" }
}
New-Item -ItemType Directory -Force proof | Out-Null
$ran = $false
for ($i = 0; $i -lt $Seconds; $i++) {
  Start-Sleep 1
  # What is waited for: the game's first pictures, or after a loss the report screen, which tells the television's size.
  if ($Engine) { $ran = [bool]((Get-Content "$state\logs\start.log" -ErrorAction SilentlyContinue) -match $(if ($Loss) { ', television \d' } else { '  Running\.$' })) }
  if ($ran) { Start-Sleep 12; break }
  if (-not (Get-Process Veyrmarch -ErrorAction SilentlyContinue) -and $i -gt 5) { 'the app closed by itself'; break }
}
Photograph "$pwd\proof\$Name.png"
$alive = [bool](Get-Process Veyrmarch -ErrorAction SilentlyContinue)
$end = Get-Content "$state\last-start.txt" -ErrorAction SilentlyContinue
Get-Process Veyrmarch -ErrorAction SilentlyContinue | Stop-Process -Force
Start-Sleep 1
Copy-Item "$state\logs" "proof\$Name-logs" -Recurse -Force
Copy-Item "$state\last-start.txt" "proof\$Name-last-start.txt" -ErrorAction SilentlyContinue
'---- last-start.txt'; Get-Content "$state\last-start.txt" -ErrorAction SilentlyContinue
'---- start.log'; Get-Content "$state\logs\start.log" -ErrorAction SilentlyContinue | Select-Object -Last 120
if (Test-Path "$state\logs\crash.txt") { '---- crash.txt'; Get-Content "$state\logs\crash.txt" }
Remove-Item "$state\engine-arguments.txt" -ErrorAction SilentlyContinue
if (-not $alive) {
  Get-WinEvent -LogName Application -MaxEvents 10 | Format-List TimeCreated, ProviderName, Message | Out-Host
  throw 'The app did not stay open.'
}
if ($Loss) {
  if (-not $ran) { throw 'The report screen did not come up.' }
  if (-not ($end -match '^why=The system took the graphics card away')) { throw 'The app did not say that the graphics card was taken away.' }
} elseif ($Engine) {
  if (-not $ran) { throw 'The game did not show its first pictures.' }
  if ($end -notcontains 'ok=1') { throw 'The game stopped soon after its first pictures.' }
}
