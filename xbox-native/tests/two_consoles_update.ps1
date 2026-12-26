# A console has an older Godot package and gets a newer one over it; then the ways back. PowerShell 5.1, on a throw-away machine.
#   two_consoles_update.ps1 -Old <folder> -New <folder> -Make <package\make.ps1> -Seeds <folder>
# Both folders hold a package as it is shipped, each signed with a certificate of its own. Asked is what becomes of a journey:
# the one in the seeds folder that the older game wrote, with items, quests, story, kills, a dug hill, settings and a name.
# An older package does not go over a newer one, and uninstalling deletes the journey. So this also makes, in .\back, the older
# one's own three files under a number just above the newer one's: that is the way back that keeps everything. The words for
# whoever goes back are put beside it.
# It is Windows that answers here, not an Xbox: the console has the same deployment behind pages of its own.
param([Parameter(Mandatory)][string]$Old, [Parameter(Mandatory)][string]$New, [Parameter(Mandatory)][string]$Make, [Parameter(Mandatory)][string]$Seeds)
$ErrorActionPreference = 'Stop'
. "$PSScriptRoot\two_consoles_system.ps1"
New-Item -ItemType Directory -Force proof, kept | Out-Null
$script:bad = 0
$script:state = ''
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
function Play([string]$Name, [string]$Arguments = '--disable-render-loop') {
  $app = Get-AppxPackage Veyrmarch.Game
  $script:state = "$env:LOCALAPPDATA\Packages\$($app.PackageFamilyName)\LocalState"
  New-Item -ItemType Directory -Force $state | Out-Null
  Remove-Item "$state\logs\start.log" -ErrorAction SilentlyContinue
  Set-Content "$state\engine-arguments.txt" $Arguments # there is no graphics card here: a picture takes half a minute
  Start-Process "shell:AppsFolder\$($app.PackageFamilyName)!App"
  $found = @{}
  Wait-For { $found.It = Get-Process Veyrmarch -ErrorAction SilentlyContinue | Select-Object -First 1; $found.It } 'Windows did not start it' 30 | Out-Null
  $found.It.Handle | Out-Null
  $took = Wait-For {
    if ($found.It.HasExited) { Get-Content "$state\logs\start.log" | Out-Host; throw "$Name closed while it started." }
    (Get-Content "$state\logs\start.log" -ErrorAction SilentlyContinue) -match '  Running[.]$'
  } "$Name did not come up" 300
  # that is after the first few pictures; the heavy ones may still come. Drawn without a graphics card they hold the game for half
  # a minute, longer than it has for its save when it is put aside. So wait until none has been late for ten seconds
  $calm = @{ Since = Get-Date; Seen = '' }
  Wait-For {
    if ($found.It.HasExited) { Get-Content "$state\logs\start.log" | Out-Host; throw "$Name closed behind its title." }
    $late = @((Get-Content "$state\logs\start.log") -match 'The graphics card has (not )?answered')
    if ("$late" -ne $calm.Seen) { $calm.Seen = "$late"; $calm.Since = Get-Date }
    ($late.Count -eq 0 -or $late[-1] -notmatch 'has not answered') -and ((Get-Date) - $calm.Since).TotalSeconds -gt 10
  } "$Name never came to rest" 300 | Out-Null
  [Plm]::Suspend($app.PackageFullName)
  Wait-For { Frozen $found.It } 'it was put aside, but not frozen' | Out-Null
  [Plm]::End($app.PackageFullName)
  Wait-For { $found.It.HasExited } 'it was quit, but did not end' | Out-Null
  Copy-Item "$state\logs\start.log" "proof\update-$Name.log"
  "      played as $($app.Version): up after $took, then quit from the home screen"
}
function Read-Journey([string]$Folder) { try { Get-Content "$Folder\saves\slot_1.json" -Raw | ConvertFrom-Json } catch { } }
# What the seed has and the journey in this folder has not, in one line; "" is as it should be. It may have more: the game
# goes on by itself, pays out what is owed and lets the bell toll.
function Lost([string]$Folder, [switch]$JourneyOnly) {
  $a, $b = (Read-Journey $Seed), (Read-Journey $Folder)
  if (-not $b) { return 'all of it' }
  $p, $q = $a.player.progress, $b.player.progress
  $was, $is = $a, $b | ForEach-Object {
    $n = @{}
    foreach ($i in $_.player.bag) { $n[$i.def] += $i.count }
    foreach ($o in $_.player.progress.owed.PSObject.Properties) { $n[$o.Name] += $o.Value }
    $n
  }
  $gone = @($was.Keys | Where-Object { $is[$_] -lt $was[$_] }) + @('xp', 'crowns' | Where-Object { $q.$_ -lt $p.$_ })
  foreach ($list in 'flags', 'marks', 'sb') { $gone += @($p.$list | Where-Object { $q.$list -notcontains $_ }) }
  $gone += @($p.kills.PSObject.Properties | Where-Object { $q.kills.($_.Name) -lt $_.Value } | ForEach-Object { "kills of $($_.Name)" })
  if (($p.quests | ConvertTo-Json -Depth 9 -Compress) -ne ($q.quests | ConvertTo-Json -Depth 9 -Compress)) { $gone += 'quests' }
  # every part of the digging that was there, to the letter. A newer game may add one: since the caves, `deep` is the rock under the land
  $gone += @($a.dig.PSObject.Properties | Where-Object { (ConvertTo-Json $_.Value -Depth 9 -Compress) -ne (ConvertTo-Json $b.dig.($_.Name) -Depth 9 -Compress) } | ForEach-Object { "dig: $($_.Name)" })
  if (-not $JourneyOnly) {
    $x, $y = $Seed, $Folder | ForEach-Object { try { (Get-Content "$_\settings.json" -Raw | ConvertFrom-Json).values } catch { } }
    $gone += @($x.PSObject.Properties | Where-Object { $y.($_.Name) -ne $_.Value } | ForEach-Object { "setting $($_.Name)" })
    if ((Get-Content "$Folder\net.cfg" -ErrorAction SilentlyContinue) -notcontains 'name="Ash"') { $gone += 'the name' }
  }
  $gone -join ', '
}
# The parts of a journey that the seed did not have. Said, never judged
function Added([string]$Folder) {
  $a, $b = (Read-Journey $Seed), (Read-Journey $Folder)
  $new = foreach ($at in '', 'dig', 'player', 'player.progress') {
    $x, $y = $a, $b
    foreach ($part in $at.Split('.', [StringSplitOptions]::RemoveEmptyEntries)) { $x, $y = $x.$part, $y.$part }
    @($y.PSObject.Properties.Name | Where-Object { $x.PSObject.Properties.Name -notcontains $_ } | ForEach-Object { "$at.$_".Trim('.') })
  }
  $new -join ', '
}
function Hash([string]$File) { if (Test-Path -LiteralPath $File) { (Get-FileHash -LiteralPath $File).Hash.ToLower() } else { 'none' } }

