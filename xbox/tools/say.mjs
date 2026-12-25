// One form for every failed check: its name, what was expected, what was found, what to do. In the log, as a mark on the run
// and on the run's summary page. say.ps1 is the same for PowerShell.
import { appendFileSync } from "node:fs";

const line = (s) => String(s).replace(/%/g, "%25").replace(/\r/g, "%0D").replace(/\n/g, "%0A");
export const text = ({ check, expected, actual, fix }) => `FAILED CHECK: ${check}\n  expected: ${expected}\n  found:    ${actual}\n  to do:    ${fix}`;
const summary = (md, env) => { if (env.GITHUB_STEP_SUMMARY) appendFileSync(env.GITHUB_STEP_SUMMARY, md + "\n"); };
const block = (s) => "```\n" + String(s).replace(/```/g, "'''") + "\n```";

export function failed(problems, env = process.env, out = console.log) {
  for (const p of problems) {
    out(text(p));
    if (env.GITHUB_ACTIONS) out(`::error title=${line(p.check).replace(/:/g, "%3A").replace(/,/g, "%2C")}::${line(`expected ${p.expected}; found ${p.actual}. ${p.fix}`)}`);
    summary(`### Failed: ${p.check}\n\n**Expected**\n${block(p.expected)}\n**Found**\n${block(p.actual)}\n**To do:** ${p.fix}\n`, env);
  }
}
export function noted(what, env = process.env, out = console.log) {
  out(`note: ${what}`);
  if (env.GITHUB_ACTIONS) out(`::warning title=Build tools::${line(what)}`);
  summary(`- Note: ${what}`, env);
}
