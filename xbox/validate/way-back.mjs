#!/usr/bin/env node
// Decides whether the way back may go to Drive beside a package that accept-native.mjs accepted (the Godot game, the primary one;
// Xbox first). The way back is the game of 0.2.18.0, or of an accepted package that
// Charlie may have since (`back` in native-baseline.json), under a number just above the accepted one's: so it goes over it, and the journey
// stays. The pipeline makes it: workflow xbox-two-consoles, artifact "rollback". This only reads.
//   node xbox/validate/way-back.mjs <new folder> --run <id of that run> --over <folder of the accepted package>
//        --accepted <its record.json> --godot <Godot 4.8 for this computer> [--record <file.json>]
// Exit: 0 accepted, 1 refused, 2 not decided, because something above was left out.
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import zlib from "node:zlib";
import { aside, BASELINE, download, few, gh, hash, left, lostFrom, lostSettings, notAllowed, options, probe, record, sameGodot, say, seed, show, showFiles, startsThere, without } from "./accept-native.mjs";
import { checkNative, openNative } from "./validate-native.mjs";
import { nodeProblem, plain } from "./validate-package.mjs";

/** Its files: the older game, and round it what the accepted package has, under the next number and signed. */
export function checkBack(p, accepted, { base = BASELINE, now = new Date() } = {}) {
  const out = checkNative(p, { presets: notAllowed(base), now });
  const is = p.app.identity.Version, over = accepted.app.identity.Version, [a, b, c, d] = over.split(".").map(Number);
  out.push(say("its number is just above the accepted one's", is !== `${a}.${b}.${c}.${d + 1}` && `it is ${is}, and ${over} was accepted`, `${is} goes over ${over}`));
  const from = [base.current, ...(base.back ?? [])].filter((g) => g.version !== over), was = from.find((g) => g.pck === hash(p.get("Veyrmarch.pck") ?? "")) ?? base.current;
  const older = { "Veyrmarch.exe": was.app, "veyrmarch_engine.dll": was.engine, "Veyrmarch.pck": was.pck };
  const not = Object.keys(older).filter((f) => hash(p.get(f) ?? "") !== older[f]);
  out.push(say(`it is the game of ${was.version}, to the byte`, not.length && `not ${not.join(", ")}`));
  out.push(startsThere(p.get("veyrmarch_engine.dll") ?? "", base));
  // the block map, the signature and what belongs to them are its own; the manifest may differ in the number only
  const rest = (q) => new Map(q.entries.filter((e) => !(e.name in older) && !/^Appx(BlockMap|Signature|Metadata)|^\[Content_Types\]/.test(e.name))
    .map((e) => [e.name, hash(e.name === "AppxManifest.xml" ? e.data().toString("utf8").replace(/(<Identity\b[^>]*\bVersion=")[\d.]+/, "$1") : e.data())]));
  const mine = rest(p), theirs = rest(accepted), other = [...new Set([...mine.keys(), ...theirs.keys()])].filter((n) => mine.get(n) !== theirs.get(n));
  out.push(say("the rest is the accepted package's", few(other), `${mine.size} files`));
  out.push(say("the same dependency", hash(p.dep.data) !== hash(accepted.dep.data) && "another file than the accepted package's"));
  return out;
}

/** The pipeline's run: it installs the accepted package over the older one on Windows, then this one over that, and looks at the journey each time.
 *  `tried`: its own list of the files it tried; `msix`: the SHA-256 of the accepted package. A build that is run again keeps its number. */
export function checkBackRun(run, jobs, tried, msix) {
  const job = "update and way back", end = jobs.find((j) => j.name === job)?.conclusion, it = tried.split("\n").find((l) => /\.msix\s*$/.test(l));
  return [
    say("made by the two-console workflow", run.path !== ".github/workflows/xbox-two-consoles.yml" && `it is ${run.path}`, `run ${run.run_number}`),
    say("it tried the accepted package", it?.split(/\s/)[0] !== msix && (it ? `it tried ${it}` : "it does not say what it tried")),
    say("it went both ways on Windows", end !== "success" && `"${job}" ended as ${end ?? "nothing"}`, "not on a console"),
  ];
}

/** Every place where `b` does not hold what `a` holds. */
const changed = (a, b, path = "") => (a && typeof a === "object" && b && typeof b === "object" ? Object.keys(a).flatMap((k) => changed(a[k], b[k], path ? `${path}.${k}` : k)) : Object.is(a, b) ? [] : [path]);

/** `was`: a journey of the older game. `newer`: what the accepted game made of it. `opened`: what the older game made of that. */
export function checkJourney(was, newer, opened) {
  const out = [say("the journey comes back whole", lostFrom(without(was, "version"), opened), "place, bag, quests, marks, kills, owed things, digging")], forgets = changed(newer, opened);
  if (opened && forgets.length) out.push(aside("what only the newer game knew is forgotten", few(forgets, 12)));
  return out;
}

/** The accepted game opens an old journey and saves it, then the older game opens what lies there. */
async function playBoth(accepted, p, godot) {
  const work = mkdtempSync(join(tmpdir(), "veyr-back-")), home = join(work, "home");
  try {
    mkdirSync(home);
    const old = seed(home), said = [];
    for (const [i, q] of [accepted, p].entries()) {
      sameGodot(q, godot);
      const pck = join(work, `${i}.pck`);
      writeFileSync(pck, q.get("Veyrmarch.pck"));
      said.push(await probe(godot, pck, home, { VEYR_PROBE: "keep" }));
    }
    return [...checkJourney(old.save, said[0].first, said[1].first), say("settings, moved buttons and name come back", lostSettings(said[1], old))];
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
}

async function main(args) {
  const [id, over, accepted, godot, keep] = options(args, "--run", "--over", "--accepted", "--godot", "--record");
  if (args.length !== 1 || args[0].startsWith("--") || !over || (id && !/^\d+$/.test(id))) throw new Error("use: way-back.mjs <new folder> --run <id> --over <folder of the accepted package> --accepted <its record.json> --godot <Godot 4.8> [--record <file.json>]");
  if (id) download(id, args[0], "rollback");
  const p = openNative(args[0]), to = openNative(over), kept = record(p), msix = hash(to.game.data), not = [];
  let failed = 0;
  showFiles(kept);
  console.log(`-- over ${to.app.identity.Version}, SHA-256 ${msix}`);
  if (accepted) {
    const said = JSON.parse(readFileSync(accepted, "utf8"));
    failed += show([say("that one was accepted", said.answer !== "accepted" ? `its record says: ${said.answer}` : said.files?.[to.game.file]?.sha256 !== msix && "its record is about another file")]);
  } else { not.push("--accepted"); console.log("SKIP no --accepted: nobody says that the package it goes over is a good one"); }
  console.log("-- its files");
  failed += show(checkBack(p, to));
  console.log("-- where it was made");
  if (id) failed += show(checkBackRun(JSON.parse(gh(`actions/runs/${id}`)), JSON.parse(gh(`actions/runs/${id}/jobs?per_page=100`)).jobs, left(id, "ship").find((e) => e.name === "SHA256SUMS.txt")?.data().toString("utf8") ?? "", msix)); else { not.push("--run"); console.log("SKIP no --run: nobody says that it was tried on Windows"); }
  console.log("-- the journey, there and back, without a screen");
  if (godot) failed += show(await playBoth(to, p, godot)); else { not.push("--godot"); console.log("SKIP no --godot: no journey was opened"); }
  kept.over = { version: to.app.identity.Version, msix };
  kept.answer = failed ? "refused" : not.length ? "not decided" : "accepted";
  if (keep) writeFileSync(keep, `${JSON.stringify(kept, null, 2)}\n`);
  console.log(failed ? `\nREFUSED: ${failed} failed. Do not upload it.` : not.length ? `\nNOT DECIDED: run it again with ${not.join(" and ")}.`
    : `\nACCEPTED as the way back from ${kept.over.version}, and for nothing else: it is the older game. It has not run on a console.`);
  return failed ? 1 : not.length ? 2 : 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const old = nodeProblem(process.versions.node, zlib.zstdDecompressSync, "22.15");
    if (old) throw new Error(old);
    process.exitCode = await main(process.argv.slice(2));
  } catch (e) {
    console.log(`FAIL ${plain(e.stderr?.toString().trim() || e.message)}\n\nREFUSED: the checks could not be finished. Do not upload it.`);
    process.exitCode = 1;
  }
}
