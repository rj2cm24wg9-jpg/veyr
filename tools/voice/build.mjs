/**
 * VOICE-01: writes what the game and the asset gate read about the recordings, from manifest.json: the pack
 * (web/src/voice/pack.gen.ts), who can be heard at all (web/src/voice/recorded.gen.ts) and the register
 * (Docs/audio/VOICE_REGISTER.csv).
 *
 *   node --experimental-strip-types tools/voice/build.mjs            write all three
 *   node --experimental-strip-types tools/voice/build.mjs --check    say what is out of step, and fail if anything is
 *   node --experimental-strip-types tools/voice/build.mjs --prune    first drop the recordings of lines the game no longer has
 */
import { existsSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { record } from "../../web/src/voice/pack.ts";
import { allLines } from "./lines.mjs";
import { CAST, args, at, count, isMain, readManifest, readRetired, recorded, spoiled, writeManifest, writeRetired } from "./shared.mjs";

const PACK = "web/src/voice/pack.gen.ts", HEARD = "web/src/voice/recorded.gen.ts", REGISTER = "Docs/audio/VOICE_REGISTER.csv", PUBLIC = "web/public/", SPOKEN = "audio/voice/";

export function packOf(rows) {
  const by = Map.groupBy(rows, (r) => r.who);
  const body = [...by].map(([who, set]) => `  ${who}: "${set.map((r) => record(r.key, r.seconds, r.version)).join("")}",\n`).join("");
  return `// Written by tools/voice/build.mjs from tools/voice/manifest.json: do not edit.
import type { Pack } from "./pack.ts";

export const PACK: Pack = {${body && `\n${body}`}};
`;
}

/** Apart from the pack, because Settings wants to know it on the title screen and the pack comes later. */
export const heardOf = (rows) => `// Written by tools/voice/build.mjs from tools/voice/manifest.json: do not edit.
/** Has anybody been recorded yet, among the people and among the bosses? A volume with nothing behind it is not offered. */
export const RECORDED = { voice: ${rows.some((r) => r.channel === "voice")}, boss: ${rows.some((r) => r.channel === "boss")} };
`;

/** What the owner has said about the voice it was made with: as cast.json has it today, or as it was when that voice was given up. */
const licenceOf = (r) => (CAST[r.who].voice?.id === r.voice.id ? CAST[r.who].voice.licence : r.licence);
/** The recordings as things stand: a line can move to another quest or hour and keep its own, and what was last said about a voice stays with whatever it recorded. */
export const today = (rows, live = recorded(allLines())) => rows.map((r) => ({ ...r, licence: licenceOf(r), where: live.get(`${r.who}/${r.key}`)?.where ?? r.where }));

const cell = (s) => (/[",\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s);
/** The columns of Docs/art/ASSET_REGISTER.csv: the same gate reads both (web/scripts/check-assets.mjs). */
export function registerOf(rows) {
  const out = rows.flatMap((r) => r.files.map((path) => [
    path, `ElevenLabs ${r.model}, voice "${r.voice.name}" (${r.voice.source}), flow ${r.flow}`, "ElevenLabs Terms of Service (paid plan)", "project owner (ElevenLabs)", r.made,
    `Trimmed, high-passed at 65 Hz, brought to -17 LUFS and encoded as ${path.endsWith(".opus") ? "Opus in Ogg" : "AAC"} by tools/voice/ingest.mjs`, "y",
    `${CAST[r.who].name}: ${r.text}`, "audio", licenceOf(r), "Docs/audio/RIGHTS_ELEVENLABS_VOICE.md", `speech (${PACK})`,
  ]));
  out.unshift(["path", "source_url", "licence", "author", "version_or_date", "modifications", "ai_assisted", "notes", "class", "web_delivery_ok", "rights_evidence", "placement"]);
  return out.map((r) => r.map(cell).join(",") + "\n").join("");
}

const read = (path) => (existsSync(at(path)) ? readFileSync(at(path), "utf8") : "");
/** Everything that does not agree with the manifest, or with what the game says. */
export function outOfStep(rows = readManifest()) {
  const live = recorded(allLines()), files = new Set(rows.flatMap((r) => r.files)), wrong = [];
  if (read(PACK) !== packOf(rows)) wrong.push(`${PACK} is not what the manifest says: run build.mjs`);
  if (read(HEARD) !== heardOf(rows)) wrong.push(`${HEARD} is not what the manifest says: run build.mjs`);
  if (read(REGISTER) !== registerOf(rows)) wrong.push(`${REGISTER} is not what the manifest and cast.json say: run build.mjs`);
  for (const r of rows) if (!live.has(`${r.who}/${r.key}`)) wrong.push(`the game no longer says this (--prune drops it): ${r.who}: ${r.text}`);
  for (const r of rows) for (const f of spoiled(r)) wrong.push(`missing or cut short (take it in again with ingest.mjs): ${PUBLIC}${f}`);
  const dir = at(PUBLIC + SPOKEN);
  const there = existsSync(dir) ? readdirSync(dir, { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => SPOKEN + `${e.parentPath}/${e.name}`.replaceAll("\\", "/").slice(dir.length).replace(/^\//, "")) : [];
  for (const f of there) if (!files.has(f)) wrong.push(`not in the manifest: ${PUBLIC}${f}`);
  return wrong;
}

if (isMain(import.meta.url)) {
  const o = args({ check: { type: "boolean" }, prune: { type: "boolean" } }).values;
  if (!o.check) {
    const live = recorded(allLines());
    let rows = readManifest();
    if (o.prune) {
      const gone = rows.filter((r) => !live.has(`${r.who}/${r.key}`)), retired = readRetired();
      for (const r of gone) retired[`${r.who}/${r.key}`] = r.version;
      if (gone.length) writeRetired(retired);
      for (const r of gone) {
        for (const f of r.files) rmSync(at(PUBLIC + f), { force: true });
        console.log(`dropped  ${r.who}: ${r.text}`);
      }
      rows = rows.filter((r) => !gone.includes(r));
    }
    rows = writeManifest(today(rows, live));
    writeFileSync(at(PACK), packOf(rows));
    writeFileSync(at(HEARD), heardOf(rows));
    writeFileSync(at(REGISTER), registerOf(rows));
    console.log(`${count(rows.length)} recordings, ${count(Math.round(rows.reduce((n, r) => n + r.seconds, 0)))} s, ${count(Math.round(rows.reduce((n, r) => n + r.bytes[0] + r.bytes[1], 0) / 1024))} kB`);
  }
  const wrong = outOfStep();
  for (const w of wrong) console.error(w);
  if (o.check && !wrong.length) console.log("the pack, the register and the files are what the manifest says");
  process.exitCode = wrong.length ? 1 : 0;
}
