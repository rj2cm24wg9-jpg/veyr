# The finished package shows itself: one of the game's own picture scenes, played inside it. PowerShell 5.1, on a throw-away machine.
#   two_consoles_tour.ps1 -Folder <folder with the msix> -Game <native-godot of the package's commit> -Show shots.tscn [-With performance]
# Program, engine and game files are the package's, to the byte; the tests, which a package leaves out, lie beside them.
# It draws with the renderer an Xbox One gets (Compatibility, over Direct3D 11). The pictures are in .\proof, for a person to look at.
param([Parameter(Mandatory)][string]$Folder, [Parameter(Mandatory)][string]$Game, [Parameter(Mandatory)][string]$Show, [string]$With, [string]$Graphics = '--rendering-method gl_compatibility', [int]$Minutes = 25)
$ErrorActionPreference = 'Stop'
. "$PSScriptRoot\two_consoles_system.ps1"
$msix = Get-ChildItem "$Folder\Veyrmarch_*.msix"
"package: $($msix.Name), SHA-256 $((Get-FileHash $msix.FullName).Hash.ToLower())"
$kit = (Get-ChildItem "${env:ProgramFiles(x86)}\Windows Kits\10\bin\10.*\x64\makeappx.exe" | Sort-Object { [version]$_.Directory.Parent.Name } | Select-Object -Last 1).FullName
$yard = 'C:\tour'
New-Item -ItemType Directory -Force proof, "$yard\pack" | Out-Null
& $kit unpack /o /p $msix.FullName /d "$yard\app" | Select-Object -Last 1
if ($LASTEXITCODE) { throw 'makeappx could not take the package apart' }
foreach ($f in 'AppxSignature.p7x', 'AppxBlockMap.xml', '[Content_Types].xml', 'AppxMetadata') { Remove-Item -LiteralPath "$yard\app\$f" -Recurse -ErrorAction SilentlyContinue }

# The package's list of classes does not know those of the tests: they are named by their file instead.
Copy-Item "$Game\tests" "$yard\pack\tests" -Recurse
foreach ($f in Get-ChildItem "$yard\pack\tests" -Recurse -Filter *.gd) {
  $was = [IO.File]::ReadAllText($f.FullName)
  $is = $was -replace '(?m)^extends Suite(?=\r?$)', 'extends "res://tests/suite.gd"'
  if ($is -ne $was) { [IO.File]::WriteAllText($f.FullName, $is) }
}
Push-Location "$yard\pack"; & 7z a -tzip "$yard\app\tests.zip" tests | Select-Object -Last 1; Pop-Location
if ($LASTEXITCODE) { throw 'The tests could not be packed.' }
Copy-Item "$PSScriptRoot\two_consoles_tour.gd", "$PSScriptRoot\two_consoles_tour.tscn" "$yard\app"
[IO.File]::WriteAllText("$yard\app\override.cfg", "config_version=5`n`n[application]`n`nrun/main_scene=`"C:/tour/app/two_consoles_tour.tscn`"`n`n[tour]`n`nshow=`"res://tests/$Show`"`n")

$mode = 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\AppModelUnlock'
if (-not (Test-Path $mode)) { New-Item $mode | Out-Null }
Set-ItemProperty $mode AllowDevelopmentWithoutDevLicense 1 -Type DWord
try { Add-AppxPackage -Path (Get-ChildItem "$Folder\Microsoft.VCLibs*.appx").FullName } catch { "Microsoft.VCLibs is here already: $($_.Exception.Message.Split("`n")[0])" }
Add-AppxPackage -Register "$yard\app\AppxManifest.xml"
$app = Get-AppxPackage Veyrmarch.Game
$state = "$env:LOCALAPPDATA\Packages\$($app.PackageFamilyName)\LocalState"
New-Item -ItemType Directory -Force "$state\pictures" | Out-Null
Set-Content "$state\engine-arguments.txt" "$Graphics -- $("$state\pictures".Replace('\', '/')) $With".Trim()
Start-Process "shell:AppsFolder\$($app.PackageFamilyName)!App"
$found = @{}
Wait-For { $found.It = Get-Process Veyrmarch -ErrorAction SilentlyContinue | Select-Object -First 1; $found.It } 'Windows did not start it' 30 | Out-Null
$found.It.Handle | Out-Null
$late = ''
try { "over after $(Wait-For { $found.It.HasExited } 'The tour did not end' ($Minutes * 60))" } catch { $late = "$_"; $found.It.Kill() }
Start-Sleep 1

Copy-Item "$state\logs\*" proof -ErrorAction SilentlyContinue
Copy-Item "$state\pictures\*.png" proof -ErrorAction SilentlyContinue
$log = @(Get-Content "$state\logs\start.log")
$log | Where-Object { $_ -notmatch 'BPTC_RGBA|_get_gl_image_and_format|not in the game yet' } | Select-Object -Last 90
$pictures = @(Get-ChildItem proof\*.png)
# This machine has no sound card.
$wrong = @($log | Where-Object { $_ -match '! .*ERROR|SHADER ERROR|CompileShader|linking failed|glCheckFramebufferStatus' -and $_ -notmatch 'XAudio2' })
"---- $($pictures.Count) pictures, $($wrong.Count) errors"
$wrong | Select-Object -First 40
if (Get-ChildItem proof\crash*.txt -ErrorAction SilentlyContinue) { Get-Content proof\crash*.txt; throw 'It crashed.' }
if ($late) { throw $late }
if ($Graphics -match 'gl_compatibility' -and -not ($log -match 'OpenGL ES 3\.0.*Compatibility.*Direct3D11')) { throw 'It did not draw with the Compatibility renderer over Direct3D 11.' }
if (-not $pictures) { throw 'It took no pictures.' }
if ($wrong) { throw "$($wrong.Count) errors were printed." }
'RESULT PASS: the tour'
