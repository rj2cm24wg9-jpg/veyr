# A console has an older Godot package and gets a newer one over it; then the ways back. PowerShell 5.1, on a throw-away machine.
#   two_consoles_update.ps1 -Old <folder> -New <folder> -Make <package\make.ps1>
# Both folders hold a package as it is shipped, each signed with a certificate of its own. Asked is what becomes of the journey.
# An older package does not go over a newer one, and uninstalling deletes the journey. So this also makes, in .\back, the older
# one's own three files under a number just above the newer one's: that is the way back that keeps everything.
# It is Windows that answers here, not an Xbox: the console has the same deployment behind pages of its own.
param([Parameter(Mandatory)][string]$Old, [Parameter(Mandatory)][string]$New, [Parameter(Mandatory)][string]$Make)
$ErrorActionPreference = 'Stop'
. "$PSScriptRoot\two_consoles_system.ps1"
New-Item -ItemType Directory -Force proof, kept | Out-Null
$script:bad = 0
$script:state = ''
$mine = 'xp 640, crowns 57'
$files = 'Veyrmarch.exe', 'veyrmarch_engine.dll', 'Veyrmarch.pck'

function Check([bool]$Good, [string]$What, [string]$Seen) {
  if ($Good) { "ok    $What" } else { $script:bad++; "FAIL  $What   $Seen" }
}
function Package([string]$Folder) { (Get-ChildItem "$Folder\Veyrmarch_*.msix").FullName }
function Version { (Get-AppxPackage Veyrmarch.Game).Version }
function Install([string]$Folder) {
  $cer = (Get-ChildItem "$Folder\*.cer").FullName
  foreach ($store in 'TrustedPeople', 'Root') { Import-Certificate -FilePath $cer -CertStoreLocation "Cert:\LocalMachine\$store" | Out-Null }
  try { Add-AppxPackage -Path (Package $Folder) -DependencyPath (Get-ChildItem "$Folder\Microsoft.VCLibs*.appx").FullName }
  catch { Get-AppxLog | Select-Object -First 15 | Format-List Message | Out-Host; throw }
}
# Starts what is installed and quits it from the home screen a moment later, which is when it saves.
function Play([string]$Name) {
  $app = Get-AppxPackage Veyrmarch.Game
  $script:state = "$env:LOCALAPPDATA\Packages\$($app.PackageFamilyName)\LocalState"
  New-Item -ItemType Directory -Force $state | Out-Null
  Remove-Item "$state\logs\start.log" -ErrorAction SilentlyContinue
  Set-Content "$state\engine-arguments.txt" '--disable-render-loop' # there is no graphics card here: a picture takes half a minute
  Start-Process "shell:AppsFolder\$($app.PackageFamilyName)!App"
  $found = @{}
  Wait-For { $found.It = Get-Process Veyrmarch -ErrorAction SilentlyContinue | Select-Object -First 1; $found.It } 'Windows did not start it' 30 | Out-Null
  $found.It.Handle | Out-Null
  $took = Wait-For {
    if ($found.It.HasExited) { Get-Content "$state\logs\start.log" | Out-Host; throw "$Name closed while it started." }
    (Get-Content "$state\logs\start.log" -ErrorAction SilentlyContinue) -match '  Running[.]$'
  } "$Name did not come up" 300
  Start-Sleep 4
  [Plm]::Suspend($app.PackageFullName)
  Wait-For { Frozen $found.It } 'it was put aside, but not frozen' | Out-Null
  [Plm]::End($app.PackageFullName)
  Wait-For { $found.It.HasExited } 'it was quit, but did not end' | Out-Null
  Copy-Item "$state\logs\start.log" "proof\update-$Name.log"
  "      played as $($app.Version): up after $took, then quit from the home screen"
}
function Journey([string]$File = "$state\saves\slot_1.json") {
  if (-not (Test-Path $File)) { return 'no journey' }
  $p = (Get-Content $File -Raw | ConvertFrom-Json).player.progress
  "xp $([int]$p.xp), crowns $([int]$p.crowns)"
}
function Hash([string]$File) { if (Test-Path -LiteralPath $File) { (Get-FileHash -LiteralPath $File).Hash.ToLower() } else { 'none' } }

