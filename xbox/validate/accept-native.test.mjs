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

/** Every listed file; one that only says where its data lies has that data beside it. */
const data = (f) => `.godot/${f}.data`, note = (f, to = data(f)) => [f, `[remap]\npath.bptc="res://${to}"\n`];
const FILES = Object.entries(BASELINE.files).flatMap(([d, names]) => names.map((f) => (d ? `${d}/${f}` : f))).filter((f) => !f.startsWith("art/heroes/")).flatMap((f) => (/\.(import|remap)$/.test(f) ? [note(f), data(f)] : [f]));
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
  assert.match(drop("scripts/net/coop.gdc"), /^multiplayer is in it: 1 of 8 .*coop/);
  assert.match(drop("scripts/story/quest_book.gdc"), /^quests and people are in it: 1 of/);
  assert.match(drop("data/people.json"), /^quests and people/);
  assert.match(drop("scripts/main.gdc"), /^everything else of 0.2.24.0/);
  assert.match(drop("scripts/people/person.gdc"), /^everything else of 0.2.24.0/);
  assert.match(files({ game: FILES.map((f) => (f === "scripts/net/net.gdc" ? [f, ""] : f)) }).join(), /^multiplayer is in it/);
  assert.deepEqual(files({ game: FILES.filter((x) => x !== "scripts/main.gdc") }, { ...BASELINE, gone: { ...BASELINE.gone, "scripts/main.gdc": "renamed" } }), []);
});

test("the game file is whole, and nothing in it points at data that is not there", () => {
  assert.match(files({ game: [...FILES, ["scripts/new.gdc", "one thing", md5("another")]] }).join(), /^every file of the game is whole: 1 of \d+ are not: scripts\/new.gdc$/);
  const extra = (...more) => files({ game: [...FILES, ...more] }).join(), said = /^every model, picture and sound has its data: 1 of \d+ have none: art\/x.webp.import$/;
  assert.equal(extra(note("art/x.webp.import"), data("art/x.webp.import")), "");
  assert.match(extra(note("art/x.webp.import")), said);
  assert.match(extra(note("art/x.webp.import"), [data("art/x.webp.import"), ""]), said);
  assert.match(extra(["art/x.webp.import", "[remap]\nvalid=false\n"]), said);
  assert.match(extra(["art/x.webp.import", `path.s3tc="res://${data("art/x.webp.import")}"\npath.bptc="res://.godot/gone.ctex"`], data("art/x.webp.import")), said);
});

test("each of the 61 held recordings is caught, also under another name, until it is released", () => {
  const held = Object.keys(BASELINE.held);
  assert.equal(held.length, 61);
  for (const f of held) assert.ok(BASELINE.held[f], f);
  assert.match(files({ game: [...FILES, ...held.map(imported)] }).join(), /licence is held: 61 of 61/);
  const [one] = held, renamed = ["audio/new_name.oggvorbisstr", "a recording"], base = { ...BASELINE, held: { ...BASELINE.held, [one]: md5("a recording").toString("hex") } };
  assert.match(files({ game: [...FILES, renamed] }, base).join(), /under another name: 1: .* as audio\/new_name/);
  assert.deepEqual(files({ game: [...FILES, imported(one), renamed] }, { ...base, released: { [one]: "Charlie" } }), []);
});

test("sizes and hashes are those of the files", () => {
  const dir = next(), r = record(openNative(dir)), f = r.files["Veyrmarch_0.2.21.0_x64.msix"], data = readFileSync(join(dir, "Veyrmarch_0.2.21.0_x64.msix"));
  assert.equal(f.bytes, data.length); assert.equal(f.md5, md5(data).toString("hex")); assert.match(f.sha256, /^[0-9a-f]{64}$/);
  assert.equal(Object.keys(r.files).length, 3);
});

