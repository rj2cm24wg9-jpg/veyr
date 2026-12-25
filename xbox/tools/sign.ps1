# From the build's out\ to ship\, the folder people are given. ship\ appears only when everything in it is finished: the package
# is signed and verified in making\, which is then renamed. A run that stops in between leaves no ship\, so nothing to upload.
$ErrorActionPreference = 'Stop'
. "$PSScriptRoot\say.ps1"
. "$PSScriptRoot\package.ps1"
foreach ($old in 'making', 'ship') { if (Test-Path $old) { Stop-Check 'a clean start' "no $old folder" 'one is there' 'It is from an earlier try: use a fresh checkout.' } }

# everything that goes in is looked at before a certificate is made
if ($env:VERSION -notmatch '^[0-9]+([.][0-9]+){3}$') { Stop-Check 'the version to sign' 'four numbers, set by the version step' "'$env:VERSION'" 'Read the version step: it writes VERSION for the later ones.' }
$last = (Get-Content xbox/released.json -Raw | ConvertFrom-Json) | ForEach-Object { [version]$_.version } | Sort-Object | Select-Object -Last 1
if ([version]$env:VERSION -le $last) { Stop-Check 'a version above the shipped ones' "above $last, the last in xbox/released.json" $env:VERSION 'A console refuses it (0x80073CFB or 0x80073D06). Read the version step.' }
$guide = Get-Content xbox/INSTALL.md -Raw -ErrorAction SilentlyContinue
if (-not "$guide".Trim()) { Stop-Check 'the install guide' 'xbox/INSTALL.md, with text in it' "$(if (Test-Path xbox/INSTALL.md) { 'empty' } else { 'missing' })" 'Put the file back: it goes to people beside the package.' }
$built = @(Get-ChildItem out -Recurse -Include Veyrmarch*.msix, Veyrmarch*.appx | Where-Object FullName -NotMatch 'Dependencies')
if (-not $built) { Get-ChildItem out -Recurse | ForEach-Object FullName; Stop-Check 'a package was built' 'out\...\Veyrmarch*.msix' 'none: the files there are listed above' 'Read the build step for a packaging error.' }
if ($built.Count -gt 1) { Stop-Check 'one package was built' 'one Veyrmarch package in out' (($built | ForEach-Object Name) -join ', ') 'One is from an earlier build: use a fresh checkout.' }
$pkg = $built[0]
Add-Type -AssemblyName System.IO.Compression.FileSystem
$zip = $null
$program = 'missing'
$pictures = @()
function Read-Entry($Entry) { $m = New-Object IO.MemoryStream; $s = $Entry.Open(); $s.CopyTo($m); $s.Dispose(); , $m.ToArray() }
try {
  $zip = [IO.Compression.ZipFile]::OpenRead($pkg.FullName)
  $read = New-Object IO.StreamReader ($zip.GetEntry('AppxManifest.xml').Open())
  $manifest = $read.ReadToEnd()
  $id = ([xml]$manifest).Package.Identity
  $has = "$($id.Name) $($id.Publisher) $($id.Version) $($id.ProcessorArchitecture)"
  # the program says for itself which processor it is for: x64 is 0x8664, at the place that the number at byte 60 gives
  $exe = $zip.GetEntry('Veyrmarch.exe')
  if ($exe) {
    $b = Read-Entry $exe
    $program = 'not a Windows program'
    if ($b.Length -gt 64 -and $b[0] -eq 0x4D -and $b[1] -eq 0x5A) {
      $o = [BitConverter]::ToInt32($b, 60)
      if ($o -gt 0 -and $o + 6 -le $b.Length) { $program = 'machine 0x{0:X4}' -f [BitConverter]::ToUInt16($b, $o + 4) }
    }
  }
  # every picture the manifest names, as itself or as Name.scale-200.png
  $pictures = @([regex]::Matches($manifest, '(?:Logo|Image)="([^"]+)"|<Logo>([^<]+)<') | ForEach-Object { "$($_.Groups[1])$($_.Groups[2])".Replace('\', '/') } | Sort-Object -Unique | ForEach-Object {
    $like = '^' + [regex]::Escape(($_ -replace '[.]png$', '')) + '([.](scale|targetsize)-[^/]+)?[.]png$'
    $found = @($zip.Entries | Where-Object FullName -Match $like)
    if (-not $found) { [pscustomobject]@{ Name = $_; Is = 'missing' } }
    foreach ($e in $found) {
      $b = Read-Entry $e
      $is = if (-not $b.Length) { 'empty' } elseif ([BitConverter]::ToString($b, 0, [Math]::Min(4, $b.Length)) -ne '89-50-4E-47') { 'not PNG data, probably a Git LFS pointer' } else { 'fine' }
      [pscustomobject]@{ Name = $_; Is = $is }
    }
  })
} catch { $has = "cannot be read: $_" } finally { if ($zip) { $zip.Dispose() } }
$want = "Veyrmarch.Shell CN=Veyrmarch $env:VERSION x64"
if ($has -cne $want) { Stop-Check 'the built package''s identity' $want $has 'Nothing was signed. Compare Identity in Package.appxmanifest with the version step and the build. The name and publisher must stay: consoles match updates and saves on them.' }
if ($program -ne 'machine 0x8664') { Stop-Check 'the built program' 'Veyrmarch.exe for x64 (machine 0x8664)' $program 'Nothing was signed. The build step has to use /p:Platform=x64.' }
if (-not $pictures) { Stop-Check 'pictures in the package' 'named by the manifest' 'none' 'Nothing was signed. Put the logos back in Package.appxmanifest.' }
foreach ($p in $pictures) { if ($p.Is -ne 'fine') { Stop-Check "picture in the package: $($p.Name)" 'PNG data' $p.Is 'Nothing was signed. Put the file back in xbox/Veyrmarch/Assets under the name the manifest gives; xbox/.gitattributes keeps PNGs out of LFS.' } }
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
