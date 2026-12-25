# say.mjs for PowerShell 5.1 and 7:   . .\xbox\tools\say.ps1   then   Stop-Check 'name' 'expected' 'found' 'what to do'
function Stop-Check([string]$Check, [string]$Expected, [string]$Actual, [string]$Fix) {
  function Line($s) { $s.Replace('%', '%25').Replace("`r", '%0D').Replace("`n", '%0A') }
  Write-Host "FAILED CHECK: $Check`n  expected: $Expected`n  found:    $Actual`n  to do:    $Fix"
  if ($env:GITHUB_ACTIONS) { Write-Host "::error title=$((Line $Check).Replace(':', '%3A').Replace(',', '%2C'))::$(Line "expected $Expected; found $Actual. $Fix")" }
  if ($env:GITHUB_STEP_SUMMARY) {
    $f = '```'
    Add-Content -LiteralPath $env:GITHUB_STEP_SUMMARY -Encoding utf8 -Value "### Failed: $Check`n`n**Expected**`n$f`n$Expected`n$f`n**Found**`n$f`n$Actual`n$f`n**To do:** $Fix`n"
  }
  throw "failed check: $Check"
}
