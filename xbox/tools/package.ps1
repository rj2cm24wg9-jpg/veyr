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