$from, $to = $Old, $New | ForEach-Object {
  $m = Get-Item (Package $_)
  Write-Host "$($m.Name), $($m.Length) bytes, SHA-256 $(Hash $m.FullName)"
  $m.Name.Split('_')[1]
}

# the folders there are named for the game that wrote them: the newest one that $from can read
$Seed = Get-ChildItem $Seeds -Directory | Where-Object { [version]$_.Name -le [version]$from } | Sort-Object { [version]$_.Name } | Select-Object -Last 1 -ExpandProperty FullName
if (-not $Seed) { throw "No journey in $Seeds that $from could have written." }

"---- $from is installed and played"
Install $Old
Play 'first'
$save = "$state\saves\slot_1.json"
Check ((Lost $state) -ne '') 'a new journey is not taken for the one from the seeds' ''
Copy-Item "$Seed\*" $state -Recurse -Force
Play 'second'
Check ((Lost $state) -eq '') 'it opens the journey and keeps it: items, quests, story, kills, dug hill, settings, name' (Lost $state)
$before = Hash $save
Copy-Item "$state\saves" kept\before -Recurse

"---- $to goes over it"
Install $New
Check ((Version) -eq $to) "the version is $to" (Version)
Check (@(Get-AppxPackage Veyrmarch.Game).Count -eq 1) 'one app, not two' ''
Check ((Hash $save) -eq $before) 'the update did not touch the journey' (Lost $state)
Play 'updated'
Check ((Lost $state) -eq '') 'the newer version goes on with all of it' (Lost $state)
$gained = (Added $state) -split ', ' -ne ''
"      new in its journey: $($gained -join ', ')"
Check ((Hash "$save.bak") -eq $before) 'and keeps the older file beside its own' ''
if (Select-String -Path proof\update-updated.log -Pattern 'Renderer: ') { # it can choose: what an Xbox One gets draws on Direct3D 11
  Check ([bool](Select-String -Path proof\update-updated.log -Pattern 'D3D12 .* Forward\+')) 'on a newer graphics card it runs on Direct3D 12, Forward+' ''
  $was = (Get-Item $save).LastWriteTime
  Play 'compatibility' '--rendering-method gl_compatibility'
  Check ([bool](Select-String -Path proof\update-compatibility.log -Pattern 'OpenGL ES 3\.0.*Compatibility.*Direct3D11')) 'with the Compatibility renderer it runs on Direct3D 11' ''
  Check ((Get-Item $save).LastWriteTime -gt $was -and (Lost $state) -eq '') 'saves there, and nothing of the journey is lost' (Lost $state)
  Play 'compatibility-again' '--rendering-method gl_compatibility'
  Check ((Lost $state) -eq '') 'and opens that save again' (Lost $state)
}
Copy-Item "$state\saves" kept\after -Recurse

