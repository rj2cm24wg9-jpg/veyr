#!/usr/bin/env node
// Fills in the texts of Docs/xbox/godot-next/ for one Godot package (Godot is the primary game, Xbox first) and puts everything that
// goes to Drive with it into a new folder on this computer. It never touches Drive, and it writes nothing unless the gate accepted the package.
//   node godot-texts.mjs <package folder> <record.json> --back <rollback folder> --folder "<name in Drive>" --date "26 December 2026" --licences LICENCES.txt --out <new folder> ["BLANK=words"]...
// <record.json> is what xbox/validate/accept-native.mjs writes with --record. <rollback folder> is the artifact "rollback" of the build lane's
// run for this package (xbox-two-consoles): it is there only when the update over 0.2.18.0 and the way back went well on Windows.
// Exit 0 ready. 1 a blank is left: a text with one keeps its DRAFT line. 2 refused, nothing written.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import { fileURLToPath } from "node:url";
import { zipEntry } from "./update-check.mjs";

export const SOURCE = new URL("../../Docs/xbox/godot-next/", import.meta.url);
export const TEXTS = ["1 - INSTALL.txt", "3 - CHARLIE TEST.txt", "4 - REPORT.txt", "CHANGELOG.txt", "KNOWN ISSUES.txt", "ROLLBACK.txt"];
/** The way back is the game of 0.2.18.0, to the byte, under the next number: only a higher one goes over the new package and keeps the journey. */
export const GOING_BACK = "ONLY FOR GOING BACK";
const OLD_GAME = {
  "Veyrmarch.exe": "ece3ea4758dfa341161a910bef86bf15430e457f22ecdee30d861168bb47b1b0",
  "veyrmarch_engine.dll": "134951c59da6cc6215b19157809a8dac8ceb4ea4ec206daa83e3c5020b4877cb",
  "Veyrmarch.pck": "54173558e81ee9d15faf2059196bbd2509a445183c1dfe7cee9e7a339e4c5875",
};
const hash = (data) => createHash("sha256").update(data).digest("hex");
const packageIn = (dir) => new Map(readdirSync(dir).filter((n) => /\.(msix|cer|appx)$/i.test(n)).sort().map((n) => [n, readFileSync(join(dir, n))]));

/** What the texts depend on. `at(path)` reads a file of the package's commit, `names` are the files in its game file. */
export function facts({ at, names, size }) {
  const menu = [...at("native-godot/scripts/ui/hud.gd").matchAll(/_button\("(Options|Settings)", open/g)].map((m) => m[1]);
  if (menu.length !== 1) throw new Error("cannot tell whether the pause menu says Options or Settings");
  const proto = Number(/^const PROTO := (\d+)/m.exec(at("native-godot/scripts/net/net.gd"))?.[1]);
  if (!proto) throw new Error("no network version in net.gd");
  const screen = at("xbox-native/engine/platform/uwp/display_server_uwp.cpp"), full = screen.includes("Size2i(1920, 1080);"), larger = screen.includes("picture_for(");
  if (full === larger) throw new Error("cannot tell how large the picture is on a console");
  return {
    settings: menu[0] === "Settings",
    network: proto > 1,
    1440: larger,
    people: names.some((n) => n.startsWith("art/heroes/")),
    free: names.some((n) => n.startsWith("audio/free/")),
    large: size > 125_000_000,
  };
}

/** Keeps a line that begins with [fact] when the fact is true, one with [not fact] when it is not, and takes the mark off. */
export function choose(text, known) {
  const chosen = text.replace(/\r\n/g, "\n").split("\n").flatMap((line) => {
    for (let m; (m = /^\[(not )?([a-z0-9]+)\]/.exec(line)); line = line.slice(m[0].length)) {
      if (typeof known[m[2]] !== "boolean") throw new Error(`no such fact: ${m[0]}`);
      if (known[m[2]] === Boolean(m[1])) return [];
    }
    return [line];
  }).join("\n"), left = new RegExp(`\\[\\s*(not\\s+)?(${Object.keys(known).join("|")})\\s*\\]`, "i").exec(chosen);
  if (left) throw new Error(`the mark ${left[0]} is not at the start of its line`);
  return chosen;
}

export const blanks = (text) => [...new Set(text.match(/\{[^}]+\}/g) ?? [])].sort();

