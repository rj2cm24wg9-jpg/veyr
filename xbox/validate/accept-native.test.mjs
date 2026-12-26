// node --test xbox/validate/accept-native.test.mjs   (needs openssl for the throwaway certificate)
// Every line of the gate is made to fail once here. What the packaged game itself answers is recorded, not played.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import zlib from "node:zlib";
import { BASELINE, checkFiles, checkRun, checkSave, checkSource, checkStart, checkTogether, lostFrom, probe, record } from "./accept-native.mjs";
import { md5, pck, root, ship } from "./native-fixtures.mjs";
import { openNative } from "./validate-native.mjs";

/** Every listed file; one that only says where its data lies has that data beside it. */
const data = (f) => `.godot/${f}.data`, note = (f, to = data(f)) => [f, `[remap]\npath.bptc="res://${to}"\n`];
const NAMED = Object.entries(BASELINE.files).filter(([d]) => /^audio\//.test(d)).flatMap(([d, names]) => names.filter((f) => f.endsWith(".ogg.import")).map((f) => `${d}/${f}`.slice(6, -7)));
/** The game's list of sounds: each of 0.2.18.0's with one recording, and the rest of the recordings named as well. */
const sounds = (spoil = () => {}) => {
  const j = { cues: {}, beds: {}, own_beds: {}, music: { themes: {}, tracks: {} } }, left = [...NAMED], take = () => left.pop() ?? NAMED[0];
  for (const id of BASELINE.sounds.cues) j.cues[id] = { layers: [{ files: [[Object.keys(BASELINE.held)[0].slice(6), 1]] }], own: [{ files: [[take(), 1]] }] };
  for (const id of BASELINE.sounds.beds) j.beds[id] = [take(), 1];
  for (const id of BASELINE.sounds.themes) j.music.themes[id] = { base: [take(), 1], fight: null };
  j.music.tracks.more = left;
  spoil(j);
  return ["audio/data/audio.json", JSON.stringify(j)];
};
/** What of the game's settings the console is told by: "xbox" is what the export says it is made for. */
const settings = (features = "xbox") => { const text = Buffer.from(features), pad = Buffer.alloc((4 - (text.length % 4)) % 4), n = (v) => { const b = Buffer.alloc(4); b.writeUInt32LE(v); return b; }; return ["project.binary", Buffer.concat([Buffer.from("ECFG_custom_features"), n(8 + text.length + pad.length), n(4), n(text.length), text, pad, Buffer.from("application/config/name")])]; };
const FILES = Object.entries(BASELINE.files).flatMap(([d, names]) => names.map((f) => (d ? `${d}/${f}` : f))).filter((f) => !f.startsWith("art/heroes/")).flatMap((f) => (/\.(import|remap)$/.test(f) ? [note(f), data(f)] : f === "audio/data/audio.json" ? [sounds()] : f === "project.binary" ? [settings()] : [f]));
const exe = (text = "", machine = 0x8664) => { const b = Buffer.alloc(70); b.write("MZ"); b.writeUInt32LE(64, 60); b.writeUInt16LE(machine, 68); return Buffer.concat([b, Buffer.from(text)]); };
const FIXED = BASELINE.crashFixes.join("\0");
/** A package as the next one should be; the tests spoil one thing each. */
const next = ({ parts = {}, ...o } = {}) => ship({ version: "0.2.21.0", game: FILES, ...o, parts: { "Veyrmarch.exe": exe(), "veyrmarch_engine.dll": exe(FIXED), ...parts } });
const bad = (rs) => rs.filter((r) => !r.ok).map((r) => `${r.name}: ${r.note}`);
const OLDER = "like a console: shader-model-5-1";
const LATEST = new RegExp(`^everything else of ${BASELINE.newest.version} is in it`);
const files = (o, base, newer = true) => bad(checkFiles(openNative(next(o)), { base, newer }));
const imported = (path) => `.godot/imported/${path.split("/").at(-1)}-${md5(`res://${path}`).toString("hex")}.oggvorbisstr`;

test("a package as the next one should be passes", () => assert.deepEqual(files(), []));

test("the version goes up, and the rejected package stays out under any number", () => {
  for (const version of ["0.2.18.0", "0.2.9.0", "0.1.99.0"]) assert.match(files({ version }).join(), /newer than 0.2.18.0/);
  assert.match(files({ version: "0.2.20.0" }).join(), /not a rejected package or its game: it is 0.2.20.0/);
  const p = openNative(next()), rejected = [{ version: "0.2.20.0", why: "old", pck: record(p).inside["Veyrmarch.pck"].sha256 }];
  assert.match(bad(checkFiles(p, { base: { ...BASELINE, rejected } })).join(), /rejected package or its game: it is 0.2.20.0: old/);
});

test("entry point, Windows version, machine and engine", () => {
  for (const app of ["", '<Application Id="App" Executable="Veyrmarch.exe" EntryPoint="Other.App"/>', '<Application Id="App" Executable="other.exe" EntryPoint="Veyrmarch.App"/>']) assert.match(files({ app }).join(), /starts the app itself/);
  assert.match(files({ min: "10.0.26100.0" }).join(), /made for the console's Windows/);
  assert.match(files({ parts: { "Veyrmarch.exe": exe("", 0xaa64) } }).join(), /x64: Veyrmarch.exe is not/);
  assert.match(files({ parts: { "veyrmarch_engine.dll": exe() } }).join(), /crash fixes: it never says/);
  const p = openNative(next()), engine = record(p).inside["veyrmarch_engine.dll"].sha256;
  assert.match(bad(checkFiles(p, { base: { ...BASELINE, current: { ...BASELINE.current, engine } } })).join(), /it is the engine of 0.2.18.0/);
});

test("Charlie's console has shader model 5.1: an engine it refused stays out, and the build must have tried such a card", () => {
  const p = openNative(next()), engine = record(p).inside["veyrmarch_engine.dll"].sha256;
  assert.match(bad(checkFiles(p, { base: { ...BASELINE, refused: { [engine]: "no device" } } })).join(), /not an engine that a console has refused: no device/);
  for (const f of ["libEGL.dll", "libGLESv2.dll", "d3dcompiler_47.dll"]) {
    assert.deepEqual(files({ parts: { [f]: exe() } }), []);
    assert.match(files({ parts: { [f]: exe("", 0xaa64) } }).join(), new RegExp(`x64: ${f} is not`));
  }
  const run = { path: ".github/workflows/xbox-native.yml", head_branch: "main", run_number: 21, conclusion: "success" }, holds = Object.fromEntries(Object.keys(BASELINE.commits).map((c) => [c, true]));
  const ask = (...more) => bad(checkRun(run, [...BASELINE.jobs.map((name) => ({ name, conclusion: "success" })), ...more], holds, "0.2.21.0")).join("\n");
  assert.match(ask(), /shader model 5.1, as Charlie's console has: no job/);
  for (const name of [OLDER, "like a console: shader-model-5.1", "like a console: plays-sm5_1"]) assert.equal(ask({ name, conclusion: "success" }), "");
  assert.match(ask({ name: OLDER, conclusion: "failure" }), /ended as failure/);
});

test("nothing lies in the package beside the app, its engine, its pictures and its game", () => {
  assert.deepEqual(files({ parts: { "Assets/StoreLogo.png": "a picture" } }), []);
  const said = files({ parts: { "audio/the-forgotten-kingdom.ogg": "OggS", "Veyrmarch_old.pck": "GDPC", "d3d12.dll": exe() } }).join("\n");
  assert.equal(said, "nothing else lies in the package: 3 that nobody asked for: audio/the-forgotten-kingdom.ogg, Veyrmarch_old.pck, d3d12.dll");
  for (const f of ["Assets/more/StoreLogo.png", "Assets/run.exe", "Veyrmarch.pck.bak", "scripts/AppxManifest.xml", "readme.txt"]) assert.match(files({ parts: { [f]: "x" } }).join(), /^nothing else lies in the package: 1 that nobody asked for: /, f);
});

test("the game was exported for the Xbox", () => {
  const game = (...x) => files({ game: [...FILES.filter((f) => f[0] !== "project.binary"), ...x] }).join();
  for (const features of ["xbox", "xbox,quick", "quick, xbox"]) assert.equal(game(settings(features)), "", features);
  for (const x of [settings(""), settings("xbox360"), settings("quick"), ["project.binary", "ECFG and nothing about it"]]) assert.match(game(x), /^the game knows that it is on an Xbox: /);
});

test("a file changed after signing is caught", () => {
  const spoiled = files({ spoil: (f) => ({ ...f, "Veyrmarch.pck": pck([...FILES, "scripts/extra.gdc"]) }) }).join("\n");
  assert.match(spoiled, /block map: Veyrmarch.pck/); assert.match(spoiled, /signature: the packed files/);
  assert.match(files({ unsigned: true }).join(), /not signed/);
  assert.match(files({ depParts: { "vcruntime140_app.dll": "ZM" } }).join(), /dependency is whole: vcruntime140_app.dll/);
});

test("multiplayer, quests and the rest must be there, and not as empty files", () => {
  const drop = (f) => files({ game: FILES.filter((x) => x !== f) }).join();
  assert.match(drop("scripts/net/coop.gdc"), /^multiplayer is in it: 1 of \d+ .*coop/);
  assert.match(drop("scripts/story/quest_book.gdc"), /^quests and people are in it: 1 of/);
  assert.match(drop("data/people.json"), /^quests and people/);
  assert.match(drop("scripts/main.gdc"), LATEST);
  assert.match(drop("scripts/people/person.gdc"), LATEST);
  assert.match(files({ game: FILES.map((f) => (f === "scripts/net/net.gdc" ? [f, ""] : f)) }).join(), /^multiplayer is in it/);
  assert.deepEqual(files({ game: FILES.filter((x) => x !== "scripts/main.gdc") }, { ...BASELINE, gone: { ...BASELINE.gone, "scripts/main.gdc": "renamed" } }), []);
});

test("a game without Lane 6's newest work may lack what that brought, and nothing of 0.2.18.0", () => {
  const { added, version } = BASELINE.newest, old = FILES.filter((f) => !added.includes(Array.isArray(f) ? f[0] : f)), ask = (game, newer) => checkFiles(openNative(next({ game })), { newer });
  const older = ask(old, false);
  assert.deepEqual(bad(older), []);
  assert.match(older.find((r) => r.name === `an older game than ${version}`).note, new RegExp(`^${added.length} of its files are not in yet: `));
  assert.match(bad(ask(old, true)).join(), new RegExp(`multiplayer is in it: ${added.filter((f) => f.startsWith("scripts/net/")).length} of .*friend_ring.*everything else of ${version} is in it: ${added.filter((f) => !f.startsWith("scripts/net/")).length} of`));
  for (const f of ["scripts/net/coop.gdc", "scripts/main.gdc", "data/people.json"]) assert.match(bad(ask(old.filter((x) => x !== f), false)).join(), new RegExp(`1 of \\d+ are missing or empty: ${f}`));
  assert.equal(ask(FILES, false).some((r) => r.name.startsWith("an older game")), false);
});

test("the heroes may be missing altogether while their clothes are held, but not in part", () => {
  const all = BASELINE.files["art/heroes"].map((f) => `art/heroes/${f}`), held = Object.keys(BASELINE.clothes.files), kept = all.filter((f) => !held.includes(f.replace(/\.import$/, "")));
  const add = (list) => files({ game: [...FILES, ...list.flatMap((f) => (f.endsWith(".import") ? [note(f), data(f)] : [f]))] }).join();
  assert.equal(all.length - kept.length, 21);
  assert.equal(add(kept), "");
  const suits = kept.filter((f) => !/suit_i\.res$/.test(f));
  assert.equal(kept.length - suits.length, 1);
  assert.match(add(suits), new RegExp(`^everything else of ${BASELINE.newest.version} is in it: 1 of \\d+ are missing or empty: art/heroes/suit_i\\.res$`));
  assert.match(add([kept[0]]), new RegExp(`: ${kept.length - 1} of \\d+ are missing or empty: art/heroes/`));
});

test("a sound, picture or model that no game before had is named", () => {
  const said = (...more) => checkFiles(openNative(next({ game: [...FILES, ...more] })), { newer: true }).find((r) => r.name === "new sounds, pictures or models")?.note ?? "";
  assert.equal(said("scripts/new.gdc", "scripts/new.gd.remap", "scenes/new.tscn.remap", "data/new.json"), "");
  for (const f of ["audio/sfx/new_1.ogg.import", "art/new.glb.import", "art/heroes/new.res", "art/new.webp.import", "scripts/ui/fonts/new.woff2.import"]) assert.match(said(note(f), data(f)), new RegExp(`^1 that ${BASELINE.newest.version} did not have: ${f}\\. Nobody here knows whose`));
});

test("every sound has a recording, which may be another one than before", () => {
  const list = JSON.parse(sounds()[1]), [first] = BASELINE.sounds.cues, was = list.cues[first].own[0].files[0][0], old = `audio/${was}.import`, anew = "audio/free/new.ogg.import";
  const game = (spoil, less = [], more = []) => next({ game: [...FILES.filter((f) => f[0] !== "audio/data/audio.json" && !less.includes(f[0])), sounds(spoil), ...more] });
  const wrong = (...o) => bad(checkFiles(openNative(game(...o)), { newer: true })).join("\n"), swap = (j) => { j.cues[first].own[0].files[0][0] = "free/new.ogg"; };
  const swapped = checkFiles(openNative(game(swap, [old], [note(anew), data(anew)])), { newer: true });
  assert.deepEqual(bad(swapped), []);
  assert.match(swapped.find((r) => r.name === "other recordings than before").note, new RegExp(`^1 of the older ones are out, and its list of sounds has others in their place: ${old}$`));
  const said = (what) => new RegExp(`^every sound has its recording: ${what}`);
  assert.match(wrong(swap, [old]), said(`its list names 1 that are not in it: audio/free/new.ogg; 1 of 164 are silent: ${first}$`));
  assert.match(wrong(() => {}, [old]), /1 of \d+ are missing or empty.*\nevery sound has its recording: its list names 1/);
  for (const spoil of [(j) => { delete j.cues[first]; }, (j) => { j.cues[first].own = []; }, (j) => { delete j.cues[first].own; }]) assert.match(wrong(spoil, [old]), said(`1 of 164 are silent: ${first}$`));
  assert.match(wrong((j) => { delete j.beds.fire; j.music.themes.title.base[0] = "themes/other.ogg"; delete j.music.themes.boe; }), said("its list names 1 that are not in it: audio/themes/other.ogg; 3 of 164 are silent: the loop fire, the theme title, the theme boe$"));
  const [held] = Object.keys(BASELINE.held).filter((f) => f.startsWith("audio/sfx/"));
  assert.equal(wrong((j) => { j.music.tracks.more.push(held.slice(6)); }), ""); // a held recording may be named, and has to be missing
  for (const text of ["", "{", "[]", "null"]) assert.match(bad(checkFiles(openNative(next({ game: [...FILES.filter((f) => f[0] !== "audio/data/audio.json"), ["audio/data/audio.json", text]] })), { newer: true })).join("\n"), /every sound has its recording: 164 of 164 are silent/);
});

test("the game file is whole, and nothing in it points at data that is not there", () => {
  assert.match(files({ game: [...FILES, ["scripts/new.gdc", "one thing", md5("another")]] }).join(), /^every file of the game is whole: 1 of \d+ are not: scripts\/new.gdc$/);
  const extra = (...more) => files({ game: [...FILES, ...more] }).join(), said = /^every model, picture and sound has its data: 1 of \d+ have none: art\/x.webp.import$/;
  assert.equal(extra(note("art/x.webp.import"), data("art/x.webp.import")), "");
  assert.match(extra(note("art/x.webp.import")), said);
  assert.match(extra(note("art/x.webp.import"), [data("art/x.webp.import"), ""]), said);
  assert.match(extra(["art/x.webp.import", "[remap]\nvalid=false\n"]), said);
  assert.match(extra(["art/x.webp.import", `path.s3tc="res://${data("art/x.webp.import")}"\npath.bptc="res://.godot/gone.ctex"`], data("art/x.webp.import")), said);
  // a console's graphics card knows neither of the two kinds that phones have
  const kinds = (...k) => extra(["art/x.webp.import", k.map((x) => `path.${x}="res://.godot/x.${x}.ctex"`).join("\n")], ...k.map((x) => `.godot/x.${x}.ctex`));
  assert.equal(kinds("bptc"), ""); assert.equal(kinds("s3tc", "etc2"), ""); assert.match(kinds("etc2"), said); assert.match(kinds("etc2", "astc"), said);
  // a table of words says no path: what was made of it lies beside it
  const words = ["text/words.csv.import", '[remap]\n\nimporter="csv_translation"\ntype="Translation"\n'], none = /^every model, picture and sound has its data: 1 of \d+ have none: text\/words.csv.import$/;
  assert.equal(extra(words, "text/words.en.translation", "text/words.de.translation"), "");
  assert.match(extra(words, "text/other.en.translation"), none); assert.match(extra(words, "text/words.en.translation", ["text/words.de.translation", ""]), none);
});

test("each of the 61 held recordings is caught, also under another name, until it is released", () => {
  const held = Object.keys(BASELINE.held);
  assert.equal(held.length, 61);
  for (const f of held) assert.ok(BASELINE.held[f], f);
  assert.match(files({ game: [...FILES, ...held.map(imported)] }).join(), /licence is held: 61 of 61/);
  // Godot writes the place of a sound into it, so a recording that was moved is another file: a few of its own bytes tell
  assert.deepEqual(Object.keys(BASELINE.heldBytes), held);
  assert.equal(new Set(Object.values(BASELINE.heldBytes)).size, 61);
  for (const [f, b] of Object.entries(BASELINE.heldBytes)) { assert.match(b, /^[0-9a-f]{64}$/, f); assert.ok(new Set(b.match(/../g)).size > 15, `${f} is told by bytes that others may have too`); }
  const [one, two] = held, inside = (f) => Buffer.concat([Buffer.from("RSRC another name "), Buffer.from(BASELINE.heldBytes[f], "hex"), Buffer.from(" more")]), renamed = ["audio/new_name.oggvorbisstr", inside(one)];
  assert.match(files({ game: [...FILES, renamed] }).join(), /^no held recording under another name: 1: audio\/amb\/amb_crypt\.ogg in audio\/new_name\.oggvorbisstr$/);
  assert.match(files({ game: [...FILES, ["audio/steps.tres", Buffer.concat([inside(one), inside(two)])]] }).join(), /^no held recording under another name: 2: .* in audio\/steps\.tres, .* in audio\/steps\.tres$/);
  const released = (list) => ({ ...BASELINE, released: Object.fromEntries(list.map((f) => [f, "Charlie"])) });
  assert.deepEqual(files({ game: [...FILES, imported(one), renamed] }, released([one])), []);
  assert.match(files({ game: [...FILES, imported(one), renamed] }, released(held.slice(1))).join(), /licence is held: 1 of 1/);
  assert.deepEqual(files({ game: [...FILES, ...held.map(imported)] }, released(held)), []); // the day the last one is released
});

test("a key, a password or a personal address is found wherever it lies, and never printed", () => {
  const abc = "aB3dE6gH9jK2mN5pQ8rS1tU4vW7xY0zA", j = (...parts) => parts.join(""); // put together only here, so that nobody's search for keys rings on this file
  const u32 = (...n) => Buffer.concat(n.map((x) => { const b = Buffer.alloc(4); b.writeUInt32LE(x); return b; }));
  const script = (text, name = "a_name") => { const d = Buffer.concat([u32(1, 1, 0, 0, name.length, ...[...name].map((c) => (c.charCodeAt(0) ^ 0xb6b6b6b6) >>> 0)), Buffer.from(text)]); return Buffer.concat([Buffer.from("GDSC"), u32(101, d.length), zlib.zstdCompressSync(d)]); };
  const scene = (text) => { const d = Buffer.from(`${"x".repeat(5000)} ${text}`), parts = [d.subarray(0, 4096), d.subarray(4096)].map((b) => zlib.zstdCompressSync(b)); return Buffer.concat([Buffer.from("RSCC"), u32(2, 4096, d.length, ...parts.map((b) => b.length)), ...parts]); };
  const found = (name, content) => files({ game: [...FILES, [name, content]] }).join(), engine = (text) => files({ parts: { "veyrmarch_engine.dll": exe(FIXED + text) } }).join();
  const everywhere = { "a service's key": [j("sb_", "secret_", abc), j("sk-", "ant-", abc, abc), j("sk", "_", "0123456789abcdef".repeat(3)), j("ms", "y_", abc), j("gh", "p_", abc, "wXyZ"), j("AK", "IA", "ABCDEFGH12345678")],
    "a signed token": [j("ey", "J", abc, ".ey", "J", abc, ".", abc)], "a private key": [j("-----BEGIN ", "PRIVATE KEY-----\n", abc, abc, abc), j("-----BEGIN RSA ", "PRIVATE KEY-----\\n", abc, abc)],
    "an address with a password": [j("postgres", "://someone:", abc, "@db.example.org/x")], "somebody's home folder": [j("C:\\Us", "ers\\Somebody\\x"), j("/ho", "me/somebody/x")] };
  const written = { "an e-mail address": [j("some.body", "@", "example.com")], "a password": [j('"api', '_key": "', "12345678901", '"'), j('"', 'secret" : "', abc, '"')] };
  for (const [what, all] of Object.entries({ ...everywhere, ...written })) for (const text of all) {
    for (const [name, content] of [["data/new.json", `{ ${text} }`], ["scripts/new.gdc", script(`"${text}"`)], ["scenes/new.scn", scene(text)]]) {
      const said = found(name, content);
      assert.match(said, new RegExp(`no key, password or personal address: ${what} in ${name}`), `${what} in ${name}`);
      assert.ok(!said.includes(text.slice(8, 30)), "the value itself is not printed");
    }
    if (what in everywhere) for (const said of [engine(` ${text} `), engine(Buffer.from(` ${text} `, "utf16le").toString("latin1"))]) assert.match(said, new RegExp(`${what} in veyrmarch_engine.dll`));
  }
  assert.match(found("scripts/new.gdc", script("", j("gh", "p_", abc, "wXyZ"))), /a service's key in scripts\/new.gdc/); // as a name
  assert.match(found("scripts/new.gdc", Buffer.concat([Buffer.from("GDSC"), u32(101, 9), Buffer.from("broken")])), /scripts\/new.gdc cannot be opened/);
  assert.match(found("scripts/new.gdc", "GDEC"), /scripts\/new.gdc cannot be opened/);
  for (const fine of ["/home/runner/work/x", "C:\\Users\\Public\\x", "https://example.com:443/a@b", "sb_secret_", "task_0123456789abcdef", "M19 6h10v13h13v10", '{"secret":"the_door_behind_the_mill"}', '{"secret":"crypt_door_01"}']) assert.equal(found("data/new.json", fine), "", fine);
  assert.equal(found("scripts/ui/fonts/OFL.txt", j("Copyright (c) A Maker (maker", "@", "example.com)")), "");
});

test("sizes and hashes are those of the files", () => {
  const dir = next(), r = record(openNative(dir)), f = r.files["Veyrmarch_0.2.21.0_x64.msix"], data = readFileSync(join(dir, "Veyrmarch_0.2.21.0_x64.msix"));
  assert.equal(f.bytes, data.length); assert.equal(f.md5, md5(data).toString("hex")); assert.match(f.sha256, /^[0-9a-f]{64}$/);
  assert.equal(Object.keys(r.files).length, 3);
});

const saves = new URL("./native-saves/0.2.18.0/", import.meta.url), read = (f) => JSON.parse(readFileSync(new URL(f, saves), "utf8"));
const old = { save: read("saves/slot_1.json"), settings: read("settings.json"), name: "Ash" };
/** What a game that keeps everything answers. */
const answer = () => JSON.parse(JSON.stringify({ path: "user://saves/slot_1.json", saving: true, version: 1, saved: 0, first: old.save, later: old.save, backup: old.save, settings: old.settings, buttons: { ...old.settings.buttons, heal: 101 }, name: "Ash", tall: 1.8,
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
  for (const tall of [0, 0.4, 193.5]) assert.match(save((r) => { r.tall = tall; }), new RegExp(`^the hero can be seen: ${tall} m of a body$`)); // the last one is a body exported in centimetres
  assert.match(save((r) => { r.saving = false; }), /saving is off/);
  assert.match(save((r) => { r.version = null; }), /save version null/);
  assert.match(save((r) => { r.backup = null; }), /kept as a copy/);
  for (const spoil of [(n) => { n.read = { player: {} }; }, (n) => { n.refused = false; }, (n) => { n.same = false; }]) assert.match(save((r) => spoil(r.newer)), /newer game is left alone/);
  for (const spoil of [(d) => { d.read = {}; }, (d) => { d.written = false; }, (d) => { d.copy = null; }]) assert.match(save((r) => spoil(r.damaged)), /damaged save/);
  assert.match(save((r) => { r.settings.values.vol_music = 80; }), /^settings, moved buttons and name are kept: vol_music was 35, is 80$/);
  assert.match(save((r) => { r.buttons.dodge = 1; }), /^settings, moved buttons and name are kept: button.dodge was 2, is 1$/);
  assert.match(save((r) => delete r.buttons), /name are kept: button is gone$/);
  assert.match(save((r) => { r.name = "Wanderer"; }), /the name is Wanderer/);
  for (const kind of Object.keys(BASELINE.knows)) assert.match(save((r) => { r[kind] = r[kind].slice(1); }), new RegExp(`is known: ${kind} `));
  const up = answer(); up.version = 2;
  assert.match(checkSave(up, old).find((r) => r.info).note, /0.2.18.0 will refuse these saves/);
});

test("started by itself the game opens the journey, obeys the controller and is heard", () => {
  const good = { scene: "res://scenes/main.tscn", xp: old.save.player.progress.xp, walked: 6.1, paused: true, resumed: true, driver: "PulseAudio", music: -25.4, air: -20.2, standing: -20.6, steps: -11.3, later: -20.4, ...BASELINE.village };
  const ask = (spoil) => checkStart({ ...good, ...spoil }, old), start = (spoil) => bad(ask(spoil)).join("\n"), told = (spoil) => ask(spoil).filter((r) => r.info).map((r) => r.note).join();
  assert.equal(start(), "");
  assert.match(start({ scene: undefined }), /^started by itself, it opens the old journey: it is in no village/);
  assert.match(start({ xp: 0 }), /^started by itself, .*: the experience was 640, is 0$/);
  for (const walked of [0.4, undefined]) assert.match(start({ walked }), /^the controller moves the hero and opens the menu: the hero went 0(\.4)? m$/);
  assert.match(start({ paused: false }), /the Menu button does nothing/);
  for (const resumed of [false, undefined]) assert.match(start({ resumed }), /^the controller moves the hero and opens the menu: the game stands still when the menu is closed again$/);
  for (const db of [-200, undefined]) assert.match(start({ music: db, air: db }), /^the game is heard: no music, no wind, no fire$/);
  assert.match(start({ music: -85.4 }), /^the game is heard: no music$/); // a thousand times too quiet
  assert.match(start({ air: -200 }), /^the game is heard: no wind, no fire$/);
  assert.match(start({ standing: -200 }), /^the game is heard: the village is silent$/);
  assert.match(start({ steps: -200 }), /^the game is heard: the hero's steps are silent$/);
  for (const later of [-111.2, undefined]) assert.match(start({ later }), /^the game is heard: it falls silent after a while$/);
  assert.match(start({ driver: "Dummy" }), /^the game is heard: its settings choose the sound driver that plays nothing$/);
  // a village with fewer in it may be meant so: it is told and refuses nothing
  assert.equal(told(), "");
  assert.match(told({ foes: 3 }), /^3 foes, there were 6$/);
  assert.match(told({ foes: 0, people: 7 }), /^0 foes, there were 6; 7 people, there were 8$/);
  assert.equal(start({ foes: 0, people: 0 }), "");
});

/** What two games say after a good visit: the host has dug four points, the guest two others at home. */
const hill = (n) => ({ n, at: "x".repeat(n) }), world = (fibre) => ({ dig: hill(2), player: { pos: [-1.5, 0.1, 22], progress: { xp: 5, flags: ["cookie"] }, bag: fibre ? [{ def: "mat_fibre", count: fibre }] : [] } });
const visit = (spoil = () => {}, newer = true) => {
  const both = { error: "", roster: ["Ash", "Bea"], friends: 1, tall: 1.8 }, host = { ...both, asked: ["Bea"], unasked: 0, hill: hill(4) }, guest = { ...both, visiting: true, hill: hill(4), home: world(0), saved: 0, during: world(1), after: world(1) };
  spoil(guest, host);
  return bad(checkTogether(host, guest, newer)).join("\n");
};

test("two games must see each other", () => {
  assert.equal(visit(), "");
  for (const spoil of [(g) => { g.error = "there is no Net"; }, (g) => { g.roster = ["Bea"]; }, (g) => { g.friends = 0; }]) assert.match(visit(spoil), /^two games join each other: the guest: /);
  assert.match(visit((g, h) => { h.friends = 0; }), /^two games join each other: the host: 2 here, 0 seen$/);
  assert.match(visit((g) => { g.friends = 0; g.closed = "No world answered."; }), /^two games join each other: the guest: No world answered\.$/); // the game's own reason
  assert.match(bad(checkTogether({ error: "there is no Net" }, { error: "there is no Net" })).join(), /the host: there is no Net; the guest: there is no Net/);
});

test("a guest is let in, sees the host's hill, and loses nothing of their own", () => {
  assert.match(visit((g, h) => { delete h.asked; }), /^nobody comes in unasked: the host was not asked$/);
  assert.match(visit((g, h) => { h.unasked = 1; }), /^nobody comes in unasked: the guest was in before/);
  // an older game does not ask yet, and says so; one that asks must also wait for the answer
  assert.equal(visit((g, h) => { delete h.asked; }, false), "");
  assert.match(visit((g, h) => { h.unasked = 1; }, false), /^nobody comes in unasked: the guest was in before/);
  for (const spoil of [(g) => { g.tall = 0; }, (g, h) => { h.tall = 0.4; }, (g) => { delete g.tall; }, (g) => { g.tall = 193.5; }, (g, h) => { h.tall = 193.5; }]) assert.match(visit(spoil), /^they can see each other: (0|0\.4|193\.5) m of a body$/);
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
  const worn = Object.keys(BASELINE.clothes.files), said = /^none of the clothes that are held: (\d+) of 21 files: .*"Hold those clothes"/, unmade = { ...BASELINE, clothes: { ...BASELINE.clothes, remade: {} } }, all = (extra, base = unmade) => files({ game: [...FILES, ...extra] }, base), of = (extra, base) => all(extra, base).filter((x) => x.startsWith("none of the clothes")).join();
  assert.equal(worn.length, 21);
  assert.deepEqual(["aldric", "corin", "edric", "hallam", "isolde"].filter((n) => !worn.includes(`art/heroes/${n}.res`)), []);
  for (const f of worn) assert.equal(said.exec(of([f.endsWith(".res") ? f : imported(f)]))?.[1], "1", f);
  assert.equal(said.exec(of(worn.map((f) => (f.endsWith(".res") ? f : imported(f)))))[1], "21");
  const others = BASELINE.files["art/heroes"].map((f) => `art/heroes/${f}`).filter((f) => !worn.includes(f.replace(/\.import$/, ""))).flatMap((f) => (f.endsWith(".import") ? [note(f), data(f)] : [f]));
  assert.deepEqual(all([...others, "art/people/someone.res"]), []);
  // saved again in another folder a body is another file, and still wears the same: its name tells
  assert.match(of(["art/people/aldric.res"]), /1 of 21 files: art\/heroes\/aldric\.res as art\/people\/aldric\.res\. /);
  assert.match(of([note("art/people/corin_base.webp.import"), data("art/people/corin_base.webp.import")]), /1 of 21 files: art\/heroes\/corin_base\.webp as art\/people\/corin_base\.webp\.import\. /);
  const base = (more, clothes) => ({ ...BASELINE, ...more, clothes: { ...BASELINE.clothes, remade: {}, files: { ...BASELINE.clothes.files, "art/heroes/aldric.res": md5("the old tunic").toString("hex") }, ...clothes } });
  assert.match(of([["art/people/someone.res", "the old tunic"]], base()), /1 of 21 files: art\/heroes\/aldric.res as art\/people\/someone.res/);
  assert.deepEqual(all([["art/heroes/aldric.res", "the old tunic"], ...others], base({ released: { "art/heroes/aldric.res": "Charlie" } })), []);
  // dressed anew under the old name: refused until it is written down, and never with the old bytes
  const remade = base({}, { remade: { "art/heroes/aldric.res": "three CC0 garments, commit abc" } });
  assert.match(of([["art/heroes/aldric.res", "a new tunic"]], base()), said);
  assert.deepEqual(all([["art/heroes/aldric.res", "a new tunic"], ...others], remade), []);
  assert.match(of([["art/heroes/aldric.res", "the old tunic"]], remade), said);
  // the characters lane replaced them all on 26 December 2026
  assert.deepEqual(Object.keys(BASELINE.clothes.remade).sort(), worn.toSorted());
  const dressed = all(worn.map((f) => (f.endsWith(".res") ? f : imported(f))), BASELINE);
  assert.deepEqual(dressed.filter((x) => x.startsWith("none of the clothes")), []);
  assert.deepEqual(dressed.filter((x) => x.startsWith("no skin")), []);
  // the skins of Corin and Isolde: out until painted anew, and the old picture stays out after that, wherever it lies
  const skin = (skins, extra) => all(extra, { ...BASELINE, skins: { ...BASELINE.skins, ...skins } }).find((x) => x.startsWith("no skin"));
  assert.match(skin({ remade: {} }, [data("art/people/isolde_base.webp.import")]), /^no skin whose licence nobody has stated: .*isolde_base.*Charlie/);
  assert.match(skin({ files: { "art/heroes/corin_base.webp": [md5("the old skin").toString("hex")] } }, [["art/people/x.ctex", "the old skin"]]), /: art\/people\/x\.ctex\. Charlie/);
  assert.deepEqual(Object.keys(BASELINE.skins.remade), Object.keys(BASELINE.skins.files));
  const page = (credits) => save((r) => { r.credits = credits; }), words = BASELINE.clothes.credit.join(" / ");
  assert.equal(page(words), "");
  assert.match(page(words.replace("The Wayfarer", "")), /^the credits page names the makers of the heroes' clothes: not there: The Wayfarer$/);
  assert.match(page(""), /not there: Model created with Meshy/);
  assert.match(page(`${words} / Tunic: Rehman Polanski`), /it still names those of the clothes that are held$/);
});

test("the game is the one of its commit: nothing left out, nothing from elsewhere, nothing changed", () => {
  const blob = (text) => createHash("sha1").update(`blob ${text.length}\0${text}`).digest("hex"), [held] = Object.keys(BASELINE.held);
  const inside = ["scripts/main.gd", "scenes/main.tscn", "art/x.webp", "art/x.webp.import", "data/people.json", "art/suit.res"];
  const home = ["tests/tests.gd", "tools/make.mjs", "tools/people/people.json", "builds/x.json", "README.md", "art/ASSETS.md", "scripts/main.gd.uid", ".gitignore", "art/.gdignore", "project.godot", "export_presets.cfg", "migration.jsonl", held, `${held}.import`, "art/heroes/aldric.res", "art/heroes/aldric_base.webp.import"];
  const tree = new Map([...inside, ...home].map((f) => [f, blob(f)]));
  const game = ["scripts/main.gdc", note("scripts/main.gd.remap"), note("scenes/main.tscn.remap", ".godot/exported/main.scn"), note("art/x.webp.import"), "data/people.json", "art/suit.res", "project.binary", ".godot/uid_cache.bin", ".godot/exported/main.scn"];
  const said = (g, t = tree, base = BASELINE) => bad([checkSource(openNative(ship({ game: g })), t, base)]).join(), but = (name) => game.filter((x) => [x].flat()[0] !== name);
  assert.equal(said(game), "");
  assert.match(said(but("data/people.json")), /^it is the game of its commit: 1 of its files are not in it: data\/people\.json$/);
  assert.match(said(but("art/x.webp.import")), /: 2 of its files are not in it: art\/x\.webp, art\/x\.webp\.import$/);
  assert.match(said(but("scenes/main.tscn.remap")), /: 1 of its files are not in it: scenes\/main\.tscn$/);
  assert.equal(said(but("data/people.json"), tree, { ...BASELINE, gone: { "data/people.json": "left out on purpose" } }), "");
  assert.match(said([...game, "scripts/other.gdc", "data/old.json"]), /: 2 are not from it: scripts\/other\.gdc, data\/old\.json$/);
  assert.match(said([...but("data/people.json"), ["data/people.json", "older words"]]), /: 1 are not as it has them: data\/people\.json$/);
  assert.match(said(["scripts/other.gdc"]), /6 of its files are not in it: .*; 1 are not from it: scripts\/other\.gdc$/);
  assert.match(said(game, new Map()), /: 6 are not from it/); // GitHub gave no list
});

test("the CI run is the package workflow's, holds both halves, and passed every job", () => {
  const run = { path: ".github/workflows/xbox-native.yml", head_branch: "main", head_sha: "abc", run_number: 21, conclusion: "success" };
  const jobs = [...BASELINE.jobs, OLDER].map((name) => ({ name, conclusion: "success" })), holds = Object.fromEntries(Object.keys(BASELINE.commits).map((c) => [c, true]));
  const ask = (r = {}, j = jobs, h = holds, v = "0.2.21.0") => bad(checkRun({ ...run, ...r }, j, h, v)).join("\n");
  assert.equal(ask(), "");
  assert.match(ask({ path: ".github/workflows/other.yml" }), /built by the package workflow: it is/);
  // which branch the console gets is not decided here: another one is only named
  const note = (head_branch) => checkRun({ ...run, head_branch }, jobs, holds, "0.2.21.0").find((r) => r.info)?.note;
  for (const branch of BASELINE.branches) assert.equal(note(branch), undefined);
  assert.match(note("claude/sleepy-gates-05ck02"), /^claude\/sleepy-gates-05ck02 is neither claude\/sharp-archimedes-g0u5b1 nor main: ask integration prep/);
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

test("a game that says itself what is broken is not let off because it still answered", async () => {
  const dir = mkdtempSync(join(root, "godot-")), ask = (words, n) => { const f = join(dir, `g${n}`); writeFileSync(f, `#!/bin/sh\necho 'PROBE {"fine":1}'\ncat >&2 <<'E'\n${words}\nE\n`, { mode: 0o755 }); return probe(f, "x.pck", dir, { VEYR_PROBE: "keep" }); };
  const own = "ERROR: res://scripts/build/builder.gd does not load: the game goes on without it\n   at: push_error (core/variant/variant_utility.cpp:1024)";
  for (const [i, words] of ["SCRIPT ERROR: Parse Error: x", "SHADER ERROR: Expected expression, found: 'OP_SHIFT_LEFT'.", "ERROR: Failed loading resource: res://art/heroes/suit_i.res.", "ERROR: Resource file not found: res://art/people/edda_coat.webp (expected type: unknown)", own].entries()) await assert.rejects(ask(words, i), (e) => e.message.includes(words.split("\n")[0]));
  // any other error of the engine is told; what is still open when a game ends is no error of the game's
  const ended = "WARNING: 24 ObjectDB instances were leaked at exit (run with `--verbose` for details).\nERROR: 12 resources still in use at exit (run with --verbose for details).\n   at: clear (core/io/resource.cpp:822)";
  assert.deepEqual(await ask(`WARNING: nothing much\n${ended}`, 8), { fine: 1, errors: [] });
  assert.deepEqual(await ask('ERROR: Condition "status < 0" is true.\n   at: init (x.cpp:1)\nERROR: Condition "status < 0" is true.', 9), { fine: 1, errors: ['ERROR: Condition "status < 0" is true.'] });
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
