# The game's own two-console tests, played by copies of the finished package on one Windows. PowerShell 5.1, on a throw-away machine.
#   two_consoles.ps1 -Folder <folder with the msix> -Tests <native-godot\tests\net of the package's commit> -Godot <..._console.exe>
# Every copy is an app of its own, in an app container of its own, with the package's capabilities. Program, engine and game
# files are the package's, to the byte; beside them lies override.cfg, which names two_consoles.tscn as the first scene.
# The copies are put aside, taken up again and quit by the system, as from an Xbox's home screen.
# What it cannot show: a console, its graphics, a router. Two apps on one machine may only meet with a loopback exemption.
param([Parameter(Mandatory)][string]$Folder, [Parameter(Mandatory)][string]$Tests, [Parameter(Mandatory)][string]$Godot, [string]$Yard = 'C:\two', [int]$Minutes = 25)
$ErrorActionPreference = 'Stop'
$names = 'Ash', 'Bea', 'Cole', 'Dun', 'Eve'
$Godot = (Resolve-Path $Godot).Path

Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
public static class Plm {
  [ComImport, Guid("F27C3930-8029-4AD1-94E3-3DBA417810C1"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  interface ISettings {
    void EnableDebugging([MarshalAs(UnmanagedType.LPWStr)] string package, [MarshalAs(UnmanagedType.LPWStr)] string debugger, IntPtr environment);
    void DisableDebugging([MarshalAs(UnmanagedType.LPWStr)] string package);
    void Suspend([MarshalAs(UnmanagedType.LPWStr)] string package);
    void Resume([MarshalAs(UnmanagedType.LPWStr)] string package);
    void TerminateAllProcesses([MarshalAs(UnmanagedType.LPWStr)] string package);
  }
  static ISettings Settings() { return (ISettings)Activator.CreateInstance(Type.GetTypeFromCLSID(new Guid("B1AEC16F-2383-4852-B0E9-8F0B1DC66B4D"))); }
  public static void Suspend(string package) { Settings().Suspend(package); }
  public static void Resume(string package) { Settings().Resume(package); }
  public static void End(string package) { Settings().TerminateAllProcesses(package); }
}
'@

# ---------------------------------------------------------------- the copies
$msix = Get-ChildItem "$Folder\Veyrmarch_*.msix"
"package: $($msix.Name), $($msix.Length) bytes, SHA-256 $((Get-FileHash $msix.FullName).Hash.ToLower())"
$kit = (Get-ChildItem "${env:ProgramFiles(x86)}\Windows Kits\10\bin\10.*\x64\makeappx.exe" | Sort-Object { [version]$_.Directory.Parent.Name } | Select-Object -Last 1).FullName
New-Item -ItemType Directory -Force $Yard, "$Yard\orders", "$Yard\driver" | Out-Null
& $kit unpack /o /p $msix.FullName /d "$Yard\parts" | Select-Object -Last 1
if ($LASTEXITCODE) { throw 'makeappx could not take the package apart' }
foreach ($f in 'AppxSignature.p7x', 'AppxBlockMap.xml', '[Content_Types].xml', 'AppxMetadata') { Remove-Item -LiteralPath "$Yard\parts\$f" -Recurse -ErrorAction SilentlyContinue }

# The tests know their consoles as a class of the project. A package leaves the tests out, so here the class is a file beside them.
$lines = [IO.File]::ReadAllText((Resolve-Path (Join-Path $Tests 'net_tests.gd'))).Replace("`r`n", "`n") # git on Windows ends lines its own way
if (-not $lines.StartsWith("extends Node`n")) { throw 'net_tests.gd does not begin as it did: look at the line that is put into it here.' }
[IO.File]::WriteAllText("$Yard\driver\net_tests.gd", $lines.Replace("extends Node`n##", "extends Node`nconst TestConsole = preload(`"console.gd`")`n##"))
Copy-Item (Join-Path $Tests 'console.gd'), "$PSScriptRoot\two_consoles.gd", "$PSScriptRoot\two_consoles.tscn" "$Yard\driver"

$mode = 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\AppModelUnlock'
if (-not (Test-Path $mode)) { New-Item $mode | Out-Null }
Set-ItemProperty $mode AllowDevelopmentWithoutDevLicense 1 -Type DWord
try { Add-AppxPackage -Path (Get-ChildItem "$Folder\Microsoft.VCLibs*.appx").FullName } catch { "Microsoft.VCLibs is here already: $($_.Exception.Message.Split("`n")[0])" }
$apps = @{}
foreach ($n in $names) {
  $home_ = "$Yard\$n"
  Copy-Item "$Yard\parts" $home_ -Recurse
  Copy-Item "$Yard\driver\*" $home_
  $scene = "$home_\two_consoles.tscn".Replace('\', '/')
  [IO.File]::WriteAllText("$home_\override.cfg", "config_version=5`n`n[application]`n`nrun/main_scene=`"$scene`"`n")
  $manifest = [xml](Get-Content "$home_\AppxManifest.xml" -Raw)
  $manifest.Package.Identity.Name = "Veyrmarch.Game.$n"
  $manifest.Save("$home_\AppxManifest.xml")
  try { Add-AppxPackage -Register "$home_\AppxManifest.xml" }
  catch { Get-AppxLog | Select-Object -First 15 | Format-List Message | Out-Host; throw }
  $app = Get-AppxPackage "Veyrmarch.Game.$n"
  & CheckNetIsolation.exe LoopbackExempt -a "-n=$($app.PackageFamilyName)" | Out-Null
  if ($LASTEXITCODE) { throw "no loopback exemption for $n" }
  $apps[$n] = @{ Full = $app.PackageFullName; Family = $app.PackageFamilyName; Folder = $home_; State = "$env:LOCALAPPDATA\Packages\$($app.PackageFamilyName)\LocalState"; Process = $null; Starts = 0; Up = $true }
  # The exemption lets an app reach others on this machine. That others reach it needs this one, for as long as it runs.
  $apps[$n].Ear = Start-Process CheckNetIsolation.exe -ArgumentList 'LoopbackExempt', '-is', "-n=$($app.PackageFamilyName)" -PassThru -WindowStyle Hidden
}
"copies: $(($names | ForEach-Object { $apps[$_].Full }) -join ', ')"

# ---------------------------------------------------------------- what the system does to an app
function Frozen($a) {
  $a.Process.Refresh()
  -not ($a.Process.Threads | Where-Object { $_.ThreadState -ne 'Wait' -or $_.WaitReason -ne 'Suspended' })
}
function Wait-For([scriptblock]$What, [string]$Else, [int]$Seconds = 15) {
  $t = [Diagnostics.Stopwatch]::StartNew()
  while (-not (& $What)) { if ($t.Elapsed.TotalSeconds -gt $Seconds) { throw $Else }; Start-Sleep -Milliseconds 30 }
  '{0:0.0} s' -f $t.Elapsed.TotalSeconds
}
function Keep-Logs($n) {
  $a = $apps[$n]
  if ($a.Starts) { Copy-Item "$($a.State)\logs\start.log" "proof\$n-$($a.Starts).log" -ErrorAction SilentlyContinue }
}
function Carry-Out([string]$Order) {
  $verb, $n, $rest = $Order -split ' ', 3
  $a = $apps[$n]
  switch ($verb) {
    'start' {
      Keep-Logs $n
      New-Item -ItemType Directory -Force $a.State | Out-Null
      Remove-Item "$($a.State)\logs\start.log" -ErrorAction SilentlyContinue
      Set-Content "$($a.State)\engine-arguments.txt" "-- $rest"
      Start-Process "shell:AppsFolder\$($a.Family)!App"
      $find = { $a.Process = Get-Process Veyrmarch -ErrorAction SilentlyContinue | Where-Object { $_.Path -like "$($a.Folder)\*" } | Select-Object -First 1; $a.Process }
      Wait-For $find "$n was not started by Windows" 30 | Out-Null
      $a.Process.Handle | Out-Null
      $a.Starts++; $a.Up = $false
      return $a.Process.Id
    }
    'aside' { [Plm]::Suspend($a.Full); return "frozen after $(Wait-For { Frozen $a } "$n was put aside, but not frozen")" }
    'back' { [Plm]::Resume($a.Full); return "awake after $(Wait-For { -not (Frozen $a) } "$n was not woken")" }
    'quit' {
      [Plm]::Suspend($a.Full)
      $took = Wait-For { Frozen $a } "$n was put aside, but not frozen"
      [Plm]::End($a.Full)
      return "frozen after $took, ended after $(Wait-For { $a.Process.HasExited } "$n was quit, but did not end")"
    }
    default { throw "What is '$Order'?" }
  }
}

# ---------------------------------------------------------------- the tests
New-Item -ItemType Directory -Force proof | Out-Null
$say = "$Yard\driver.txt"
$driver = Start-Process $Godot -ArgumentList '--headless', '--main-pack', "$Yard\parts\Veyrmarch.pck", "$Yard\driver\two_consoles.tscn", '--', "orders=$("$Yard\orders".Replace('\', '/'))" -PassThru -NoNewWindow -RedirectStandardOutput $say -RedirectStandardError "$Yard\driver-errors.txt"
$driver.Handle | Out-Null
$clock = [Diagnostics.Stopwatch]::StartNew()
$told = 0
$failed = ''
try {
  while ($true) {
    $over = $driver.HasExited
    $now = @(Get-Content $say -ErrorAction SilentlyContinue)
    if ($now.Count -gt $told) { $now[$told..($now.Count - 1)]; $told = $now.Count }
    if ($over) { break }
    if ($clock.Elapsed.TotalMinutes -gt $Minutes) { throw "Not over after $Minutes minutes." }
    foreach ($f in Get-ChildItem "$Yard\orders\*.order" | Sort-Object Name) {
      $order = (Get-Content $f.FullName -Raw).Trim()
      $answer = Carry-Out $order
      '{0,7:0.0}  {1}: {2}' -f $clock.Elapsed.TotalSeconds, ($order -split ' console ')[0], $answer
      Remove-Item $f.FullName
      $done = $f.FullName -replace '[.]order$', '.done'
      Set-Content "$done.new" $answer
      Rename-Item "$done.new" $done
    }
    foreach ($n in $names) {
      $a = $apps[$n]
      if ($a.Up) { continue }
      if ((Get-Content "$($a.State)\logs\start.log" -ErrorAction SilentlyContinue) -match '  Running[.]$') { $a.Up = $true }
      elseif ($a.Process.HasExited) { throw "$n closed while it started." }
    }
    Start-Sleep -Milliseconds 20
  }
} catch { $failed = "$_" }
if (-not $driver.HasExited) { $driver.Kill() }

# ---------------------------------------------------------------- what there is to show
foreach ($n in $names) {
  Keep-Logs $n
  if ($apps[$n].Ear -and -not $apps[$n].Ear.HasExited) { $apps[$n].Ear.Kill() }
  if ($apps[$n].Process -and -not $apps[$n].Process.HasExited) { $apps[$n].Process.Kill() }
  Copy-Item "$($apps[$n].State)\logs\crash*.txt" "proof\$n-crash.txt" -ErrorAction SilentlyContinue
}
Copy-Item $say proof\driver.txt -ErrorAction SilentlyContinue
Get-Content "$Yard\driver-errors.txt" -ErrorAction SilentlyContinue | Select-Object -First 40
$logs = Get-ChildItem proof\*-*.log
''
foreach ($l in $logs) {
  $t = Get-Content $l.FullName
  '{0}: put aside {1} times, taken up again {2} times, not ready in time {3} times' -f $l.BaseName, @($t -match '  Put aside[.]$').Count, @($t -match '  In use again[.]$').Count, @($t -match 'was not ready in time').Count
}
# This machine has no sound card. Anything else that went wrong inside a copy counts, as it does in the game's own tests.
$errors = @($logs | ForEach-Object { $l = $_; Get-Content $l.FullName | Where-Object { $_ -match '! .*ERROR' -and $_ -notmatch 'XAudio2' } | ForEach-Object { "$($l.BaseName) $_" } })
if ($errors) { "---- errors in the copies: $($errors.Count)"; $errors | Select-Object -First 40 }
if ($failed) { $logs | ForEach-Object { "---- $($_.BaseName)"; Get-Content $_.FullName | Select-Object -Last 30 }; throw $failed }
$result = Select-String -Path $say -Pattern '^RESULT (PASS|FAIL): ([0-9]+) checks' | Select-Object -Last 1
if (-not $result) { throw 'The tests ended without a result.' }
if ($result.Matches[0].Groups[1].Value -ne 'PASS') { throw $result.Line }
if (Get-ChildItem proof\*-crash.txt) { throw 'A copy crashed.' }
if (@($logs | Select-String -Pattern 'was not ready in time')) { throw 'A copy was not ready in time to be put aside: a console would have cut it off.' }
if ($errors) { throw "$($errors.Count) errors were printed in the copies." }
$result.Line