$from, $to = $Old, $New | ForEach-Object {
  $m = Get-Item (Package $_)
  Write-Host "$($m.Name), $($m.Length) bytes, SHA-256 $(Hash $m.FullName)"
  $m.Name.Split('_')[1]
}

"---- $from is installed and played"
Install $Old
Play 'first'
$save = "$state\saves\slot_1.json"
$text = [IO.File]::ReadAllText($save) -replace '"xp":[0-9.]+', '"xp":640' -replace '"crowns":[0-9.]+', '"crowns":57'
[IO.File]::WriteAllText($save, $text)
Play 'second'
Check ((Journey) -eq $mine) 'it has a journey with something in it' (Journey)
$before = Hash $save
Copy-Item "$state\saves" kept\before -Recurse

"---- $to goes over it"
Install $New
Check ((Version) -eq $to) "the version is $to" (Version)
Check (@(Get-AppxPackage Veyrmarch.Game).Count -eq 1) 'one app, not two' ''
Check ((Hash $save) -eq $before) 'the update did not touch the journey' (Journey)
Play 'updated'
Check ((Journey) -eq $mine) 'the newer version goes on with it' (Journey)
Check ((Hash "$save.bak") -eq $before) 'and keeps the older file beside its own' (Journey "$save.bak")
Copy-Item "$state\saves" kept\after -Recurse

"---- $from over $to, as it is"
$why = ''
try { Add-AppxPackage -Path (Package $Old) } catch { $why = ($_.Exception.Message.Trim() -split "`r?`n")[0] }
Check ($why -match '0x80073D06' -and (Version) -eq $to) 'an older version does not go over a newer one' "$(Version): $why"
Check ((Journey) -eq $mine) 'and trying it does no harm' (Journey)

$v = [version]$to
$again = "$($v.Major).$($v.Minor).$($v.Build).$($v.Revision + 1)"
"---- the way back: $from's game under the number $again, over $to"
New-Item -ItemType Directory kept\parts | Out-Null
Add-Type -AssemblyName System.IO.Compression.FileSystem
$zip = [IO.Compression.ZipFile]::OpenRead((Package $Old))
foreach ($f in $files) { [IO.Compression.ZipFileExtensions]::ExtractToFile($zip.GetEntry($f), "$pwd\kept\parts\$f") }
$zip.Dispose()
& $Make -Version $again -Exe kept\parts -Engine kept\parts\veyrmarch_engine.dll -Pck kept\parts\Veyrmarch.pck -Out back | Out-Null
$m = Get-Item (Package back)
"      $($m.Name), $($m.Length) bytes, SHA-256 $(Hash $m.FullName)"
Install back
Check ((Version) -eq $again) "the version is $again" (Version)
$there = (Get-AppxPackage Veyrmarch.Game).InstallLocation
foreach ($f in $files) { Check ((Hash "$there\$f") -eq (Hash "kept\parts\$f")) "$f is $from's, to the byte" '' }
Play 'back'
Check ((Journey) -eq $mine) 'the journey goes on, nothing was uninstalled' (Journey)

"---- the way back by hand: the saves copied out, the app uninstalled, $from installed, the saves put back"
Get-AppxPackage Veyrmarch.Game | Remove-AppxPackage
Check (-not (Test-Path "$state\saves")) 'uninstalling deletes the journey: only the copy is left' ''
Install $Old
Play 'by-hand'
Check ((Version) -eq $from -and (Journey) -ne $mine) "$from again, with a new journey" "$(Version): $(Journey)"
foreach ($copy in 'after', 'before') {
  Copy-Item "kept\$copy\*" "$state\saves" -Force
  Play "by-hand-$copy"
  Check ((Journey) -eq $mine) "the copy made $copy the update is taken up" (Journey)
}
''
if ($bad) { throw "$bad of the checks failed." }
'RESULT PASS: the update and the ways back'
