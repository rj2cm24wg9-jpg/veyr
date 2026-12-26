// node --test xbox/validate/accept-native.test.mjs   (needs openssl for the throwaway certificate)
// Every line of the gate is made to fail once here. What the packaged game itself answers is recorded, not played.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { BASELINE, checkFiles, checkRun, checkSave, checkTogether, lostFrom, record } from "./accept-native.mjs";
import { md5, pck, root, ship } from "./native-fixtures.mjs";
import { openNative } from "./validate-native.mjs";

const FILES = Object.entries(BASELINE.files).flatMap(([d, names]) => names.map((f) => (d ? `${d}/${f}` : f)));
const exe = (text = "", machine = 0x8664) => { const b = Buffer.alloc(70); b.write("MZ"); b.writeUInt32LE(64, 60); b.writeUInt16LE(machine, 68); return Buffer.concat([b, Buffer.from(text)]); };
const FIXED = BASELINE.crashFixes.join("\0");
/** A package as the next one should be; the tests spoil one thing each. */
const next = ({ parts = {}, ...o } = {}) => ship({ version: "0.2.21.0", game: FILES, ...o, parts: { "Veyrmarch.exe": exe(), "veyrmarch_engine.dll": exe(FIXED), ...parts } });
const bad = (rs) => rs.filter((r) => !r.ok).map((r) => `${r.name}: ${r.note}`);
const files = (o, base) => bad(checkFiles(openNative(next(o)), base));
const imported = (path) => `.godot/imported/${path.split("/").at(-1)}-${md5(`res://${path}`).toString("hex")}.oggvorbisstr`;

test("a package as the next one should be passes", () => assert.deepEqual(files(), []));

test("the version goes up, and the rejected package stays out under any number", () => {
  for (const version of ["0.2.18.0", "0.2.9.0", "0.1.99.0"]) assert.match(files({ version }).join(), /newer than 0.2.18.0/);
  assert.match(files({ version: "0.2.20.0" }).join(), /not a rejected package or its game: it is 0.2.20.0/);
  const p = openNative(next()), rejected = [{ version: "0.2.20.0", why: "old", pck: record(p).inside["Veyrmarch.pck"].sha256 }];
  assert.match(bad(checkFiles(p, { ...BASELINE, rejected })).join(), /rejected package or its game: it is 0.2.20.0: old/);
});

