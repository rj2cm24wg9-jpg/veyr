# From the build's out\ to ship\, the folder people are given. ship\ appears only when everything in it is finished: the package
# is signed and verified in making\, which is then renamed. A run that stops in between leaves no ship\, so nothing to upload.
$ErrorActionPreference = 'Stop'
. "$PSScriptRoot\say.ps1"
. "$PSScriptRoot\package.ps1"
foreach ($old in 'making', 'ship') { if (Test-Path $old) { Stop-Check 'a clean start' "no $old folder" 'one is there' 'It is from an earlier try: use a fresh checkout.' } }

# everything that goes in is looked at before a certificate is made
if ($env:VERSION -notmatch '^[0-9]+([.][0-9]+){3}$') { Stop-Check 'the version to sign' 'four numbers, set by the version step' "'$env:VERSION'" 'Read the version step: it writes VERSION for the later ones.' }
$guide = Get-Content xbox/INSTALL.md -Raw -ErrorAction SilentlyContinue
if (-not "$guide".Trim()) { Stop-Check 'the install guide' 'xbox/INSTALL.md, with text in it' "$(if (Test-Path xbox/INSTALL.md) { 'empty' } else { 'missing' })" 'Put the file back: it goes to people beside the package.' }
$built = @(Get-ChildItem out -Recurse -Include Veyrmarch*.msix, Veyrmarch*.appx | Where-Object FullName -NotMatch 'Dependencies')
if (-not $built) { Get-ChildItem out -Recurse | ForEach-Object FullName; Stop-Check 'a package was built' 'out\...\Veyrmarch*.msix' 'none: the files there are listed above' 'Read the build step for a packaging error.' }
if ($built.Count -gt 1) { Stop-Check 'one package was built' 'one Veyrmarch package in out' (($built | ForEach-Object Name) -join ', ') 'One is from an earlier build: use a fresh checkout.' }
$pkg = $built[0]
Add-Type -AssemblyName System.IO.Compression.FileSystem
$zip = $null
try {
  $zip = [IO.Compression.ZipFile]::OpenRead($pkg.FullName)
  $read = New-Object IO.StreamReader ($zip.GetEntry('AppxManifest.xml').Open())
  $id = ([xml]$read.ReadToEnd()).Package.Identity
  $has = "$($id.Name) $($id.Publisher) $($id.Version) $($id.ProcessorArchitecture)"
} catch { $has = "cannot be read: $_" } finally { if ($zip) { $zip.Dispose() } }
$want = "Veyrmarch.Shell CN=Veyrmarch $env:VERSION x64"
if ($has -cne $want) { Stop-Check 'the built package''s identity' $want $has 'Nothing was signed. Compare Identity in Package.appxmanifest with the version step and the build. The name and publisher must stay: consoles match updates and saves on them.' }
$making = "$pwd\making"
$name = "Veyrmarch_${env:VERSION}_x64"
New-Item -ItemType Directory $making | Out-Null
Copy-Item $pkg.FullName "$making\$name.msix"
Get-ChildItem $pkg.Directory.FullName -Recurse -Include *.appx, *.msix | Where-Object FullName -Match 'Dependencies\\x64' | Copy-Item -Destination $making
Set-Signature "$making\$name.msix" "$making\$name.cer" 1095
Set-Trust "$making\$name.msix" "$making\$name.cer"
Copy-Item xbox/INSTALL.md "$making\INSTALL.txt"
# what to compare a copy with, once this run's download has expired
$sums = Get-ChildItem $making | Get-FileHash | ForEach-Object { "$($_.Hash.ToLower())  $(Split-Path $_.Path -Leaf)" }
Set-Content "$making\SHA256SUMS.txt" $sums
Rename-Item $making ship
$sums
Out-File -LiteralPath $env:GITHUB_ENV -Append -Encoding utf8 -InputObject "MSIX=$pwd\ship\$name.msix"
