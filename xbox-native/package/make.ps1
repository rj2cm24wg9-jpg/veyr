# Puts a signed package together: make.ps1 -Version 0.2.7.0 -Exe <folder> [-Engine <dll>] [-Pck <file>] -Out <folder>
# Without the engine the app still installs and shows its report screen. -Add puts more files next to the app: for tests only.
param([Parameter(Mandatory)][string]$Version, [Parameter(Mandatory)][string]$Exe, [string]$Engine, [string]$Pck, [string[]]$Add, [Parameter(Mandatory)][string]$Out)
$ErrorActionPreference = 'Stop'
$kit = (Get-ChildItem "${env:ProgramFiles(x86)}\Windows Kits\10\bin\10.*\x64\makeappx.exe" | Sort-Object { [version]$_.Directory.Parent.Name } | Select-Object -Last 1).DirectoryName
$lay = Join-Path $Out 'layout'
New-Item -ItemType Directory -Force $lay, "$lay\Assets" | Out-Null
Copy-Item "$PSScriptRoot\Assets\*.png" "$lay\Assets"
foreach ($f in Get-ChildItem "$lay\Assets\*.png") { if ([IO.File]::ReadAllBytes($f.FullName)[0] -ne 0x89) { throw "$($f.Name) is not a picture (a Git LFS pointer?)" } }
Copy-Item (Join-Path $Exe 'Veyrmarch.exe') $lay
if ($Engine) { Copy-Item $Engine "$lay\veyrmarch_engine.dll" }
if ($Pck) { Copy-Item $Pck "$lay\Veyrmarch.pck" }
if ($Add) { Copy-Item $Add $lay }
$manifest = [xml](Get-Content "$PSScriptRoot\AppxManifest.xml" -Raw)
$manifest.Package.Identity.Version = $Version
$manifest.Save("$lay\AppxManifest.xml")

$msix = Join-Path $Out "Veyrmarch_${Version}_x64.msix"
& "$kit\makeappx.exe" pack /o /d $lay /p $msix | Select-Object -Last 3
if ($LASTEXITCODE) { throw 'makeappx failed' }

# A certificate for this package alone, thrown away with the machine. Developer Mode takes any; updates go by the publisher's name.
$cert = New-SelfSignedCertificate -Type Custom -Subject 'CN=Veyrmarch' -KeyUsage DigitalSignature -KeyExportPolicy NonExportable -CertStoreLocation Cert:\CurrentUser\My -NotAfter (Get-Date).AddYears(5) -TextExtension @('2.5.29.37={text}1.3.6.1.5.5.7.3.3', '2.5.29.19={text}')
Export-Certificate -Cert $cert -FilePath (Join-Path $Out "Veyrmarch_${Version}_x64.cer") | Out-Null
& "$kit\signtool.exe" sign /fd SHA256 /sha1 $cert.Thumbprint $msix
if ($LASTEXITCODE) { throw 'signtool failed' }
Remove-Item "Cert:\CurrentUser\My\$($cert.Thumbprint)" -DeleteKey

$vclibs = "${env:ProgramFiles(x86)}\Microsoft SDKs\Windows Kits\10\ExtensionSDKs\Microsoft.VCLibs\14.0\Appx\Retail\x64\Microsoft.VCLibs.x64.14.00.appx"
Copy-Item $vclibs $Out
Remove-Item $lay -Recurse
Get-ChildItem $Out | Format-Table Name, Length
