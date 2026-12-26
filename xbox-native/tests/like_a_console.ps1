# Starts the package on a Windows that treats it like a console does. Windows PowerShell 5.1, on a throw-away machine.
#   like_a_console.ps1 -Folder <folder with the msix> -Tools <folder from build.cmd> -Name <picture name> [-Order 'second 30'] [-Listen]
# The package is taken apart and put together again with the stand-in for the console's driver (stand_in.c); nothing else in it changes.
#   -Order    what the stand-in shall do, see there: when it takes the graphics card away, the app must say so and stay open;
#             with 'shader 10' its compiler crashes on every tenth shader, and the game must go on without them;
#             with 'compute' on all that are not for drawing, and the land must still be there and be lit;
#             with 'memory 64' there is no memory for large uploads for a second, and the game must lose no more than those;
#             with 'model 5.1' it is an Xbox One, and the game must run with the Compatibility renderer, also from the report;
#             with 'crash playing' the driver crashes in play: the next start must say so by itself, and the player must get from there into the game.
#   -Listen   Direct3D's debug layer is on, and must have no error to tell.
param([Parameter(Mandatory)][string]$Folder, [Parameter(Mandatory)][string]$Tools, [Parameter(Mandatory)][string]$Name, [string]$Order, [string]$Arguments, [switch]$Listen, [int]$Seconds = 240)
$ErrorActionPreference = 'Stop'
$package = "$PSScriptRoot\..\package"
$kit = (Get-ChildItem "${env:ProgramFiles(x86)}\Windows Kits\10\bin\10.*\x64\makeappx.exe" | Sort-Object { [version]$_.Directory.Parent.Name } | Select-Object -Last 1).FullName
$msix = Get-ChildItem "$Folder\Veyrmarch_*.msix"
$version = $msix.Name.Split('_')[1]
& $kit unpack /o /p $msix.FullName /d parts | Select-Object -Last 1
if ($LASTEXITCODE) { throw 'makeappx could not take the package apart' }
& "$package\make.ps1" -Version $version -Exe parts -Engine parts\veyrmarch_engine.dll -Pck parts\Veyrmarch.pck -Add "$Tools\d3d12.dll" -Out again

