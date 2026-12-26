// node --test xbox/validate/way-back.test.mjs   (needs openssl for the throwaway certificates)
import assert from "node:assert/strict";
import { test } from "node:test";
import { BASELINE, record } from "./accept-native.mjs";
import { other, SCRIPTS, ship } from "./native-fixtures.mjs";
import { openNative } from "./validate-native.mjs";
import { checkBack, checkBackRun, checkJourney } from "./way-back.mjs";

const OLD = { "Veyrmarch.exe": "MZ old", "veyrmarch_engine.dll": "MZ old engine" }, NEW = { "Veyrmarch.exe": "MZ new", "veyrmarch_engine.dll": "MZ new engine" }, LOGO = "Assets/StoreLogo.png";
const accepted = openNative(ship({ version: "0.2.40.0", game: [...SCRIPTS, "scripts/new.gdc"], parts: { ...NEW, [LOGO]: "a picture" } }));
const inside = record(openNative(ship({ parts: OLD }))).inside;
const base = { ...BASELINE, current: { ...BASELINE.current, app: inside["Veyrmarch.exe"].sha256, engine: inside["veyrmarch_engine.dll"].sha256, pck: inside["Veyrmarch.pck"].sha256 } };
const bad = (rs) => rs.filter((r) => !r.ok).map((r) => `${r.name}: ${r.note}`);
const back = ({ parts = {}, ...o } = {}) => bad(checkBack(openNative(ship({ version: "0.2.40.1", ...o, parts: { ...OLD, [LOGO]: "a picture", ...parts } })), accepted, { base }));

test("the older game under the next number passes", () => assert.deepEqual(back(), []));

test("it must have the number just above the accepted one", () => {
  for (const version of ["0.2.40.0", "0.2.40.2", "0.2.41.0", "0.2.18.0"]) assert.match(back({ version }).join(), /its number is just above the accepted one's: it is .*, and 0\.2\.40\.0 was accepted/);
});

test("app, engine and game must be the older ones, to the byte", () => {
  for (const f of ["Veyrmarch.exe", "veyrmarch_engine.dll"]) assert.match(back({ parts: { [f]: NEW[f] } }).join(), new RegExp(`the game of 0.2.18.0, to the byte: not ${f}`));
  assert.match(back({ game: [...SCRIPTS, "scripts/extra.gdc"] }).join(), /to the byte: not Veyrmarch.pck/);
});

test("a later package that Charlie may have can be the way back too, but never the one it goes over", () => {
  const g = { ...base.current, version: "0.2.39.0" }, none = { ...base.current, version: "0.2.18.0", pck: "0", app: "0", engine: "0" };
  const p = openNative(ship({ version: "0.2.40.1", parts: { ...OLD, [LOGO]: "a picture" } })), it = (back) => checkBack(p, accepted, { base: { ...base, current: none, back } }).find((r) => /to the byte/.test(r.name));
  assert.deepEqual([it([g]).ok, it([g]).name], [true, "it is the game of 0.2.39.0, to the byte"]);
  assert.equal(it([{ ...g, engine: "0" }]).ok, false);
  assert.equal(it([{ ...g, version: "0.2.40.0" }]).ok, false);
  assert.equal(it([]).ok, false);
});

test("the rest must be the accepted package's", () => {
  assert.match(back({ parts: { [LOGO]: "another picture" } }).join(), /the rest is the accepted package's: Assets\/StoreLogo.png/);
  assert.match(back({ parts: { "more.dll": "MZ" } }).join(), /the rest is the accepted package's: more.dll/);
  assert.match(back({ min: "10.0.19041.0" }).join(), /the rest is the accepted package's: AppxManifest.xml/);
  assert.match(back({ dep: "14.0.40000.0" }).join(), /the same dependency/);
});

test("it is signed by the certificate beside it, and changed by nobody after", () => {
  assert.match(back({ unsigned: true }).join(), /signature: the package is not signed/);
  assert.match(back({ beside: other }).join(), /signature is not by the certificate/);
  assert.match(back({ spoil: (f) => ({ ...f, [LOGO]: "changed after" }) }).join(), /block map/);
});

test("the pipeline's run: the right workflow, this very package, and both ways passed on Windows", () => {
  const run = { path: ".github/workflows/xbox-two-consoles.yml", run_number: 6 }, job = (conclusion) => [{ name: "may it ship", conclusion: "failure" }, { name: "update and way back", conclusion }];
  const mine = "a".repeat(64), list = (sum) => `${"c".repeat(64)}  Microsoft.VCLibs.x64.14.00.appx\n${sum}  Veyrmarch_0.2.40.0_x64.msix\n`, ask = (r, jobs, tried = list(mine)) => bad(checkBackRun(r, jobs, tried, mine)).join();
  assert.equal(ask(run, job("success")), "");
  assert.match(ask({ ...run, path: ".github/workflows/other.yml" }, job("success")), /made by the two-console workflow: it is .*other.yml/);
  assert.match(ask(run, job("failure")), /went both ways on Windows: "update and way back" ended as failure/);
  assert.match(ask(run, []), /ended as nothing/);
  // a second try of the same build has the same number, and another certificate
  assert.match(ask(run, job("success"), list("b".repeat(64))), /^it tried the accepted package: it tried b{64}  Veyrmarch_0\.2\.40\.0_x64\.msix$/);
  assert.match(ask(run, job("success"), ""), /^it tried the accepted package: it does not say what it tried$/);
});

test("the journey must come back whole; what only the newer game knows is told", () => {
  const was = { version: 1, dig: { edits: { 5: 40 } }, player: { bag: [{ def: "mat_copper", count: 7 }], progress: { xp: 640, quests: { q_penn: { done: true } } } } };
  const newer = { ...was, player: { ...was.player, hero: "corin", progress: { ...was.player.progress, titles: ["digger"] } } };
  const all = checkJourney(was, newer, was);
  assert.deepEqual(bad(all), []);
  assert.match(all.find((r) => r.info).note, /player\.progress\.titles, player\.hero/);
  assert.equal(checkJourney(was, was, was).some((r) => r.info), false);
  assert.match(bad(checkJourney(was, newer, { ...was, dig: {} })).join(), /journey comes back whole: dig\.edits is gone/);
  assert.match(bad(checkJourney(was, newer, { ...was, player: { ...was.player, progress: { xp: 0 } } })).join(), /player\.progress\.xp was 640, is 0/);
  assert.match(bad(checkJourney(was, newer, undefined)).join(), /all of it is gone/);
});
