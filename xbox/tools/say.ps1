# say.mjs for PowerShell 5.1 and 7:   . .\xbox\tools\say.ps1   then   Stop-Check 'name' 'expected' 'found' 'what to do'
function Format-Mark([string]$Text) { $Text.Replace('%', '%25').Replace("`r", '%0D').Replace("`n", '%0A') }
# the empty line first: PowerShell 5.1 starts a new file with a mark that would hide a heading right after it
function Add-Summary([string]$Text) { if ($env:GITHUB_STEP_SUMMARY) { Add-Content -LiteralPath $env:GITHUB_STEP_SUMMARY -Encoding utf8 -Value "`n$Text" } }

function Stop-Check([string]$Check, [string]$Expected, [string]$Actual, [string]$Fix) {
  Write-Host "FAILED CHECK: $Check`n  expected: $Expected`n  found:    $Actual`n  to do:    $Fix"
  if ($env:GITHUB_ACTIONS) { Write-Host "::error title=$((Format-Mark $Check).Replace(':', '%3A').Replace(',', '%2C'))::$(Format-Mark "expected $Expected; found $Actual. $Fix")" }
  $f = '```'
  Add-Summary "### Failed: $Check`n`n**Expected**`n$f`n$Expected`n$f`n**Found**`n$f`n$Actual`n$f`n**To do:** $Fix`n"
  throw "failed check: $Check"
}
function Write-Note([string]$Text) {
  Write-Host "note: $Text"
  if ($env:GITHUB_ACTIONS) { Write-Host "::warning title=Xbox::$(Format-Mark $Text)" }
  Add-Summary "- Note: $Text"
}