const saves = new URL("./native-saves/0.2.18.0/", import.meta.url), read = (f) => JSON.parse(readFileSync(new URL(f, saves), "utf8"));
const old = { save: read("saves/slot_1.json"), settings: read("settings.json"), name: "Ash" };
/** What a game that keeps everything answers. */
const answer = () => JSON.parse(JSON.stringify({ path: "user://saves/slot_1.json", saving: true, version: 1, saved: 0, first: old.save, later: old.save, backup: old.save, settings: old.settings, name: "Ash", tall: 1.8,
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

/** What two games say after a good visit: the host has dug four points, the guest two others at home. */
const hill = (n) => ({ n, at: "x".repeat(n) }), world = (fibre) => ({ dig: hill(2), player: { pos: [-1.5, 0.1, 22], progress: { xp: 5, flags: ["cookie"] }, bag: fibre ? [{ def: "mat_fibre", count: fibre }] : [] } });
const visit = (spoil = () => {}) => {
  const both = { error: "", roster: ["Ash", "Bea"], friends: 1, tall: 1.8 }, host = { ...both, asked: ["Bea"], unasked: 0, hill: hill(4) }, guest = { ...both, visiting: true, hill: hill(4), home: world(0), saved: 0, during: world(1), after: world(1) };
  spoil(guest, host);
  return bad(checkTogether(host, guest)).join("\n");
};

test("two games must see each other", () => {
  assert.equal(visit(), "");
  for (const spoil of [(g) => { g.error = "there is no Net"; }, (g) => { g.roster = ["Bea"]; }, (g) => { g.friends = 0; }]) assert.match(visit(spoil), /^two games join each other: the guest: /);
  assert.match(visit((g, h) => { h.friends = 0; }), /^two games join each other: the host: /);
  assert.match(bad(checkTogether({ error: "there is no Net" }, { error: "there is no Net" })).join(), /the host: there is no Net; the guest: there is no Net/);
});

test("a guest is let in, sees the host's hill, and loses nothing of their own", () => {
  assert.match(visit((g, h) => { delete h.asked; }), /^nobody comes in unasked: the host was not asked$/);
  assert.match(visit((g, h) => { h.unasked = 1; }), /^nobody comes in unasked: the guest was in before/);
  for (const spoil of [(g) => { g.tall = 0; }, (g, h) => { h.tall = 0.4; }, (g) => { delete g.tall; }]) assert.match(visit(spoil), /^they can see each other: 0(\.4)? m of a body$/);
  assert.match(visit((g) => { g.hill = hill(2); }), /^both stand on the same hill/);
  assert.match(visit((g) => { g.visiting = false; }), /^both stand on the same hill/);
  assert.match(visit((g) => { g.saved = 1; }), /own world alone: it could not be saved there \(1\)/);
  assert.match(visit((g) => { g.during.dig = hill(4); }), /own world alone: saved there: dig.n was 2, is 4/);
  assert.match(visit((g) => { g.after.dig = hill(4); }), /own world alone: back home: dig.n was 2, is 4/);
  assert.match(visit((g) => { g.during.player.progress.flags = []; }), /saved there: progress.flags.0 was "cookie", is gone/);
  assert.match(visit((g) => { g.after.player.pos = [40, 0, 22]; }), /back home: the place was -1.5,0.1,22, is 40,0,22/);
  assert.equal(visit((g) => { g.after.player.pos = [-1.51, 0, 22.01]; }), "");
  assert.match(visit((g) => { g.during = null; }), /saved there: dig.* is gone/);
  assert.match(visit((g) => { g.after.player.bag = []; }), /^the guest keeps what they gathered there: mat_fibre was 1, is gone$/);
  assert.match(visit((g) => { g.during.player.bag = []; }), /^the guest keeps what they gathered there/);
});

test("the clothes that Charlie holds are caught, on any of the bodies, until they are replaced or released", () => {
  const worn = Object.keys(BASELINE.clothes.files), said = /^none of the clothes that are held: (\d+) of 21 files: .*"Hold those clothes"/, of = (extra, base) => files({ game: [...FILES, ...extra] }, base).join();
  assert.equal(worn.length, 21);
  assert.deepEqual(["aldric", "corin", "edric", "hallam", "isolde"].filter((n) => !worn.includes(`art/heroes/${n}.res`)), []);
  for (const f of worn) assert.equal(said.exec(of([f.endsWith(".res") ? f : imported(f)]))?.[1], "1", f);
  assert.equal(said.exec(of(worn.map((f) => (f.endsWith(".res") ? f : imported(f)))))[1], "21");
  assert.equal(of(["art/heroes/suit_l.res", "art/heroes/aldric_moves.res", "art/people/aldric.res"]), "");
  const base = (more, clothes) => ({ ...BASELINE, ...more, clothes: { ...BASELINE.clothes, files: { ...BASELINE.clothes.files, "art/heroes/aldric.res": md5("the old tunic").toString("hex") }, ...clothes } });
  assert.match(of([["art/people/someone.res", "the old tunic"]], base()), /1 of 21 files: art\/heroes\/aldric.res as art\/people\/someone.res/);
  assert.equal(of([["art/heroes/aldric.res", "the old tunic"]], base({ released: { "art/heroes/aldric.res": "Charlie" } })), "");
  // dressed anew under the old name: refused until it is written down, and never with the old bytes
  const remade = base({}, { remade: { "art/heroes/aldric.res": "three CC0 garments, commit abc" } });
  assert.match(of([["art/heroes/aldric.res", "a new tunic"]], base()), said);
  assert.equal(of([["art/heroes/aldric.res", "a new tunic"]], remade), "");
  assert.match(of([["art/heroes/aldric.res", "the old tunic"]], remade), said);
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
  assert.equal(ask({}, [...jobs, { name: "like a console: a new one", conclusion: "success" }]), "");
  assert.match(ask({}, [...jobs, { name: "like a console: a new one", conclusion: "failure" }]), /not passed: like a console: a new one/);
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