/** The DRAFT line goes only with the last blank. */
export function fill(text, values) {
  const out = text.replace(/\{([^}]+)\}/g, (blank, name) => values[name] ?? blank);
  return blanks(out).length ? out : out.replace(/^DRAFT - NOT A RELEASE\.[^\n]*\n\n/, "");
}

/** The names in a Godot game file. */
export function packNames(b) {
  if (b.toString("latin1", 0, 4) !== "GDPC") throw new Error("Veyrmarch.pck is not a Godot game file");
  if (b.readUInt32LE(20) & 1) throw new Error("the list in Veyrmarch.pck is encrypted");
  const names = [], at = b.readUInt32LE(4) >= 3 ? Number(b.readBigUInt64LE(32)) : 96;
  for (let left = b.readUInt32LE(at), p = at + 4; left > 0; left--) {
    const n = b.readUInt32LE(p);
    names.push(b.toString("utf8", p + 4, p + 4 + n).replace(/\0+$/, "").replace(/^res:\/\//, ""));
    p += 4 + n + 36;
  }
  return names;
}

/** A page of the repository for a phone: without its marks, and without what is only for a computer. */
export const plain = (page) => page.replace(/\r\n/g, "\n").replace(/\n## (Without a console|For whoever changes it)\n[^]*?(?=\n## |$)/g, "")
  .replace(/^\|[\s|:-]*\|\n/gm, "").replace(/^\| *(.*?) *\|$/gm, (_, row) => `- ${row.replace(/ *\| */, ": ")}`)
  .replace(/^#+ +(.*)/gm, (_, title) => title.toUpperCase()).replace(/\*\*|`/g, "").replace(/\*(\S[^*]*)\*/g, "$1");

const git = (...args) => execFileSync("git", args, { cwd: fileURLToPath(SOURCE), encoding: "utf8", maxBuffer: 1 << 26, stdio: ["ignore", "pipe", "pipe"] });

export function build(args, ask = git, oldGame = OLD_GAME) {
  const option = (name) => { const i = args.indexOf(name), v = i < 0 ? "" : args.splice(i, 2)[1]; if (!v) throw new Error(`${name} is missing`); return v; };
  const [back, folder, date, licences, out] = ["--back", "--folder", "--date", "--licences", "--out"].map(option), [from, record, ...words] = args;
  if (!from || !record) throw new Error("give the package folder and the gate's record");
  if (existsSync(out)) throw new Error(`${out} is there already`);

  const said = JSON.parse(readFileSync(record, "utf8")), msix = `Veyrmarch_${said.version}_x64.msix`;
  if (said.answer !== "accepted") throw new Error(`the gate's answer is "${said.answer}", not accepted: nothing goes to Drive`);
  const files = packageIn(from);
  for (const n of new Set([...files.keys(), ...Object.keys(said.files), msix]))
    if (!files.has(n) || said.files[n]?.sha256 !== hash(files.get(n))) throw new Error(`${n} is not the file that the gate accepted`);

  const game = files.get(msix), number = said.version.replace(/\d+$/, (n) => String(Number(n) + 1)), older = packageIn(back), oldMsix = older.get(`Veyrmarch_${number}_x64.msix`);
  const wanted = [...files.keys()].map((n) => n.replace(said.version, number)), manifest = (p) => zipEntry(p, "AppxManifest.xml").toString("utf8");
  if ([...older.keys()].join() !== wanted.join()) throw new Error(`the way back is not ${wanted.join(", ")}`);
  const tried = readFileSync(join(back, "SHA256SUMS.txt"), "utf8").split(/\r?\n/);
  for (const [n, data] of older) if (!tried.includes(`${hash(data)}  ${n}`)) throw new Error(`${n} in the way back is not the file that was tried`);
  for (const [n, sum] of Object.entries(oldGame)) if (hash(zipEntry(oldMsix, n)) !== sum) throw new Error(`${n} in the way back is not 0.2.18.0's`);
  if (manifest(oldMsix) !== manifest(game).replace(`Version="${said.version}"`, `Version="${number}"`)) throw new Error("the way back differs from the accepted package in more than its number and its game");
  for (const [n, data] of files) if (/\.appx$/i.test(n) && hash(older.get(n)) !== hash(data)) throw new Error(`${n} in the way back is not the accepted one`);

  const at = (path) => ask("show", `${said.run.commit}:${path}`);
  const known = facts({ at, names: packNames(zipEntry(game, "Veyrmarch.pck")), size: game.length });
  const values = {
    VERSION: said.version, RUN: String(said.run.id), BRANCH: said.run.branch, COMMIT: said.run.commit, DATE: date, "DRIVE FOLDER": folder,
    SIZE: game.length.toLocaleString("en-GB"), SHA256: hash(game), CERT_SHA1: said.certificate, BACK: number, "BACK SIZE": oldMsix.length.toLocaleString("en-GB"),
  };
  for (const w of words) {
    const [, name, value] = /^([^=]+)=(.*\S.*)$/s.exec(w) ?? [];
    if (!name || Object.hasOwn(values, name)) throw new Error(`"${w}": give BLANK=words, and only for a blank that the package does not answer itself`);
    values[name] = value;
  }
  const texts = TEXTS.map((n) => [n, fill(choose(readFileSync(new URL(n, SOURCE), "utf8"), known), values)]);
  const fonts = ask("ls-tree", "-r", "--name-only", "--full-tree", said.run.commit, "native-godot/scripts/ui/fonts").split("\n").filter((f) => /LICENSE[^/]*\.txt$/.test(f));
  const all = new Map([...files, ...[...older].map(([n, data]) => [`${GOING_BACK}/${n}`, data]), ...texts.map(([n, text]) => [n === "ROLLBACK.txt" ? `${GOING_BACK}/${n}` : n, text]),
    ["2 - TWO CONSOLE TEST.txt", `For version ${said.version}. The same version must be on both consoles. Where this differs from "3 - CHARLIE TEST.txt", go by that one. A restart moves start.log to start-1.log: send both.\n\n${plain(at("native-godot/TOGETHER.md"))}`],
    ["ASSETS.txt", plain(at("native-godot/ASSETS.md"))],
    ["LICENCES.txt", readFileSync(licences, "utf8") + fonts.map((f) => `\n\nFONT: ${basename(f, ".txt").replace("LICENSE-", "")}\n\n${at(f)}`).join("")],
  ]);
  all.set("SHA256SUMS.txt", [...all].sort(([a], [b]) => (a < b ? -1 : 1)).map(([n, data]) => `${hash(data)}  ${n}\n`).join(""));

  mkdirSync(join(out, GOING_BACK), { recursive: true });
  for (const [n, data] of all) writeFileSync(join(out, n), data);
  console.log(`${said.version} from ${said.run.branch}, commit ${said.run.commit}. True of it: ${Object.keys(known).filter((k) => known[k]).join(", ") || "none of the marks"}.\n${all.size} files in ${out}`);
  const left = texts.flatMap(([n, text]) => blanks(text).map((b) => `LEFT in ${n}: ${b}`));
  for (const l of left) console.log(l);
  return left.length ? 1 : 0;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try { process.exitCode = build(process.argv.slice(2)); } catch (e) { console.error(`refused: ${e.message}`); process.exitCode = 2; }
}
