#!/usr/bin/env node
// Fills in the texts of Docs/xbox/godot-next/ for one Godot package (Godot is the primary game, Xbox first) and puts everything that goes to
// Drive with it into a new folder on this computer. It never touches Drive, and it writes nothing unless the package was accepted, and its way back too unless --way-back-later says that it follows.
//   node godot-texts.mjs <package folder> <its record.json> <way back folder> <its record.json> --folder "<name in Drive>" --date "26 December 2026" --licences LICENCES.txt --out <new folder> ["BLANK=words"]...
//   node godot-texts.mjs <package folder> <its record.json> --way-back-later ...the same options: the game goes first, and its texts say that the way back follows.
// The records are what the validation session's accept-native.mjs and way-back.mjs (xbox/validate/) write with --record. What a good package and a
// good way back are is decided there and nowhere else: this only sees to it that the very files it is about go to Drive.
// Both ways also take --friend <text>, the multiplayer sessions' page on playing together, and may take --after <version>: the package that Charlie may have by then.
// With --after the tool asks: "NEW=what is new since it", "TRIED OVER=the version it was updated from on Windows" and, with a way back, "OLDER=the version whose game that is".
// Exit 0 ready. 1 a blank is left: a text with one keeps its DRAFT line. 2 refused, nothing written.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import { fileURLToPath } from "node:url";
import { zipEntry } from "./update-check.mjs";

export const SOURCE = new URL("../../Docs/xbox/godot-next/", import.meta.url);
export const TEXTS = ["1 - INSTALL.txt", "3 - CHARLIE TEST.txt", "4 - REPORT.txt", "CHANGELOG.txt", "KNOWN ISSUES.txt", "ROLLBACK.txt"];
/** A folder of its own for the older game: its number is the higher one, so nobody may take it by mistake. */
export const GOING_BACK = "ONLY FOR GOING BACK";
const hash = (data) => createHash("sha256").update(data).digest("hex");

/** A package that was accepted: its record, its files, and the one that is the game. */
function accepted(dir, record) {
  const said = JSON.parse(readFileSync(record, "utf8")), msix = `Veyrmarch_${said.version}_x64.msix`;
  if (said.answer !== "accepted") throw new Error(`${record} says "${said.answer}", not accepted: nothing goes to Drive`);
  const files = new Map(readdirSync(dir).filter((n) => /\.(msix|cer|appx)$/i.test(n)).sort().map((n) => [n, readFileSync(join(dir, n))]));
  for (const n of new Set([...files.keys(), ...Object.keys(said.files), msix]))
    if (!files.has(n) || said.files[n]?.sha256 !== hash(files.get(n))) throw new Error(`${n} is not the file that was accepted`);
  return { said, files, game: files.get(msix) };
}

