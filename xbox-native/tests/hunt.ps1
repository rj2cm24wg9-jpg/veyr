# Starts the package again and again and counts how often it crashes. Windows PowerShell 5.1, on a throw-away machine.
#   -Strict  every piece of memory gets a page of its own, so the first step beside it is a crash in the very function that takes it
#   -Fresh   every start is the first one: no shaders and no journey kept
#   -Pause   seconds after which the game is left while it loads, as with the Xbox button, and opened again 10 s after Windows put it
#            aside; one number for each start, from the front again after the last
#   -Busy    other work on all processors, for another order of the threads
param([Parameter(Mandatory)][string]$Folder, [int]$Minutes = 18, [string]$Arguments, [switch]$Strict, [switch]$Fresh, [switch]$Busy, [int[]]$Pause)
$ErrorActionPreference = 'Stop'
foreach ($store in 'TrustedPeople', 'Root') { Import-Certificate -FilePath (Get-ChildItem "$Folder\*.cer").FullName -CertStoreLocation "Cert:\LocalMachine\$store" | Out-Null }
Add-AppxPackage -Path (Get-ChildItem "$Folder\Veyrmarch_*.msix").FullName -DependencyPath (Get-ChildItem "$Folder\Microsoft.VCLibs*.appx").FullName
$family = (Get-AppxPackage Veyrmarch.Game).PackageFamilyName
$home_ = "$env:LOCALAPPDATA\Packages\$family"
$state = "$home_\LocalState"
if ($Strict) {
  $key = 'HKLM:\SOFTWARE\Microsoft\Windows NT\CurrentVersion\Image File Execution Options\Veyrmarch.exe'
  New-Item $key -Force | Out-Null
  Set-ItemProperty $key GlobalFlag 0x02000000 -Type DWord
  Set-ItemProperty $key PageHeapFlags 3 -Type DWord
}
if ($Busy) { 1..[Environment]::ProcessorCount | ForEach-Object { Start-Process powershell -ArgumentList '-Command', 'while (1) {}' -WindowStyle Hidden } }
Add-Type -AssemblyName System.Windows.Forms, System.Drawing
function Photograph($to) {
  try {
    $b = [Windows.Forms.Screen]::PrimaryScreen.Bounds
    $p = New-Object Drawing.Bitmap $b.Width, $b.Height
    [Drawing.Graphics]::FromImage($p).CopyFromScreen(0, 0, 0, 0, $p.Size)
    $p.Save($to)
  } catch { "no screen to photograph: $_" }
}
New-Item -ItemType Directory -Force proof, $state | Out-Null
(New-Object -ComObject Shell.Application).MinimizeAll() # Windows puts an app aside that lies behind another window
Start-Sleep 2
$until = (Get-Date).AddMinutes($Minutes)
$starts = 0; $crashes = 0; $never = 0
while ((Get-Date) -lt $until) {
  $starts++
  if ($Fresh) { foreach ($part in 'LocalState', 'LocalCache', 'TempState', 'AC') { Get-ChildItem "$home_\$part" -ErrorAction SilentlyContinue | Remove-Item -Recurse -Force -ErrorAction SilentlyContinue } }
  Remove-Item "$state\last-start.txt", "$state\logs\*" -Force -ErrorAction SilentlyContinue
  if ($Arguments) { Set-Content "$state\engine-arguments.txt" $Arguments }
  $from = Get-Date
  Start-Process "shell:AppsFolder\$family!App"
  $ran = $false
  $leave = if ($Pause) { $Pause[($starts - 1) % $Pause.Count] } else { -1 }
  for ($i = 0; $i -lt 400; $i++) {
    Start-Sleep 1
    $ran = [bool]((Get-Content "$state\logs\start.log" -ErrorAction SilentlyContinue) -match '  Running\.$')
    if ($ran) { Start-Sleep 4; break }
    if ($i -eq $leave) {
      (New-Object -ComObject Shell.Application).MinimizeAll()
      for ($w = 0; $w -lt 30 -and -not (Select-String -Quiet 'Put aside\.$' "$state\logs\start.log"); $w++) { Start-Sleep 1 }
      $aside = [bool](Select-String -Quiet 'Put aside\.$' "$state\logs\start.log")
      Start-Sleep 10
      "     left after $i s, put aside: $aside, opened again"
      Start-Process "shell:AppsFolder\$family!App"
      continue
    }
    # Windows puts an app aside that is not seen. A player would open it again, and it must then go on from there.
    $last = @(Get-Content "$state\logs\start.log" -ErrorAction SilentlyContinue | Select-String 'Put aside\.$|In use again\.$')[-1]
    if ($last -match 'Put aside' -and $i % 10 -eq 9) {
      "     put aside after $i s, opened again"
      Photograph "$pwd\proof\aside-$starts-$i.png"
      Start-Process "shell:AppsFolder\$family!App"
    }
    if ((Test-Path "$state\logs\crash.txt") -or (-not (Get-Process Veyrmarch -ErrorAction SilentlyContinue) -and $i -gt 5)) { Start-Sleep 2; break }
  }
  $crashed = Test-Path "$state\logs\crash.txt"
  '{0,3}  {1,4:n0} s  {2}' -f $starts, ((Get-Date) - $from).TotalSeconds, $(if ($crashed) { 'CRASH' } elseif ($ran) { 'ran' } else { 'neither' })
  Get-Process Veyrmarch -ErrorAction SilentlyContinue | Stop-Process -Force
  Start-Sleep 1
  if ($crashed) { $crashes++; Copy-Item "$state\logs\crash.txt" "proof\crash-$starts.txt"; Get-Content "$state\logs\crash.txt" | Select-Object -First 14 }
  elseif (-not $ran) { $never++ }
  if (-not $ran -or $crashed -or $starts -le [Math]::Max(1, $Pause.Count)) { Copy-Item "$state\logs\start.log" "proof\start-$starts.txt" -ErrorAction SilentlyContinue }
}
"---- $starts starts, $crashes crashes, $never neither ran nor crashed"
if ($crashes -or $never) { exit 1 }
