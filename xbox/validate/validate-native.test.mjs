// node --test xbox/validate/validate-native.test.mjs   (needs openssl for the throwaway certificate)
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { CAPS, md5, other, root, SCRIPTS, ship } from "./native-fixtures.mjs";
import { checkNative, openNative } from "./validate-native.mjs";

const failures = (dir, options = {}) => checkNative(openNative(dir), { ...options, over: options.over && openNative(options.over) }).filter((r) => !r.ok).map((r) => `${r.name}: ${r.note}`);

test("a good package passes, alone and over the one before", () => {
  assert.deepEqual(failures(ship()), []);
  assert.deepEqual(failures(ship({ version: "0.2.21.0", game: [...SCRIPTS, "scripts/new.gdc"] }), { over: ship() }), []);
});
test("the signature is for these files and by this certificate", () => {
  assert.match(failures(ship({ unsigned: true }))[0], /not signed/);
  assert.match(failures(ship({ beside: other }))[0], /not by the certificate/);
  assert.match(failures(ship({ spoil: (f) => ({ ...f, "[Content_Types].xml": "<Types />" }) }))[0], /Content_Types.* is not the file/);
  const swapped = failures(ship({ spoil: (f) => ({ ...f, "Veyrmarch.exe": "ZM" }) }));
  assert.match(swapped.join("\n"), /block map: Veyrmarch.exe[\s\S]*signature: the packed files/);
});
test("a package that goes back, or asks for more, or loses its dependency", () => {
  for (const version of ["0.2.18.0", "0.2.9.0"]) assert.match(failures(ship({ version }), { over: ship() }).join(), /version goes up/);
  assert.match(failures(ship({ caps: `${CAPS}<DeviceCapability Name="microphone"/>` })).join(), /capabilities/);
  assert.match(failures(ship({ dep: "14.0.30000.0" })).join(), /dependency/);
});
test("a build from a branch without part of the game is caught, whatever its number", () => {
  assert.match(failures(ship({ version: "0.2.20.0", game: ["scripts/main.gdc"] }), { over: ship() }).join(), /no part of the game is lost: 1 scripts are gone: scripts\/net\/net.gdc/);
});
test("held recordings are found by their path, not by their name alone", () => {
  const presets = 'exclude_filter="tests/*, audio/sfx/gate_1.ogg, audio/music/a.ogg"', imported = (p) => `.godot/imported/${p.split("/").at(-1)}-${md5(`res://${p}`).toString("hex")}.oggvorbisstr`;
  assert.deepEqual(failures(ship({ game: [...SCRIPTS, imported("audio/synth/gate_1.ogg")] }), { presets }), []);
  assert.match(failures(ship({ game: [...SCRIPTS, imported("audio/sfx/gate_1.ogg")] }), { presets }).join(), /held: 1 of 2: audio\/sfx\/gate_1.ogg/);
  assert.match(failures(ship(), { presets: "nothing here" }).join(), /licence is held/);
});
test("no file is listed twice, neither in the package nor in the game", () => {
  const twice = (o, from, to) => { const dir = ship(o), file = join(dir, "Veyrmarch_0.2.18.0_x64.msix"); writeFileSync(file, Buffer.from(readFileSync(file, "latin1").replaceAll(from, to), "latin1")); return () => openNative(dir); };
  assert.throws(twice({ parts: { "Assets/A.png": "a", "Assets/B.png": "b" } }, "Assets/B.png", "Assets/A.png"), /^Error: the package lists Assets\/A\.png twice$/);
  assert.throws(twice({ parts: { "Assets/A.png": "a", "Assets/B.png": "b" } }, "Assets/B.png", "assets/a.png"), /lists assets\/a\.png twice/); // one place on a console's disk
  assert.throws(() => openNative(ship({ game: [...SCRIPTS, "scripts/a.gdc", ["scripts/a.gdc", "another"]] })), /^Error: the game file lists scripts\/a\.gdc twice$/);
});
test("a damaged or wrong folder is said in words, with a failing exit code", () => {
  const run = (...a) => spawnSync(process.execPath, [fileURLToPath(new URL("./validate-native.mjs", import.meta.url)), ...a], { encoding: "utf8" });
  const empty = join(root, "empty"), cut = ship(); mkdirSync(empty);
  const file = join(cut, "Veyrmarch_0.2.18.0_x64.msix"); writeFileSync(file, readFileSync(file).subarray(0, 400));
  for (const args of [[], [empty], [cut], [join(root, "nowhere")]]) {
    const r = run(...args);
    assert.equal(r.status, 1); assert.match(r.stdout, /^FAIL .+\n.*Send: /); assert.equal(r.stderr, "");
  }
  assert.equal(run(ship()).status, 0);
});
