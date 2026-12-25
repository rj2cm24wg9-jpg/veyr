# Signing, trusting and re-versioning a package. The real package, the update test and the rehearsal before the build all use
# these, so what is rehearsed is what runs. For PowerShell 5.1 and 7, after say.ps1. Needs $env:KIT (set by toolchain.mjs).

# Runs one of the SDK's tools; if it fails, its own last words are in the message.
function Invoke-Kit([string]$Tool, [string[]]$With, [string]$Check, [string]$Fix) {
  $exe = "$env:KIT\$Tool.exe"
  if (-not $env:KIT -or -not (Test-Path -LiteralPath $exe)) { Stop-Check $Check $exe 'not there' 'The build tools step finds it and sets KIT: read that step.' }
  # 5.1 takes a tool's error lines for errors of its own and would stop at the first
  $ErrorActionPreference = 'Continue'
  $said = @(& $exe @With 2>&1 | ForEach-Object { "$_" })
  $code = $LASTEXITCODE
  $said | Select-Object -Last 12 | Out-Host
  if ($code) { Stop-Check $Check "$Tool to end with 0" "$code`n$(($said | Where-Object { $_.Trim() } | Select-Object -Last 6) -join "`n")" $Fix }
}

# Signs with a certificate made for this one package. The private key cannot be exported, is never in a file, and is gone from
# the machine when this returns, signed or not. The public half goes to $Cer.
function Set-Signature([string]$Package, [string]$Cer, [int]$Days) {
  $cert = $null
  try {
    try {
      $cert = New-SelfSignedCertificate -Type Custom -Subject 'CN=Veyrmarch' -KeyUsage DigitalSignature -FriendlyName Veyrmarch -KeyExportPolicy NonExportable -CertStoreLocation Cert:\CurrentUser\My -NotAfter (Get-Date).AddDays($Days) -TextExtension @('2.5.29.37={text}1.3.6.1.5.5.7.3.3', '2.5.29.19={text}')
      Export-Certificate -Cert $cert -FilePath $Cer | Out-Null
    } catch { Stop-Check 'a certificate to sign with' 'made in Cert:\CurrentUser\My' "$_" 'New-SelfSignedCertificate or Export-Certificate in xbox/tools/package.ps1 is refused on this machine.' }
    # no timestamp is added, so these dates are how long the package can be installed
    $made = New-Object Security.Cryptography.X509Certificates.X509Certificate2 $Cer
    $now = Get-Date
    if ($made.NotBefore -gt $now -or $made.NotAfter -lt $now.AddDays($Days - 1)) { Stop-Check 'the certificate''s dates' "valid now ($($now.ToString('u'))) and for $Days days" "$($made.NotBefore.ToString('u')) to $($made.NotAfter.ToString('u'))" 'The machine''s clock changed, or New-SelfSignedCertificate did not take -NotAfter. Re-run failed jobs once; if it happens again, see Set-Signature in xbox/tools/package.ps1.' }
    Invoke-Kit signtool @('sign', '/fd', 'SHA256', '/sha1', $cert.Thumbprint, $Package) 'signing' '0x8007000B: the manifest''s Publisher is not CN=Veyrmarch, or the package is damaged. No certificates found: the key could not be used without exporting it. No package was offered.'
  } finally { if ($cert) { Remove-Item "Cert:\CurrentUser\My\$($cert.Thumbprint)" -DeleteKey } }
  if (Test-Path "Cert:\CurrentUser\My\$($cert.Thumbprint)") { Stop-Check 'the private key is gone' 'no longer in Cert:\CurrentUser\My' 'still there' 'Remove-Item -DeleteKey did not work. Nothing may be handed out until it does.' }
}

function Get-Thumbprint([string]$Cer) { (New-Object Security.Cryptography.X509Certificates.X509Certificate2 $Cer).Thumbprint }

# As a player's console does by hand: accept the certificate. Then the signature has to hold.
function Set-Trust([string]$Package, [string]$Cer) {
  try { foreach ($store in 'TrustedPeople', 'Root') { Import-Certificate -FilePath $Cer -CertStoreLocation "Cert:\LocalMachine\$store" | Out-Null } }
  catch { Stop-Check 'trusting the certificate' 'imported to Cert:\LocalMachine' "$_" 'This needs an administrator, which GitHub''s machines are.' }
  Invoke-Kit signtool @('verify', '/pa', $Package) 'the signature holds' '0x800B0101: outside the certificate''s dates. Otherwise the package is unsigned, was changed after signing, or its certificate is not trusted. No package was offered.'
}
function Remove-Trust([string]$Cer) {
  if (-not (Test-Path -LiteralPath $Cer)) { return }
  $t = Get-Thumbprint $Cer
  foreach ($store in 'TrustedPeople', 'Root') { if (Test-Path "Cert:\LocalMachine\$store\$t") { Remove-Item "Cert:\LocalMachine\$store\$t" } }
}

# The same contents under another version, unsigned. /nv: the installer judges the manifest, which this does not change otherwise.
function New-Update([string]$From, [string]$To, [string]$Version, [string]$Folder) {
  Invoke-Kit makeappx @('unpack', '/o', '/p', $From, '/d', $Folder) 'unpack for an update' 'Is the first package whole?'
  foreach ($made in 'AppxSignature.p7x', 'AppxBlockMap.xml', '[Content_Types].xml', 'AppxMetadata') { Remove-Item -LiteralPath "$Folder\$made" -Recurse -ErrorAction SilentlyContinue }
  $m = New-Object Xml.XmlDocument
  $m.PreserveWhitespace = $true
  $m.Load("$Folder\AppxManifest.xml")
  $m.Package.Identity.SetAttribute('Version', $Version)
  $m.Save("$Folder\AppxManifest.xml")
  Invoke-Kit makeappx @('pack', '/o', '/nv', '/d', $Folder, '/p', $To) 'pack the update' 'New-Update in xbox/tools/package.ps1 left something makeappx does not accept.'
}

# What goes in beside the package, and the version it is to have: looked at in the rehearsal, before the long build, and again before signing.
function Assert-Inputs {
  if ($env:VERSION -notmatch '^[0-9]+([.][0-9]+){3}$') { Stop-Check 'the version to sign' 'four numbers, set by the version step' "'$env:VERSION'" 'Read the version step: it writes VERSION for the later ones.' }
  $last = (Get-Content xbox/released.json -Raw | ConvertFrom-Json) | ForEach-Object { [version]$_.version } | Sort-Object | Select-Object -Last 1
  if ([version]$env:VERSION -le $last) { Stop-Check 'a version above the shipped ones' "above $last, the last in xbox/released.json" $env:VERSION 'A console refuses it (0x80073CFB or 0x80073D06). Read the version step.' }
  $guide = Get-Content xbox/INSTALL.md -Raw -ErrorAction SilentlyContinue
  if (-not "$guide".Trim()) { Stop-Check 'the install guide' 'xbox/INSTALL.md, with text in it' "$(if (Test-Path xbox/INSTALL.md) { 'empty' } else { 'missing' })" 'Put the file back: it goes to people beside the package.' }
}

function Read-Entry($Entry) { $m = New-Object IO.MemoryStream; $s = $Entry.Open(); $s.CopyTo($m); $s.Dispose(); , $m.ToArray() }
$NamesPicture = '(?:Logo|Image)="([^"]+)"|<Logo>([^<]+)<'

# What is wrong with a built package, or nothing. sign.ps1 stops on it before there is a certificate; the rehearsal shows that it sees.
function Get-PackageFault([string]$Package, [string]$Version) {
  Add-Type -AssemblyName System.IO.Compression.FileSystem
  $zip = $null
  $program = 'missing'
  $pictures = @()
  try {
    $zip = [IO.Compression.ZipFile]::OpenRead($Package)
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
    $pictures = @([regex]::Matches($manifest, $NamesPicture) | ForEach-Object { "$($_.Groups[1])$($_.Groups[2])".Replace('\', '/') } | Sort-Object -Unique | ForEach-Object {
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
  $want = "Veyrmarch.Shell CN=Veyrmarch $Version x64"
  if ($has -cne $want) { return [pscustomobject]@{ Check = 'the built package''s identity'; Expected = $want; Actual = $has; Fix = 'Nothing was signed. Compare Identity in Package.appxmanifest with the version step and the build. The name and publisher must stay: consoles match updates and saves on them.' } }
  if ($program -ne 'machine 0x8664') { return [pscustomobject]@{ Check = 'the built program'; Expected = 'Veyrmarch.exe for x64 (machine 0x8664)'; Actual = $program; Fix = 'Nothing was signed. The build step has to use /p:Platform=x64.' } }
  if (-not $pictures) { return [pscustomobject]@{ Check = 'pictures in the package'; Expected = 'named by the manifest'; Actual = 'none'; Fix = 'Nothing was signed. Put the logos back in Package.appxmanifest.' } }
  foreach ($p in $pictures) { if ($p.Is -ne 'fine') { return [pscustomobject]@{ Check = "picture in the package: $($p.Name)"; Expected = 'PNG data'; Actual = $p.Is; Fix = 'Nothing was signed. Put the file back in xbox/Veyrmarch/Assets under the name the manifest gives; xbox/.gitattributes keeps PNGs out of LFS.' } } }
}
