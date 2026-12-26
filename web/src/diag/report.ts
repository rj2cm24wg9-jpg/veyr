import { redact, type Run, type Store } from "./log.ts";

/** Facts about the device and the game at this moment; every one is optional because any may be unavailable. */
export type Facts = Record<string, string | number | boolean | null | undefined>;

/** Longer than anyone plays in one go: more likely a clock that was changed, or a page left open for days. */
const LONGEST_MS = 24 * 3_600_000;

const clockOf = (run: Run, at: number) => {
  if (at - run.started > LONGEST_MS) return ">24h";
  const s = Math.max(0, Math.round((at - run.started) / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

/** Each run gets its own room, so that a noisy run cannot push the one before it, often the crash, out of sight. */
export const MAX_RUN_CHARS = 4000;
const MAX_FACT = 300;

function runLines(run: Run, label: string, running: boolean, unsaved = false, missing: string[] = []) {
  // at least as long as its latest entry, whatever the clock did when it was written
  const end = Math.max(run.alive, ...run.entries.map((e) => e.at));
  let length = end - run.started > LONGEST_MS ? "over 24 h (or the clock was changed)" : clockOf(run, end);
  if (missing.includes("length") && end - run.started <= LONGEST_MS) length = end > run.started ? `at least ${length}` : "length not known";
  const how = running ? "running" : missing.includes("ending") ? "ending not known" : run.ended ? "closed normally" : "STOPPED WHILE ON SCREEN";
  const out = [`${label}: ${length}, ${how}${run.stalls ? `, ${run.stalls} stalls (worst ${run.worstStall} ms)` : ""}`];
  if (unsaved) out.push("  (not saved on this device: lost if the game restarts)");
  if (missing.length) out.push(`  (stored data damaged, missing: ${missing.join(", ")})`);
  if (run.dropped) out.push(`  (${run.dropped} older entries dropped)`);
  // newest first: what matters most is at the top of the screen and inside the code
  let room = MAX_RUN_CHARS;
  for (let i = run.entries.length - 1; i >= 0; i--) {
    const e = run.entries[i];
    const line = `  ${clockOf(run, e.at)} ${e.kind}${e.n > 1 ? ` x${e.n}` : ""}: ${e.msg}`;
    if ((room -= line.length + 1) < 0) {
      out.push(`  (${i + 1} older entries not shown)`);
      break;
    }
    out.push(line);
  }
  return out;
}

/** These say which app and browser, in version numbers that look like network addresses. */
const VERSIONS = new Set(["shell", "browser"]);

export function reportText(store: Store, facts: Facts): string {
  const lines = ["Veyrmarch diagnostics"];
  for (const [k, v] of Object.entries(facts)) if (v !== undefined && v !== null && v !== "") lines.push(redact(`${k}: ${v}`, { ip: !VERSIONS.has(k) }).replace(/\s+/g, " ").slice(0, MAX_FACT));
  const runs = runLines(store.now, "This run", true, store.unsaved);
  if (store.missing === "all") runs.push("Run before: not known (what was stored is damaged)");
  else if (store.before) runs.push(...runLines(store.before, "Run before", false, false, store.missing));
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
/** The report must open even when something it would describe is broken: that is when it is wanted. */
export function gather(read: () => Facts): Facts {
  try {
    return read();
  } catch (e) {
    return { facts: `could not be read (${(e as Error)?.name}: ${(e as Error)?.message})` };
  }
}
