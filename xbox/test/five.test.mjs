// The rehearsal, install and update steps run in Windows PowerShell 5.1, and the dry run has only 7. This reads the scripts with
// PowerShell's own parser and refuses what 5.1 does not have. It cannot show that 5.1 does the rest alike.   node --test xbox/test/*.mjs
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync, readdirSync } from "node:fs";
import { test } from "node:test";

const PWSH = process.env.PWSH || "pwsh";
const able = spawnSync(PWSH, ["-NoProfile", "-Command", "1"]).status === 0;
const skip = !able && !process.env.CI && "no PowerShell here (set PWSH to one)";

// Commands and parameters that 7.4 has and 5.1 has not: from the profile of Windows Server's 5.1 that comes with Microsoft's
// PSScriptAnalyzer 1.24.0, less those that a build script has no use for
const COMMANDS = "ConvertFrom-Markdown Get-Error Get-SecureRandom Get-Uptime Join-String Remove-Alias Show-Markdown Test-Json".split(" ");
const WEB = "HttpVersion,Authentication,SkipCertificateCheck,SslProtocol,Token,ConnectionTimeoutSeconds,OperationTimeoutSeconds,SkipHeaderValidation,MaximumRetryCount,RetryIntervalSec,CustomMethod,NoProxy,Form,Resume,SkipHttpErrorCheck";
const PARAMETERS = Object.fromEntries(`Add-Content:AsByteStream Compress-Archive:PassThru ConvertFrom-Json:AsHashtable,Depth,NoEnumerate ConvertFrom-StringData:Delimiter
  ConvertTo-Csv:QuoteFields,UseQuotes,NoHeader ConvertTo-Json:EnumsAsStrings,AsArray,EscapeHandling Expand-Archive:PassThru Export-Csv:QuoteFields,UseQuotes,NoHeader
  ForEach-Object:Parallel,ThrottleLimit,TimeoutSeconds,AsJob Format-Hex:Count,Offset Get-ChildItem:FollowSymlink Get-Content:AsByteStream Get-Date:UnixTimeSeconds,AsUTC
  Get-PfxCertificate:Password,NoPromptForPassword Get-Random:Shuffle Get-Unique:CaseInsensitive Import-Module:UseWindowsPowerShell Invoke-RestMethod:StatusCodeVariable,${WEB}
  Invoke-WebRequest:${WEB} Join-Path:AdditionalChildPath Measure-Object:StandardDeviation,AllStats Out-String:NoNewline Select-Object:CaseInsensitive,SkipIndex
  Select-String:Culture,Raw,NoEmphasis Set-Content:AsByteStream Sort-Object:Stable,Top,Bottom Split-Path:LeafBase,Extension Start-Job:WorkingDirectory
  Start-Process:Environment Start-Sleep:Duration Tee-Object:Encoding Test-Connection:TargetName,TimeoutSeconds,TcpPort Wait-Process:Any,PassThru Where-Object:Not`.split(/\s+/).map((x) => { const [c, p] = x.split(":"); return [c, p.split(",")]; }));

