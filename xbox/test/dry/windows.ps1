# Stand-ins for the Windows commands the scripts use. Certificate stores are folders under cert\, the installed app is app.json.
# They refuse what Windows refuses: an unsigned, altered or untrusted package, a lower version, a key that is not there.
$env:LOCALAPPDATA = "$PWD/local"
$fault = $env:FAULT
Add-Type -AssemblyName System.IO.Compression.FileSystem
function Add-Type { }
function Start-Sleep { }
function Get-AppxLog { }
function Get-WinEvent { }
function Stop-Process { [CmdletBinding()] param([Parameter(ValueFromPipeline)]$InputObject, [switch]$Force) }
function Get-Process { if ($fault -ne 'closes') { [pscustomobject]@{ Name = 'Veyrmarch' } } }
function Get-Service { [pscustomobject]@{ StartType = $(if ($fault -eq 'service') { 'Disabled' } else { 'Manual' }) } }
function Get-ItemProperty($Path) { if ($Path -like '*EdgeUpdate*' -and $fault -ne 'webview') { [pscustomobject]@{ pv = '143.0' } } elseif ($Path -like '*Appx' -and $fault -eq 'policy') { [pscustomobject]@{ AllowAllTrustedApps = 0 } } }
function Invoke-WebRequest { if ($fault -eq 'site') { throw 'The remote server returned an error: (503)' }; [pscustomobject]@{ StatusCode = 200 } }

function New-SelfSignedCertificate($Type, $Subject, $KeyUsage, $FriendlyName, $KeyExportPolicy, $CertStoreLocation, $NotAfter, $TextExtension) {
  if ($fault -eq 'certificate subject') { $Subject = 'CN=Charlie' }
  if ($fault -eq 'certificate') { throw 'Access is denied. 0x80070005' }
  $key = [Security.Cryptography.RSA]::Create(2048)
  $c = [Security.Cryptography.X509Certificates.CertificateRequest]::new($Subject, $key, [Security.Cryptography.HashAlgorithmName]::SHA256, [Security.Cryptography.RSASignaturePadding]::Pkcs1).CreateSelfSigned((Get-Date).AddDays($(if ($fault -eq 'expired') { -10 } else { 0 })), $(if ($fault -eq 'expired') { (Get-Date).AddDays(-1) } else { $NotAfter }))
  New-Item "$CertStoreLocation/$($c.Thumbprint)" -Value $c.Subject -Force | Out-Null
  $c
}
function Export-Certificate($Cert, $FilePath) { [IO.File]::WriteAllBytes($FilePath, $Cert.RawData) }
function Import-Certificate($FilePath, $CertStoreLocation) { if ($fault -eq 'admin') { throw 'Access is denied.' }; New-Item "$CertStoreLocation/$(Get-Thumbprint $FilePath)" -Force | Out-Null }
function Remove-Item {
  [CmdletBinding()] param([Parameter(Position = 0)]$Path, $LiteralPath, [switch]$Recurse, [switch]$Force, [switch]$DeleteKey)
  if ("$Path" -like '*cert/CurrentUser*' -and -not $DeleteKey) { throw 'the key would stay behind' }
  $null = $PSBoundParameters.Remove('DeleteKey')
  Microsoft.PowerShell.Management\Remove-Item @PSBoundParameters
}

function Get-Installed { if (Test-Path app.json) { Get-Content app.json -Raw | ConvertFrom-Json } elseif ($fault -eq 'installed') { [pscustomobject]@{ Version = '0.1.6.0'; PackageFamilyName = 'theirs' } } }
function Get-AppxPackage($Name) { if ($fault -eq 'appx') { throw 'Operation is not supported on this platform. (0x80131539)' }; Get-Installed }
function Remove-AppxPackage { [CmdletBinding()] param([Parameter(ValueFromPipeline)]$Package) process { Microsoft.PowerShell.Management\Remove-Item app.json } }
function Add-AppxPackage($Path, $DependencyPath, [switch]$ForceApplicationShutdown) {
  if (@($DependencyPath).Count -ne 5) { throw 'Deployment failed with HRESULT: 0x80073CF3' }
  & "$env:KIT/signtool.exe" verify /pa $Path | Out-Null
  if ($LASTEXITCODE) { throw 'Deployment failed with HRESULT: 0x800B0100' }
  $was = Get-Installed
  if ($fault -eq $(if ($was) { 'update' } else { 'install' })) { throw 'Deployment failed with HRESULT: 0x80073CF9' }
  $zip = [IO.Compression.ZipFile]::OpenRead($Path); $read = [IO.StreamReader]::new($zip.GetEntry('AppxManifest.xml').Open()); $id = ([xml]$read.ReadToEnd()).Package.Identity; $zip.Dispose()
  if ($was -and [version]$id.Version -le [version]$was.Version) { throw 'Deployment failed with HRESULT: 0x80073D06' }
  $state = "$env:LOCALAPPDATA/Packages/Veyrmarch_test/LocalState"
  if ($was -and $fault -eq 'loses') { Microsoft.PowerShell.Management\Remove-Item $state -Recurse }
  New-Item -ItemType Directory $state -Force | Out-Null
  @{ Version = $id.Version; PackageFamilyName = 'Veyrmarch_test' } | ConvertTo-Json | Set-Content app.json
}
function Start-Process {
  $a = Get-Installed
  @{ report = @{ shell = $a.Version; page = '/?platform=xbox'; verdict = 'SOFTWARE'; drawn = $(if ($fault -eq 'undrawn') { '' } else { '800x600' }) } } | ConvertTo-Json | Set-Content "$env:LOCALAPPDATA/Packages/$($a.PackageFamilyName)/LocalState/renderer.json"
  if ($fault -eq 'altered') { Add-Content ship/INSTALL.txt 'x' }
}
