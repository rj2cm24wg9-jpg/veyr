// When the package job fails: which step it was and where to start, on the run's summary page. STEPS is GitHub's own record
// (toJSON(steps)), so a step that was stopped at its time limit or crashed is named too, not only one with a check of its own.
import { appendFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

export const START = {
  what: "xbox/run.json has to say preflight or package.",
  version: "The version would not be above one already handed out, or the manifest is not as version.mjs expects. See Version in xbox/RELEASE.md.",
  tools: "GitHub's machine has other build tools than the last release was made with. Each one is named above.",
  restore: "NuGet could not fetch the packages (nuget.org down: re-run), or they are not the ones in xbox/nuget.json: each one is named above.",
  rehearse: "The version, the install guide or a picture is not right, or packing, checking or signing does not work on this machine as xbox/tools/package.ps1 does it. It was a scrap package: nothing was built.",
  windows: "This machine cannot do the install or update test, or the live game is down. Nothing was built.",
  build: "The first line with 'error' in this step's log is the cause.",
  sign: "The certificate or signtool. No package from this run can be installed.",
  inside: "The package was made but is not what it should be.",
  start: "It did not install, start or open the game on Windows. Look at screen.png in the xbox-start-proof download. If veyrmarch.vercel.app was down, re-run failed jobs.",
  update: "The first install worked; putting an update over it did not. Do not hand this package out: an update on the console could fail or lose saves.",
  whole: "A file changed between signing and uploading.",
  offered: "The upload to GitHub failed. Re-run failed jobs.",
};
export function explain(steps) {
  const bad = Object.entries(steps).find(([, s]) => s.outcome === "failure");
  if (!bad) return "## The package job failed before any of its own steps\n\nGitHub's machine or an action could not start: re-run failed jobs.";
  return `## Stopped at: ${bad[0]}\n\n${START[bad[0]] ?? "See this step's log."}\n\nIf nothing above names an expected and a found value, the step crashed or reached its time limit: its log's last lines say which. Nothing was offered for installing.`;
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const md = explain(JSON.parse(process.env.STEPS || "{}"));
  console.log(md);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, md + "\n");
}
