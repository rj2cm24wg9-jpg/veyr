import { redact, type Run, type Store } from "./log.ts";

/** Facts about the device and the game at this moment; every one is optional because any may be unavailable. */
export type Facts = Record<string, string | number | boolean | null | undefined>;

const clockOf = (run: Run, at: number) => {
  const s = Math.max(0, Math.round((at - run.started) / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

function runLines(run: Run, label: string, running: boolean) {
  const length = clockOf(run, run.alive);
  const how = running ? "running" : run.ended ? "closed normally" : "STOPPED WHILE ON SCREEN";
  const out = [`${label}: ${length}, ${how}${run.stalls ? `, ${run.stalls} stalls (worst ${run.worstStall} ms)` : ""}`];
  if (run.dropped) out.push(`  (${run.dropped} older entries dropped)`);
  // newest first: what matters most is at the top of the screen and inside the code
  for (const e of [...run.entries].reverse()) out.push(`  ${clockOf(run, e.at)} ${e.kind}${e.n > 1 ? ` x${e.n}` : ""}: ${e.msg}`);
  return out;
}

/** These say which app and browser, in version numbers that look like network addresses. */
const VERSIONS = new Set(["shell", "browser"]);

export function reportText(store: Store, facts: Facts): string {
  const lines = ["Veyrmarch diagnostics"];
  for (const [k, v] of Object.entries(facts)) if (v !== undefined && v !== null && v !== "") lines.push(redact(`${k}: ${v}`, { ip: !VERSIONS.has(k) }));
  const runs = runLines(store.now, "This run", true);
  if (store.before) runs.push(...runLines(store.before, "Run before", false));
  return [...lines, ...runs.map((l) => redact(l))].join("\n");
}

/** As much of the report as one code can carry and still be read off a television. Plain ASCII, whole lines. */
export function codeText(report: string, max = 800): string {
  let out = "";
  for (const line of report.split("\n")) {
    const short = line.replace(/[^\x20-\x7e]/g, "?").slice(0, 160);
    if (out.length + short.length + 1 > max) break;
    out += short + "\n";
  }
  return out;
}
