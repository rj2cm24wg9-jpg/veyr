# The finished package is started again and again, and every crash is counted. PowerShell 5.1, on a throw-away machine.
#   two_consoles_starts.ps1 -Folder <folder with the msix> [-Graphics '--rendering-method gl_compatibility'] [-Minutes 12]
# Program, engine and game files are the package's, to the byte. Each start opens the game and all its pages, then closes it.
param([Parameter(Mandatory)][string]$Folder, [string]$Graphics, [double]$Minutes = 12)
$ErrorActionPreference = 'Stop'
. "$PSScriptRoot\two_consoles_system.ps1"
$msix = Get-ChildItem "$Folder\Veyrmarch_*.msix"
"package: $($msix.Name), SHA-256 $((Get-FileHash $msix.FullName).Hash.ToLower())"
$kit = (Get-ChildItem "${env:ProgramFiles(x86)}\Windows Kits\10\bin\10.*\x64\makeappx.exe" | Sort-Object { [version]$_.Directory.Parent.Name } | Select-Object -Last 1).FullName
$yard = 'C:\starts'
New-Item -ItemType Directory -Force proof, $yard | Out-Null
& $kit unpack /o /p $msix.FullName /d "$yard\app" | Select-Object -Last 1
if ($LASTEXITCODE) { throw 'makeappx could not take the package apart' }
foreach ($f in 'AppxSignature.p7x', 'AppxBlockMap.xml', '[Content_Types].xml', 'AppxMetadata') { Remove-Item -LiteralPath "$yard\app\$f" -Recurse -ErrorAction SilentlyContinue }
Copy-Item "$PSScriptRoot\two_consoles_starts.gd", "$PSScriptRoot\two_consoles_starts.tscn" "$yard\app"
[IO.File]::WriteAllText("$yard\app\override.cfg", "config_version=5`n`n[application]`n`nrun/main_scene=`"C:/starts/app/two_consoles_starts.tscn`"`n")
$mode = 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\AppModelUnlock'
if (-not (Test-Path $mode)) { New-Item $mode | Out-Null }
Set-ItemProperty $mode AllowDevelopmentWithoutDevLicense 1 -Type DWord
try { Add-AppxPackage -Path (Get-ChildItem "$Folder\Microsoft.VCLibs*.appx").FullName } catch { "Microsoft.VCLibs is here already: $($_.Exception.Message.Split("`n")[0])" }
Add-AppxPackage -Register "$yard\app\AppxManifest.xml"
$app = Get-AppxPackage Veyrmarch.Game
$state = "$env:LOCALAPPDATA\Packages\$($app.PackageFamilyName)\LocalState"

$starts = 0; $crashes = 0; $stuck = 0; $odd = 0
$clock = [Diagnostics.Stopwatch]::StartNew()
while ($clock.Elapsed.TotalMinutes -lt $Minutes) {
  # Every start is the first one: after a crash the app would open with its report.
  Get-ChildItem $state -ErrorAction SilentlyContinue | Remove-Item -Recurse -Force
  New-Item -ItemType Directory -Force $state | Out-Null
  if ($Graphics) { Set-Content "$state\engine-arguments.txt" $Graphics }
  Start-Process "shell:AppsFolder\$($app.PackageFamilyName)!App"
  $found = @{}
  Wait-For { $found.It = Get-Process Veyrmarch -ErrorAction SilentlyContinue | Select-Object -First 1; $found.It } 'Windows did not start it' 30 | Out-Null
  $found.It.Handle | Out-Null
  $starts++
  try { Wait-For { $found.It.HasExited } 'stuck' 120 | Out-Null } catch { $stuck++; $found.It.Kill(); $found.It.WaitForExit(); "start ${starts}: not over after two minutes"; Copy-Item "$state\logs\start.log" "proof\stuck-$starts.log" -ErrorAction SilentlyContinue }
  $log = @(Get-Content "$state\logs\start.log" -ErrorAction SilentlyContinue)
  if (Test-Path "$state\logs\crash*.txt") {
    $crashes++
    "start ${starts}: CRASHED"; Get-Content "$state\logs\crash*.txt" | Select-Object -First 14
    Copy-Item "$state\logs\crash.txt" "proof\start-$starts-crash.txt" -ErrorAction SilentlyContinue; Copy-Item "$state\logs\start.log" "proof\start-$starts.log"
  } elseif (-not ($log -match 'Starts: every page was open') -or @($log | Where-Object { $_ -match '! .*ERROR' -and $_ -notmatch 'XAudio2' })) {
    $odd++; "start ${starts}: did not go as it should"; $log | Select-Object -Last 12; Copy-Item "$state\logs\start.log" "proof\start-$starts.log" -ErrorAction SilentlyContinue
  }
  if ($starts -eq 1) { $log | Where-Object { $_ -notmatch 'BPTC|_get_gl_image|not in the game yet' }; Copy-Item "$state\logs\start.log" proof\first.log -ErrorAction SilentlyContinue }
  if ($starts -eq 3 -and $odd -eq 3) { throw 'None of the first three went as it should: this test is at fault, or the package does not start at all.' }
}
$line = "$starts starts, $crashes crashed, $stuck stuck, $odd otherwise wrong; $(if ($Graphics) { $Graphics } else { 'as it chooses by itself' })"
Set-Content proof\count.txt $line
if ($crashes + $stuck + $odd) { throw "RESULT FAIL: $line" }
"RESULT PASS: $line"