"---- $from over $to, as it is"
$why = ''
try { Add-AppxPackage -Path (Package $Old) } catch { $why = ($_.Exception.Message.Trim() -split "`r?`n")[0] }
Check ($why -match '0x80073D06' -and (Version) -eq $to) 'an older version does not go over a newer one' "$(Version): $why"
Check ((Lost $state) -eq '') 'and trying it does no harm' (Lost $state)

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
Check ((Lost $state) -eq '') 'all of the journey goes on, nothing was uninstalled' (Lost $state)
$words = @{ 'home' = 'what you built at home, and your chests with everything in them'; 'player.progress.survey' = 'the map of where you have walked'; 'dig.deep' = 'what you dug outside the copper hill' }
$left = (Added $state) -split ', '
$forgot = @($gained | Where-Object { $left -notcontains $_ } | ForEach-Object { if ($words[$_]) { $words[$_] } else { $_ } })
$warning = if ($forgot) { "YOU LOSE, if you go back: $($forgot -join '; '). The older game does not know it. Take what you want to keep out of your chests and into your bag first.`n`n" }
"      forgotten by the older game: $($forgot -join '; ')"

"---- the way back by hand: the saves copied out, the app uninstalled, $from installed, the saves put back"
Get-AppxPackage Veyrmarch.Game | Remove-AppxPackage
Check (-not (Test-Path "$state\saves")) 'uninstalling deletes the journey: only the copy is left' ''
Install $Old
Play 'by-hand'
Check ((Version) -eq $from -and (Lost $state) -ne '') "$from again, with a new journey" (Version)
foreach ($copy in 'after', 'before') {
  Copy-Item "kept\$copy\*" "$state\saves" -Force
  Play "by-hand-$copy"
  Check ((Lost $state -JourneyOnly) -eq '') "the copy made $copy the update is taken up" (Lost $state -JourneyOnly)
}
[IO.File]::WriteAllText("$pwd\back\ROLLBACK.txt", (@"
GOING BACK TO THE GAME OF $from

${warning}Beside this text is the game of $from, to the byte, under the number $again. That is higher than $to, so it goes over it. The file of $from itself would be refused, and uninstalling deletes your journey.

Do this on both consoles: whoever plays together has the same version.

1. Open the console's Device Portal in the browser, as when you installed the game.
2. Copy the saves first: File explorer, Veyrmarch Godot, LocalState, saves. Download slot_1.json and slot_1.json.bak.
3. My games & apps, Add. Choose $($m.Name), then Next. Add Microsoft.VCLibs.x64.14.00.appx as a dependency. Start, and wait until it says it is done. DO NOT UNINSTALL the game first.
4. In Dev Home choose Veyrmarch Godot, press View, View details. The version is $again and App type is GAME.
5. Start it. Your journey goes on where it was$(if ($forgot) { ', without what is named above' }).

The next package goes over this one in the same way, if its number is higher than $again.

TRIED ON WINDOWS, NOT ON A CONSOLE: $from, then $to over it, then this one over that. Items, quests, story, kills, the dug hill, settings and the name were all still there.

SHA-256 of $($m.Name): $(Hash $m.FullName)
"@ -replace "`r?`n", "`r`n"))
$sums = Get-ChildItem back -File | ForEach-Object { "$(Hash $_.FullName)  $($_.Name)`n" }
[IO.File]::WriteAllText("$pwd\back\SHA256SUMS.txt", -join $sums)
''
if ($bad) { throw "$bad of the checks failed." }
'RESULT PASS: the update and the ways back'