$with = @{ Folder = 'again'; Name = $Name; Seconds = $Seconds; Arguments = $Arguments; StandIn = $Order; Engine = $true }
if ($Order -like 'stage *' -or $Order -like 'second *') { $with.Loss = $true }
if ($Listen) {
  $with.Arguments = "$Arguments --verbose --gpu-validation".Trim()
  $ear = Start-Process "$Tools\listen.exe" -ArgumentList 'Veyrmarch.exe', '120', "$Name-said.txt" -PassThru -NoNewWindow -RedirectStandardOutput "$Name-heard.txt"
}
function Start-FromReport($As) { # Once more, with the report before the game. Enter is its A.
  $state = "$env:LOCALAPPDATA\Packages\$((Get-AppxPackage Veyrmarch.Game).PackageFamilyName)\LocalState"
  $finger = Start-Job -ArgumentList "$state\logs\start.log" {
    param($log)
    Add-Type -AssemblyName System.Windows.Forms
    foreach ($second in 1..60) {
      Start-Sleep 1
      $said = Get-Content $log -ErrorAction SilentlyContinue
      if ($said -match 'loading the game engine') { break }
      if ((Get-Process Veyrmarch -ErrorAction SilentlyContinue) -and $said -match ', television \d') { [Windows.Forms.SendKeys]::SendWait('{ENTER}') }
    }
  }
  try { & "$package\prove.ps1" -Folder again -Name $As -Seconds $Seconds -Engine -Report } finally { Remove-Job $finger -Force }
}
$failed = ''
try { & "$package\prove.ps1" @with } catch { $failed = "$_" }
$own = Get-Content "proof\$Name-logs\stand-in.log" -ErrorAction SilentlyContinue
'---- the stand-in'; $own | Select-Object -First 40
if ($Listen) {
  $ear.WaitForExit(20000) | Out-Null
  '---- Direct3D'; Get-Content "$Name-heard.txt"
  Copy-Item "$Name-heard.txt", "$Name-said.txt" proof -ErrorAction SilentlyContinue
}
if ($Order -like 'crash *') {
  if (-not (Test-Path "proof\$Name-logs\crash.txt")) { throw "There was no crash, or it left no report. $failed" }
  $failed = ''
}
if ($failed) { throw $failed }
if (-not ($own -match '^A device is made')) { throw 'The app did not use the stand-in.' }
if ($with.Loss -and -not ($own -match '^As ordered')) { throw 'The graphics card was lost, but not by order.' }
if ($Order -like 'shader *' -or $Order -eq 'compute') {
  $refused = @(Select-String "proof\$Name-logs\start.log" -Pattern 'The graphics driver refused the shader (\S+)' | ForEach-Object { $_.Matches[0].Groups[1].Value.TrimEnd(',') })
  "---- $($refused.Count) times a shader was refused: $(($refused | Sort-Object -Unique) -join ', ')"
  if (-not $refused) { throw 'No shader was refused.' }
}
if ($Order -like 'model *') {
  $log = Get-Content "proof\$Name-logs\start.log"
  if (-not ($log -match 'Renderer: Compatibility, Direct3D 12 has shader model 5\.1')) { throw 'The engine did not choose the renderer for older consoles.' }
  if (-not ($log -match 'OpenGL API OpenGL ES 3\.0.*Compatibility.*Direct3D11.*vs_4_1')) { throw 'That renderer does not run on Direct3D 11 at feature level 10.1.' }
  $wrong = @($log -match 'SHADER ERROR|CompileShader|linking failed|GL ERROR|glCheckFramebufferStatus|Framebuffer')
  $wrong | Select-Object -First 20
  if ($wrong) { throw "$($wrong.Count) lines of the log are about shaders or pictures that could not be made." }
}
if ($Order -eq 'compute' -or $Order -like 'model *') {
  # A part of the photo with only land in it. On all these machines the window comes up at the same place.
  $photo = New-Object Drawing.Bitmap "$pwd\proof\$Name.png"
  $points = foreach ($x in 100..800) { if ($x % 10 -eq 0) { foreach ($y in 25..55) { $c = $photo.GetPixel($x, 10 * $y); [Math]::Max($c.R, [Math]::Max($c.G, $c.B)) } } }
  $photo.Dispose()
  $black = @($points | Where-Object { $_ -lt 16 }).Count / $points.Count
  '---- the land: {0:p0} of it black, brightness {1:n0} of 255' -f $black, ($points | Measure-Object -Average).Average
  if ($black -gt 0.5) { throw 'The land is black.' }
}
if ($Order -like 'crash *') {
  $state = "$env:LOCALAPPDATA\Packages\$((Get-AppxPackage Veyrmarch.Game).PackageFamilyName)\LocalState"
  Remove-Item "$state\stand-in.txt"
  & "$package\prove.ps1" -Folder again -Name "$Name-next-start" -Seconds 20
  $log = Get-Content "proof\$Name-next-start-logs\start.log"
  if (-not ($log -match 'The report: Veyrmarch closed while you played')) { throw 'The next start does not say by itself that the game closed.' }
  if (-not (Test-Path "proof\$Name-next-start-logs\crash-1.txt")) { throw 'The crash report was not kept.' }
  Start-FromReport "$Name-played-on"
}
if ($Order -like 'model *') { Start-FromReport "$Name-from-the-report" }
if ($Order -like 'memory *') {
  # The engine says a lost upload in two lines: no memory, and nothing to write to. The second one alone: it did not even ask, and never will.
  $log = "proof\$Name-logs\start.log"
  $refused = @(Select-String $log -Pattern "Can't create buffer of size: \d+" | ForEach-Object LineNumber)
  if (-not $refused) { throw 'No memory was refused.' }
  $later = @(Select-String $log -Pattern 'Parameter "(data|write)_ptr" is null' | Where-Object LineNumber -gt $refused[-1])
  "---- $($refused.Count) times no memory, $($later.Count) lost uploads from the last time on"
  if ($later.Count -gt 1) { throw 'The engine goes on losing uploads when there is memory again.' }
}
if ($Listen) {
  if (-not (Select-String -Path "$Name-said.txt" -Pattern 'whether the debug layer is heard')) { throw 'Nobody heard the debug layer: its silence means nothing.' }
  $errors = Select-String -Path "$Name-heard.txt" -Pattern ' ERROR | CORRUPTION '
  if ($errors) {
    Get-Content "$Name-said.txt" | Where-Object { $_ -match ' ERROR | CORRUPTION ' } | Select-Object -First 6
    throw "Direct3D has $($errors.Count) kinds of errors to tell."
  }
}