/** What the texts depend on. `at(path)` reads a file of the package's commit, `names` are the files in its game file. */
export function facts({ at, names, size }) {
  const menu = [...at("native-godot/scripts/ui/hud.gd").matchAll(/_button\("(Options|Settings)", open/g)].map((m) => m[1]);
  if (menu.length !== 1) throw new Error("cannot tell whether the pause menu says Options or Settings");
  const proto = Number(/^const PROTO := (\d+)/m.exec(at("native-godot/scripts/net/net.gd"))?.[1]);
  if (!proto) throw new Error("no network version in net.gd");
  const screen = at("xbox-native/engine/platform/uwp/display_server_uwp.cpp"), full = screen.includes("Size2i(1920, 1080);"), larger = screen.includes("picture_for(");
  if (full === larger) throw new Error("cannot tell how large the picture is on a console");
  const start = at("xbox-native/host/app.cpp"), older = start.includes("(journal::last.known && !journal::last.ok)"), report = start.includes("went_wrong(journal::last)");
  if (older === report) throw new Error("cannot tell what the next start says after a crash");
  const saves = at("native-godot/scripts/core/save_game.gd");
  return {
    settings: menu[0] === "Settings",
    network: proto > 1,
    1440: larger,
    one: screen.includes("gl_manager"), // a renderer for a console without shader model 6
    people: names.some((n) => n.startsWith("art/heroes/")),
    free: names.some((n) => n.startsWith("audio/free/")),
    down: names.some((n) => n.startsWith("scripts/net/downed.")),
    caves: names.some((n) => n.startsWith("scripts/dig/caves.")),
    pad: names.some((n) => n.startsWith("scripts/input/pad_hold.")),
    told: saves.includes("This journey was mended from its last good copy"),
    saves: saves.includes("could not be opened, and nothing of it is lost"),
    late: at("native-godot/scripts/net/coop.gd").includes("func stand_here("),
    calm: names.some((n) => n.startsWith("scripts/ui/together_page.")) && at("native-godot/scripts/ui/together_page.gd").includes("const CALM :="),
    mixer: at("native-godot/scripts/audio/sound.gd").includes("process_frame.connect(_let_the_mixer_finish)"),
    home: names.some((n) => n.startsWith("scripts/build/home.")),
    loop: names.some((n) => n.startsWith("scripts/story/second_bell.")),
    captions: at("native-godot/scripts/core/settings.gd").includes('"captions": {"page"'),
    report,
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

export function build(args, ask = git) {
  const later = args.includes("--way-back-later");
  args = args.filter((a) => a !== "--way-back-later");
  const option = (name) => { const i = args.indexOf(name), v = i < 0 ? "" : args.splice(i, 2)[1]; if (!v?.trim()) throw new Error(`${name} is missing`); return v; };
  const [folder, date, licences, out] = ["--folder", "--date", "--licences", "--out"].map(option), friend = readFileSync(option("--friend"), "utf8"), after = args.includes("--after") ? option("--after") : "", [from, record] = args, [back, backRecord] = later ? [] : args.slice(2), words = args.slice(later ? 2 : 4);
  if (!record || (!later && !backRecord)) throw new Error("give the package folder and its record, then the folder of the way back and its record");
  if (existsSync(out)) throw new Error(`${out} is there already`);

  const { said, files, game } = accepted(from, record), older = later ? null : accepted(back, backRecord);
  if (older && older.said.over?.msix !== hash(game)) throw new Error(`the way back was accepted for another package than ${said.version}`);

  const engine = readFileSync(licences, "utf8");
  if (!/GODOT ENGINE\s[^]*Permission is hereby granted/.test(engine)) throw new Error(`${licences} is not the licences of the engine`);

  const at = (path) => ask("show", `${said.run.commit}:${path}`);
  const known = { ...facts({ at, names: packNames(zipEntry(game, "Veyrmarch.pck")), size: game.length }), back: !later };
  if (after && !/^0\.2\.\d+\.0$/.test(after)) throw new Error(`--after ${after} is not a version`);
  if (known.settings && !/lets you in/.test(friend)) throw new Error("in this package the host is asked before a friend comes in, and the page on playing together does not say so");
  const values = {
    BEFORE: after ? `${after}, or 0.2.18.0 if you never installed that one` : "0.2.18.0", ...(!after && { NEW: "", "TRIED OVER": "0.2.18.0", OLDER: "0.2.18.0" }),
    VERSION: said.version, RUN: String(said.run.id), BRANCH: said.run.branch, COMMIT: said.run.commit, DATE: date, "DRIVE FOLDER": folder,
    SIZE: game.length.toLocaleString("en-GB"), SHA256: hash(game), CERT_SHA1: said.certificate,
    ...(older && { BACK: older.said.version, "BACK SIZE": older.game.length.toLocaleString("en-GB") }),
  };
  for (const w of words) {
    const [, name, value] = /^([^=]+)=(.*\S.*)$/s.exec(w) ?? [];
    if (!name || Object.hasOwn(values, name)) throw new Error(`"${w}": give BLANK=words, and only for a blank that the package does not answer itself`);
    values[name] = name === "NEW" ? ` ${value.trim()}` : value;
  }
  const texts = TEXTS.filter((n) => older || n !== "ROLLBACK.txt").map((n) => [n, fill(choose(readFileSync(new URL(n, SOURCE), "utf8"), known), values)]);
  const fonts = ask("ls-tree", "-r", "--name-only", "--full-tree", said.run.commit, "native-godot/scripts/ui/fonts").split("\n").filter((f) => /LICENSE[^/]*\.txt$/.test(f));
  const all = new Map([...files, ...[...(older?.files ?? [])].map(([n, data]) => [`${GOING_BACK}/${n}`, data]), ...texts.map(([n, text]) => [n === "ROLLBACK.txt" ? `${GOING_BACK}/${n}` : n, text]),
    ["2 - TWO CONSOLE TEST.txt", `For version ${said.version}. The same version must be on both consoles. Where this differs from "3 - CHARLIE TEST.txt", go by that one. A restart moves start.log to start-1.log: send both. Cookie falls once in each journey: when you change places, his ring stays empty.\n\n${plain(at("native-godot/TOGETHER.md"))}`],
    ["5 - PLAY WITH A FRIEND.txt", friend],
    ["ASSETS.txt", plain(at("native-godot/ASSETS.md"))],
    ["LICENCES.txt", engine + fonts.map((f) => `\n\nFONT: ${basename(f, ".txt").replace("LICENSE-", "")}\n\n${at(f)}`).join("")],
  ]);
  all.set("SHA256SUMS.txt", [...all].sort(([a], [b]) => (a < b ? -1 : 1)).map(([n, data]) => `${hash(data)}  ${n}\n`).join(""));

  mkdirSync(older ? join(out, GOING_BACK) : out, { recursive: true });
  for (const [n, data] of all) writeFileSync(join(out, n), data);
  console.log(`${said.version} from ${said.run.branch}, commit ${said.run.commit}. True of it: ${Object.keys(known).filter((k) => known[k]).join(", ") || "none of the marks"}.\n${all.size} files in ${out}`);
  const left = texts.flatMap(([n, text]) => blanks(text).map((b) => `LEFT in ${n}: ${b}`));
  for (const l of left) console.log(l);
  return left.length ? 1 : 0;
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { process.exitCode = build(process.argv.slice(2)); } catch (e) { console.error(`refused: ${e.message}`); process.exitCode = 2; }
}
