# From the build's out\ to ship\, the folder people are given. ship\ appears only when everything in it is finished: the package
# is signed and verified in making\, which is then renamed. A run that stops in between leaves no ship\, so nothing to upload.
$ErrorActionPreference = 'Stop'
. "$PSScriptRoot\say.ps1"
. "$PSScriptRoot\package.ps1"
foreach ($old in 'making', 'ship') { if (Test-Path $old) { Stop-Check 'a clean start' "no $old folder" 'one is there' 'It is from an earlier try: use a fresh checkout.' } }

$pkg = Get-ChildItem out -Recurse -Include Veyrmarch*.msix, Veyrmarch*.appx | Where-Object FullName -NotMatch 'Dependencies' | Select-Object -First 1
if (-not $pkg) { Get-ChildItem out -Recurse | ForEach-Object FullName; Stop-Check 'a package was built' 'out\...\Veyrmarch*.msix' 'none: the files there are listed above' 'Read the build step for a packaging error.' }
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
