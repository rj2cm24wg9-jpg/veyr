# Starts the package on a Windows that treats it like a console does. Windows PowerShell 5.1, on a throw-away machine.
#   like_a_console.ps1 -Folder <folder with the msix> -Tools <folder from build.cmd> -Name <picture name> [-Order 'second 30'] [-Listen]
# The package is taken apart and put together again with the stand-in for the console's driver (stand_in.c); nothing else in it changes.
#   -Order    what the stand-in shall do, see there: when it takes the graphics card away, the app must say so and stay open;
#             with 'shader 10' its compiler crashes on every tenth shader, and the game must go on without them.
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
if ($Order -and $Order -notlike 'shader *') { $with.Loss = $true }
if ($Listen) {
  $with.Arguments = "$Arguments --verbose --gpu-validation".Trim()
  $ear = Start-Process "$Tools\listen.exe" -ArgumentList 'Veyrmarch.exe', '120', "$Name-said.txt" -PassThru -NoNewWindow -RedirectStandardOutput "$Name-heard.txt"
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
if ($failed) { throw $failed }
if (-not ($own -match '^A device is made')) { throw 'The app did not use the stand-in.' }
if ($with.Loss -and -not ($own -match '^As ordered')) { throw 'The graphics card was lost, but not by order.' }
if ($Order -like 'shader *') {
  $refused = @(Select-String "proof\$Name-logs\start.log" -Pattern 'The graphics driver refused the shader (\S+)' | ForEach-Object { $_.Matches[0].Groups[1].Value.TrimEnd(',') })
  "---- $($refused.Count) times a shader was refused: $(($refused | Sort-Object -Unique) -join ', ')"
  if (-not $refused) { throw 'No shader was refused.' }
}
if ($Listen) {
  if (-not (Select-String -Path "$Name-said.txt" -Pattern 'whether the debug layer is heard')) { throw 'Nobody heard the debug layer: its silence means nothing.' }
  $errors = Select-String -Path "$Name-heard.txt" -Pattern ' ERROR | CORRUPTION '
  if ($errors) {
    Get-Content "$Name-said.txt" | Where-Object { $_ -match ' ERROR | CORRUPTION ' } | Select-Object -First 6
    throw "Direct3D has $($errors.Count) kinds of errors to tell."
  }
}