test("entry point, Windows version, machine and engine", () => {
  for (const app of ["", '<Application Id="App" Executable="Veyrmarch.exe" EntryPoint="Other.App"/>', '<Application Id="App" Executable="other.exe" EntryPoint="Veyrmarch.App"/>']) assert.match(files({ app }).join(), /starts the app itself/);
  assert.match(files({ min: "10.0.26100.0" }).join(), /made for the console's Windows/);
  assert.match(files({ parts: { "Veyrmarch.exe": exe("", 0xaa64) } }).join(), /x64: Veyrmarch.exe is not/);
  assert.match(files({ parts: { "veyrmarch_engine.dll": exe() } }).join(), /crash fixes: it never says/);
  const p = openNative(next()), engine = record(p).inside["veyrmarch_engine.dll"].sha256;
  assert.match(bad(checkFiles(p, { ...BASELINE, current: { ...BASELINE.current, engine } })).join(), /it is the engine of 0.2.18.0/);
});

test("a file changed after signing is caught", () => {
  const spoiled = files({ spoil: (f) => ({ ...f, "Veyrmarch.pck": pck([...FILES, "scripts/extra.gdc"]) }) }).join("\n");
  assert.match(spoiled, /block map: Veyrmarch.pck/); assert.match(spoiled, /signature: the packed files/);
  assert.match(files({ unsigned: true }).join(), /not signed/);
  assert.match(files({ depParts: { "vcruntime140_app.dll": "ZM" } }).join(), /dependency is whole: vcruntime140_app.dll/);
});

test("multiplayer, quests and the rest must be there, and not as empty files", () => {
  const drop = (f) => files({ game: FILES.filter((x) => x !== f) }).join();
  assert.match(drop("scripts/net/coop.gdc"), /^multiplayer is in it: 1 of 7 .*coop/);
  assert.match(drop("scripts/story/quest_book.gdc"), /^quests and people are in it: 1 of/);
  assert.match(drop("data/people.json"), /^quests and people/);
  assert.match(drop("scripts/main.gdc"), /^everything else of 0.2.18.0/);
  assert.match(files({ game: FILES.map((f) => (f === "scripts/net/net.gdc" ? [f, 0] : f)) }).join(), /^multiplayer is in it/);
  assert.deepEqual(files({ game: FILES.filter((x) => x !== "scripts/main.gdc") }, { ...BASELINE, gone: { "scripts/main.gdc": "renamed" } }), []);
});

test("each of the 61 held recordings is caught, also under another name, until it is released", () => {
  const held = Object.keys(BASELINE.held);
  assert.equal(held.length, 61);
  for (const f of held) assert.ok(BASELINE.held[f], f);
  assert.match(files({ game: [...FILES, ...held.map(imported)] }).join(), /licence is held: 61 of 61/);
  const [one] = held, renamed = ["audio/new_name.oggvorbisstr", 9, BASELINE.held[one]];
  assert.match(files({ game: [...FILES, renamed] }).join(), /under another name: 1: .* as audio\/new_name/);
  assert.deepEqual(files({ game: [...FILES, imported(one), renamed] }, { ...BASELINE, released: { [one]: "Charlie" } }), []);
});

test("sizes and hashes are those of the files", () => {
  const dir = next(), r = record(openNative(dir)), f = r.files["Veyrmarch_0.2.21.0_x64.msix"], data = readFileSync(join(dir, "Veyrmarch_0.2.21.0_x64.msix"));
  assert.equal(f.bytes, data.length); assert.equal(f.md5, md5(data).toString("hex")); assert.match(f.sha256, /^[0-9a-f]{64}$/);
  assert.equal(Object.keys(r.files).length, 3);
});

const saves = new URL("./native-saves/0.2.18.0/", import.meta.url), read = (f) => JSON.parse(readFileSync(new URL(f, saves), "utf8"));
const old = { save: read("saves/slot_1.json"), settings: read("settings.json"), name: "Ash" };
/** What a game that keeps everything answers. */
const answer = () => JSON.parse(JSON.stringify({ path: "user://saves/slot_1.json", saving: true, version: 1, saved: 0, first: old.save, later: old.save, backup: old.save, settings: old.settings, name: "Ash",
  newer: { read: {}, refused: true, same: true }, damaged: { read: { kept: true }, written: true, copy: { kept: true } }, ...BASELINE.knows }));
const save = (spoil) => { const r = answer(); spoil(r); return bad(checkSave(r, old)).join("\n"); };

test("a journey that keeps everything passes, also with more in it or with owed things paid out", () => {
  assert.equal(save(() => {}), "");
  assert.equal(save((r) => { r.first.player.progress.new_thing = 1; r.first.player.bag.push({ def: "x", count: 1 }); r.items = [...r.items, "x"]; }), "");
  assert.equal(save((r) => { r.later.player.progress.owed = {}; r.later.player.bag.find((s) => s.def === "cons_bandage").count += 2; }), "");
});

test("anything of an old journey that is lost is named", () => {
  for (const k of Object.keys(old.save.player.progress)) assert.match(save((r) => delete r.first.player.progress[k]), new RegExp(`journey is kept: player.progress.${k}`));
  assert.match(save((r) => delete r.later.player.progress.quests.q_mara), /after playing on: player.progress.quests.q_mara/);
  assert.match(save((r) => { r.later.player.progress.owed = {}; }), /after playing on: player.owned.cons_bandage/);
  assert.match(save((r) => r.first.player.bag.shift()), /journey is kept: player.bag/);
  assert.match(save((r) => r.first.player.bag.pop()), /journey is kept: player.bag.6 is gone/);
  assert.match(save((r) => { r.first.dig.at = ""; }), /journey is kept: dig.at/);
  assert.match(save((r) => { r.saved = 1; }), /could not be saved/);
  assert.match(save((r) => { r.later = null; }), /after playing on/);
});

test("the other save safeguards", () => {
  assert.match(save((r) => { r.path = "user://journeys/slot_1.json"; }), /same place: it looks in/);
  assert.match(save((r) => { r.saving = false; }), /saving is off/);
  assert.match(save((r) => { r.version = null; }), /save version null/);
  assert.match(save((r) => { r.backup = null; }), /kept as a copy/);
  for (const spoil of [(n) => { n.read = { player: {} }; }, (n) => { n.refused = false; }, (n) => { n.same = false; }]) assert.match(save((r) => spoil(r.newer)), /newer game is left alone/);
  for (const spoil of [(d) => { d.read = {}; }, (d) => { d.written = false; }, (d) => { d.copy = null; }]) assert.match(save((r) => spoil(r.damaged)), /damaged save/);
  assert.match(save((r) => { r.settings.values.vol_music = 80; }), /settings and name are kept: vol_music was 35, is 80/);
  assert.match(save((r) => { r.name = "Wanderer"; }), /the name is Wanderer/);
  for (const kind of Object.keys(BASELINE.knows)) assert.match(save((r) => { r[kind] = r[kind].slice(1); }), new RegExp(`is known: ${kind} `));
  const up = answer(); up.version = 2;
  assert.match(checkSave(up, old).find((r) => r.info).note, /0.2.18.0 will refuse these saves/);
});

test("two games must see each other", () => {
  const good = { error: "", roster: ["Ash", "Bea"], friends: 1 };
  assert.deepEqual(bad(checkTogether(good, good)), []);
  for (const r of [{ error: "there is no Net" }, { ...good, roster: ["Bea"] }, { ...good, friends: 0 }]) assert.match(bad(checkTogether(good, r)).join(), /the guest: /);
});

test("the CI run is Lane 6's, holds both halves, and passed every job", () => {
  const run = { path: ".github/workflows/xbox-native.yml", head_branch: BASELINE.branch, head_sha: "abc", run_number: 21, conclusion: "success" };
  const jobs = BASELINE.jobs.map((name) => ({ name, conclusion: "success" })), holds = Object.fromEntries(Object.keys(BASELINE.commits).map((c) => [c, true]));
  const ask = (r = {}, j = jobs, h = holds, v = "0.2.21.0") => bad(checkRun({ ...run, ...r }, j, h, v)).join("\n");
  assert.equal(ask(), "");
  assert.match(ask({ path: ".github/workflows/other.yml" }), /Lane 6's own run: it is/);
  assert.match(ask({ head_branch: "claude/sleepy-gates-05ck02" }), /it is from claude\/sleepy/);
  assert.match(ask({ run_number: 22 }), /is not run 22/);
  assert.match(ask({ conclusion: "failure" }), /ended as failure/);
  for (const [c, what] of Object.entries(BASELINE.commits)) assert.match(ask({}, jobs, { ...holds, [c]: false }), new RegExp(`without ${what}`));
  for (const name of BASELINE.jobs) assert.match(ask({}, jobs.filter((j) => j.name !== name)), new RegExp(`not passed: ${name}`));
  assert.match(ask({}, jobs.map((j) => (j.name.endsWith("plays") ? { ...j, conclusion: "skipped" } : j))), /not passed: like a console: plays/);
});

test("lostFrom says where", () => {
  assert.equal(lostFrom({ a: [1, 2] }, { a: [1, 2, 3], b: 1 }), "");
  assert.equal(lostFrom({ a: [1, 2] }, { a: [2, 1] }), "a.0 was 1, is 2");
  assert.equal(lostFrom({ a: { b: 1 } }, {}), "a is gone");
});

test("without the CI run and Godot the answer is never accepted", () => {
  const run = (...a) => spawnSync(process.execPath, [fileURLToPath(new URL("./accept-native.mjs", import.meta.url)), ...a], { encoding: "utf8" });
  const good = run(next());
  assert.equal(good.status, 2); assert.match(good.stdout, /NOT DECIDED: run it again with --run and --godot/); assert.doesNotMatch(good.stdout, /ACCEPTED/);
  for (const args of [[], [join(root, "nowhere")], [next(), "--run"], [next(), "--run", "x"], [next({ version: "0.2.18.0" })], [next(), "--run", "1", "--godot", "x"]]) {
    const r = run(...args);
    assert.equal(r.status, 1, args.join(" ")); assert.match(r.stdout, /REFUSED/); assert.equal(r.stderr, "");
  }
});
