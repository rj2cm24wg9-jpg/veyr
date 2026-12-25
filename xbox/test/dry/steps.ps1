# One PowerShell for a whole dry run: each line on its input runs step.ps1 as GitHub would, after reading GITHUB_ENV.
. "$PSScriptRoot/windows.ps1"
while ($null -ne ($line = [Console]::In.ReadLine())) {
  $env:STEPS = $line
  foreach ($l in Get-Content -LiteralPath $env:GITHUB_ENV) { if ($l) { $k, $v = $l -split '=', 2; Set-Item "env:$k" $v } }
  $global:LASTEXITCODE = 0
  $code = 0
  try { & ./step.ps1 | Out-Host; $code = $global:LASTEXITCODE } catch { Write-Host "$_"; $code = 1 }
  [Console]::Out.WriteLine("`u{1}$code")
}