const READER = String.raw`
$in = [Console]::In.ReadToEnd() | ConvertFrom-Json -AsHashtable
$out = @{}
foreach ($file in $in.scripts.Keys) {
  $tokens = $null; $errors = $null
  $tree = [Management.Automation.Language.Parser]::ParseInput($in.scripts[$file], [ref]$tokens, [ref]$errors)
  $out[$file] = @(
    foreach ($e in $errors) { "line $($e.Extent.StartLineNumber): $($e.Message)" }
    foreach ($a in $tree.FindAll({ $true }, $true)) {
      $why = switch ($a.GetType().Name) {
        TernaryExpressionAst { 'a ? b : c' }
        PipelineChainAst { '&& or ||' }
        PipelineAst { if ($a.Background) { '& at the end' } }
        BinaryExpressionAst { if ("$($a.Operator)" -eq 'QuestionQuestion') { '??' } }
        AssignmentStatementAst { if ("$($a.Operator)" -eq 'QuestionQuestionEquals') { '??=' } }
        ScriptBlockAst { if ($a.CleanBlock) { 'a clean block' } }
        { $_ -in 'MemberExpressionAst', 'InvokeMemberExpressionAst', 'IndexExpressionAst' } { if ($a.NullConditional) { '?. or ?[' } }
        VariableExpressionAst { if ("$($a.VariablePath)" -in 'IsWindows', 'IsLinux', 'IsMacOS', 'IsCoreCLR') { "$a" } }
        CommandAst {
          $name = $a.GetCommandName()
          if ($name) {
            if ($alias = Get-Alias -Name ([WildcardPattern]::Escape($name)) -ErrorAction SilentlyContinue) { $name = $alias.Definition }
            if ($name -in $in.commands) { $name }
            $parts = $a.CommandElements
            for ($i = 1; $i -lt $parts.Count; $i++) {
              if ($parts[$i] -isnot [Management.Automation.Language.CommandParameterAst]) { continue }
              if ($parts[$i].ParameterName -in @($in.parameters[$name])) { "$name -$($parts[$i].ParameterName)" }
              $value = $parts[$i].Argument ?? $parts[$i + 1]
              if ($parts[$i].ParameterName -eq 'Encoding' -and "$value".Trim('"', "'") -in 'utf8NoBOM', 'utf8BOM', 'ansi') { "-Encoding $value" }
            }
          }
        }
      }
      foreach ($w in $why) { "line $($a.Extent.StartLineNumber): $w" }
    }
    # escapes that 5.1 takes for the plain letter
    foreach ($t in $tokens) { if ("$($t.Kind)" -match '^(StringExpandable|HereStringExpandable|Generic)$' -and $t.Text -cmatch '(?<!\x60)(\x60\x60)*\x60(u\{|e)') { "line $($t.Extent.StartLineNumber): an escape for a character code" } }
  )
}
$out | ConvertTo-Json -Depth 4 -Compress
`;
function wrong(scripts) {
  const r = spawnSync(PWSH, ["-NoProfile", "-NonInteractive", "-Command", READER], { input: JSON.stringify({ scripts, commands: COMMANDS, parameters: PARAMETERS }), encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stderr, "");
  return JSON.parse(r.stdout);
}

const PLANTED = {
  "$a = $b ? 1 : 2": /a \? b : c/, "$a = $b ?? 1": /\?\?$/, "$a ??= 1": /\?\?=/, "Get-Item x && Get-Item y": /&& or/, "${a}?.Length": /\?\./, "${a}?[0]": /\?\[/, "Get-Item x &": /& at the end/,
  "function A { clean { 1 } }": /clean block/, "if ($IsWindows) { 1 }": /\$IsWindows/, "1 | Join-String": /Join-String/, "Get-Content x -AsByteStream": /Get-Content -AsByteStream/,
  "gc x -asbytestream": /Get-Content -asbytestream/, "$a | ConvertFrom-Json -AsHashtable": /ConvertFrom-Json -AsHashtable/, "1 | % -Parallel { 1 }": /ForEach-Object -Parallel/,
  "Invoke-WebRequest x -SkipHttpErrorCheck": /Invoke-WebRequest -SkipHttpErrorCheck/, "Set-Content x y -Encoding utf8NoBOM": /-Encoding utf8NoBOM/, 'Set-Content x y -Encoding:"utf8BOM"': /-Encoding "utf8BOM"/,
  'Write-Host "`u{1}"': /escape/, 'Write-Host "a`e[0m"': /escape/, "if (": /^line 1: /,
};
const FINE = "$a = if ($b) { 1 } else { 2 }\n$c = @('?? && ? :')\nGet-Content x -Raw | ConvertFrom-Json\n# $a ?? 1\nSet-Content x \"``u{1} `n\" -Encoding utf8\n1 | ForEach-Object { $_ } | Where-Object Length -NotLike 'x'\n";

test("the scripts use nothing that Windows PowerShell 5.1 does not have", { skip }, () => {
  const dir = new URL("../tools/", import.meta.url), names = readdirSync(dir).filter((f) => f.endsWith(".ps1"));
  assert.ok(names.includes("preflight.ps1") && names.includes("prove.ps1"));
  const got = wrong({ ...Object.fromEntries(names.map((f) => [f, readFileSync(new URL(f, dir), "utf8")])), ...Object.fromEntries(Object.keys(PLANTED).map((s) => [s, s])), fine: FINE });
  for (const f of [...names, "fine"]) assert.deepEqual(got[f], [], f);
  for (const [s, says] of Object.entries(PLANTED)) assert.ok(got[s].some((w) => says.test(w)), `not refused: ${s} (${got[s]})`);
});
test("a 5.1 step of the workflow only starts one of those scripts", () => {
  const steps = readFileSync(new URL("../../.github/workflows/xbox.yml", import.meta.url), "utf8").replace(/\r/g, "").split(/\n(?=      - )/).filter((s) => /^        shell: powershell$/m.test(s));
  assert.equal(steps.length, 4);
  for (const s of steps) assert.match(s, /^        run: \.\\xbox\\tools\\[a-z]+\.ps1( -\w+)*( \w+)?$/m);
});
