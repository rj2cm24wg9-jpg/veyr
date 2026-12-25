/**
 * VOICE-01: what every tool here needs: where things are, who speaks, what has been recorded, and what a recording is
 * made from. How it all fits together is in README.md.
 */
import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync, realpathSync, statSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { lineKey, plain } from "../../web/src/voice/key.ts";

/** a path from the repository root, wherever the tool is run from */
export const at = (path) => fileURLToPath(new URL(`../../${path}`, import.meta.url));
const json = (path) => JSON.parse(readFileSync(at(path), "utf8"));

export const MODEL = "eleven_v4";

/** Who speaks, by speaker id. */
export const CAST = json("tools/voice/cast.json");

/** Everything recorded. A recording is one line of the file, so two branches that both record can be merged. */
export const readManifest = () => json("tools/voice/manifest.json");
export function writeManifest(rows) {
  const by = (r) => `${r.who}/${r.key}`;
  const sorted = [...rows].sort((a, b) => (by(a) < by(b) ? -1 : 1));
  writeFileSync(at("tools/voice/manifest.json"), sorted.length ? `[\n${sorted.map((r) => JSON.stringify(r)).join(",\n")}\n]\n` : "[]\n");
  return sorted;
}
export const recorded = (rows) => new Map(rows.map((r) => [`${r.who}/${r.key}`, r]));
/** The files of a recording that are missing, or not the size they were made: a copy that was cut short is silence in the game. */
export const spoiled = (row) => row.files.filter((f, i) => statSync(at(`web/public/${f}`), { throwIfNoEntry: false })?.size !== row.bytes[i]);

/** Lines that were dropped, and the last number a recording of theirs had: should one come back, its next take goes on from there. */
export const readRetired = () => json("tools/voice/retired.json");
export function writeRetired(all) {
  const sorted = Object.keys(all).sort().map((k) => `  ${JSON.stringify(k)}: ${all[k]}`);
  writeFileSync(at("tools/voice/retired.json"), sorted.length ? `{\n${sorted.join(",\n")}\n}\n` : "{}\n");
}

/** How lines are to be said, one file a person: speaker id -> the line as shown -> the same line, directed. */
export function readDelivery() {
  const dir = at("tools/voice/delivery/");
  return Object.fromEntries(readdirSync(dir).filter((f) => f.endsWith(".json")).sort().map((f) => [f.slice(0, -5), JSON.parse(readFileSync(dir + f, "utf8"))]));
}
const directed = new Map(Object.entries(readDelivery()).flatMap(([who, lines]) => Object.entries(lines).map(([text, how]) => [`${who}/${lineKey(who, text)}`, how])));

/** What the voice is given: the line as directed, or else as written, behind the accent direction if this person has one. */
export const promptOf = (who, text) => plain(`${CAST[who].tag} ${directed.get(`${who}/${lineKey(who, text)}`) ?? text}`);

/** The mark of everything a take is made from: other words, direction, voice, model or settings are another recording. */
export const hashOf = ({ text, prompt, voice_id, model, settings }) =>
  createHash("sha256").update(JSON.stringify([plain(text), prompt, voice_id, model, settings.stability, settings.similarity])).digest("hex").slice(0, 16);

/** The options of every tool that picks lines, and the lines they pick. `own` leaves out what several people say word for word. */
export const PICK = { who: { type: "string" }, place: { type: "string" }, own: { type: "boolean" } };
export const picks = (o) => (l) => (!o.who || o.who === l.who) && (!o.place || o.place === l.place) && (!o.own || l.own);

/** Was this file the one that was started? By whatever path: through a link it is the same file. */
export const isMain = (url) => existsSync(process.argv[1] ?? "") && fileURLToPath(url) === realpathSync(process.argv[1]);
export function args(options, allowPositionals = false) {
  try {
    return parseArgs({ options, allowPositionals });
  } catch (e) {
    return stop(e.message);
  }
}
/** Something only a person can put right: say what, and do nothing. */
export function stop(message) {
  console.error(message);
  process.exit(1);
}

export const count = (n) => n.toLocaleString("en-GB");
/** Rows of text in columns; the ones numbered in `right` are numbers. */
export function table(rows, right) {
  const wide = rows[0].map((_, i) => Math.max(...rows.map((r) => r[i].length)));
  for (const r of rows) console.log(r.map((c, i) => (right.includes(i) ? c.padStart(wide[i]) : c.padEnd(wide[i]))).join("  ").trimEnd());
}
