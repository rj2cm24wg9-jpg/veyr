// The install evidence in RELEASE.md asks for words and fields that the shell really shows, and judges them as the shell does.
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { test } from "node:test";
import vm from "node:vm";

const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8").replace(/\r/g, "");
const doc = read("../RELEASE.md"), diag = read("../Veyrmarch/Bridge/diag.js"), page = read("../Veyrmarch/MainPage.xaml.cs");
const evidence = doc.split("## Install evidence")[1].split("\n## ")[0], decides = doc.split("## What the console's answer decides")[1];
const rows = evidence.split("| In the box")[1].split("\n").slice(2).filter((l) => l.startsWith("|")).map((l) => l.split("|").slice(1, -1).map((c) => c.trim()));
const ticks = (s) => [...s.matchAll(/`([^`]+)`/g)].map((m) => m[1]);

test("the seven captures are there once each, in the order they are judged", () => {
  assert.deepEqual([...evidence.matchAll(/^\| (E\d) \|/gm)].map((m) => m[1]), ["E1", "E2", "E3", "E4", "E5", "E6", "E7"]);
  assert.equal(rows.length, 9, "seven lines of the box as 0.1.6.0 has it, and the step and the problems since");
});
test("every word looked for on the TV is one the box shows", () => {
  for (const [shown] of rows) for (const t of ticks(shown)) assert.ok(diag.includes(t), t);
  for (const t of ["nothing yet", "NOT RUNNING AS A GAME"]) assert.ok(evidence.includes(t) && diag.includes(t), t);
});
test("every field looked for is one the shell writes", () => {
  const report = /const report = \{([^]*?)\n    \};/.exec(diag)[1] + /const out = \{ (.*) \};/.exec(diag)[1] + /return \{ (fps: one.*) \};/.exec(diag)[1];
  const fields = rows.flatMap((r) => ticks(r[1]));
  assert.ok(fields.length >= 12);
  for (const f of fields) {
    const [where, name] = f.split(".");
    if (where === "report") assert.match(report, new RegExp(`\\b${name}\\b`), f);
    else assert.ok(where === "memory" && page.includes(`\\"${name}\\":`), f);
  }
  assert.ok(page.includes('CreateFileAsync("renderer.json"') && page.includes('\\"report\\":{report}'));
});
test("the limits are the shell's and the decision table's own", () => {
  assert.match(diag, /memory\.limit < 3072/);
  assert.match(evidence, /Limit 3072 or more/);
  assert.match(page, /\?platform=xbox/);
  for (const t of ["55 or more a second", "30 or more"]) assert.ok(evidence.includes(t) && decides.includes(t), t);
  for (const t of ["below that", "Install refused", "Xbox Series X"]) assert.ok(evidence.includes(t) && decides.includes(t), t);
});
test("it asks about the version that is waiting for its console, and starts no run", () => {
  const waiting = JSON.parse(read("../released.json")).filter((r) => r.console === "not yet run on one").at(-1);
  if (waiting) assert.ok(evidence.includes(`**${waiting.version}** on an Xbox`) && evidence.includes(`\`${waiting.version}\``), waiting.version);
  assert.match(evidence, /No result starts a run by itself/);
});

const refused = decides.split("\n").filter((l) => /^\| Install (refused|says)/.test(l)).map((l) => l.split("|").slice(1, -1).map((c) => c.trim()));
const codes = (t) => t.match(/0x8[0-9A-F]{7}\b/g) ?? [];
test("every way an install can end has one row, with a next step that says whether a new build is needed", () => {
  const listed = refused.flatMap((r) => codes(r[0]));
  assert.equal(new Set(listed).size, listed.length, "a code is in two rows");
  // Microsoft's list of deployment errors, those that installing a package by hand can give
  for (const c of ["0x8007000B", "0x80073CF0", "0x80073CF2", "0x80073CF3", "0x80073CF4", "0x80073CF6", "0x80073CF9", "0x80073CFB", "0x80073CFD", "0x80073CFF", "0x80073D01", "0x80073D02", "0x80073D06",
    "0x80080204", "0x80080205", "0x80080206", "0x800B0100", "0x800B0101", "0x800B0109"]) assert.ok(listed.includes(c), c);
  for (const [seen, means, next] of refused) assert.ok(means && /new build/i.test(next), seen);
  assert.equal(refused.filter((r) => /any other code, or none/.test(r[0])).length, 1);
  assert.equal(refused.filter((r) => /says done, but Veyrmarch is not listed/.test(r[0])).length, 1);
  assert.match(evidence, /there is one for unknown codes/);
});
test("a code named anywhere in the shell's guides or scripts has its row", () => {
  for (const [dir, kind] of [["../", /\.md$/], ["../tools/", /\.(ps1|mjs)$/]])
    for (const f of readdirSync(new URL(dir, import.meta.url)).filter((f) => kind.test(f)))
      for (const c of codes(read(dir + f))) assert.ok(refused.some((r) => r[0].includes(c)), `${c} in ${f}`);
});
test("no next step tells anyone to uninstall: that deletes the saves", () => {
  for (const [seen, , next] of refused) assert.doesNotMatch(next.replace(/(do not|never( by)?) uninstall(ing)?/gi, ""), /uninstall/i, seen);
});

const odd = doc.split("## When a value does not match")[1].split("\n## ")[0].split("\n").filter((l) => /^\| E\d/.test(l)).map((l) => l.split("|").slice(1, -1).map((c) => c.trim()));
const has = (what, result) => assert.ok(odd.some((r) => what.test(r[1]) && r[3] === result), `${what} as ${result}`);
test("every mismatch has a capture, a result and a next step that says whether a new build is needed", () => {
  assert.ok(odd.length >= 20);
  assert.equal(new Set(odd.map((r) => r[1])).size, odd.length);
  for (const [capture, seen, means, result, next] of odd) {
    assert.match(capture, /^E[456](, E5)?$/, seen);
    assert.match(result, /^(Pass|Fail|Not known)$/, seen);
    assert.ok(means && /new build/i.test(next), seen);
    assert.doesNotMatch(next, /uninstall|reset|delete/i, seen);
    if (result === "Not known") assert.match(next, /again|new picture|decides|find out/i, `${seen}: nothing that would settle it`);
  }
  assert.match(doc, /Never uninstall for any of these/);
});
test("version, console, graphics, memory, frame rate and file each have their mismatches", () => {
  has(/`shell` is lower than `0\.1\.6\.0`/, "Not known"); has(/`shell` is higher than `0\.1\.6\.0`/, "Not known");
  has(/NOT RUNNING AS A GAME.*under 3072 MB/, "Fail"); has(/nine tenths/, "Fail");
  has(/`Xbox Series S`/, "Fail"); has(/^`Desktop`$/, "Fail");
  has(/^`SOFTWARE`/, "Fail"); has(/neither `AMD`/, "Pass"); has(/^`UNKNOWN`/, "Not known");
  has(/Average 55 or more, slowest 1% under 30/, "Fail"); has(/Average under 55/, "Fail");
  has(/differ from E5/, "Not known"); has(/`at` is well before/, "Not known"); has(/`report\.platform` is not `xbox`/, "Not known");
  const waiting = JSON.parse(read("../released.json")).filter((r) => r.console === "not yet run on one").at(-1);
  if (waiting) for (const r of odd.filter((r) => /`shell` is/.test(r[1]))) assert.ok(r[1].includes(`\`${waiting.version}\``), r[1]);
});
test("the words and names in the mismatches are the shell's own, and it judges them as the table says", () => {
  const window = { addEventListener() {}, chrome: { webview: { addEventListener() {}, postMessage() {} } } };
  window.top = window;
  vm.runInNewContext(diag, { window, document: { addEventListener() {} } });
  const { judge } = window.__veyrDiag;
  for (const n of ["SwiftShader", "Microsoft Basic Render Driver"]) { assert.ok(odd.some((r) => /SOFTWARE/.test(r[1]) && r[1].includes(n)), n); assert.equal(judge(true, n), "SOFTWARE"); }
  assert.equal(judge(true, "ANGLE (AMD, AMD Radeon Graphics Direct3D11 vs_5_0 ps_5_0)"), "GPU");
  assert.equal(judge(true, "ANGLE (Vulkan 1.3)"), "GPU");
  assert.equal(judge(true, ""), "UNKNOWN");
  for (const t of ["no renderer name", "nothing yet"]) assert.ok(odd.some((r) => r[1].includes(t)) && diag.includes(t), t);
  assert.match(page, /return "Desktop";/);
  assert.ok(page.includes('{{\\"at\\":\\"{DateTimeOffset.UtcNow:s}Z'));
});

const answers = decides.split("\n").filter((l) => /^\| (?!---|The console shows)/.test(l)).map((l) => l.split("|").slice(1, -1).map((c) => c.trim()));
test("every answer names a capture that is asked for, says what to do about a build, and every capture leads to an answer", () => {
  const asked = [...evidence.matchAll(/^(?:\| |\*\*)(E\d)\b/gm)].map((m) => m[1]);
  assert.deepEqual(asked, ["E1", "E2", "E3", "E4", "E5", "E6", "E7", "E8"]);
  for (const r of answers) {
    assert.equal(r.length, 4, r[0]);
    assert.match(r[3], /^E\d(, E\d)*$/, r[0]);
    for (const e of r[3].split(", ")) assert.ok(asked.includes(e), `${e}: ${r[0]}`);
    if (!/design is in doubt/.test(r[2])) assert.match(r[2], /new build/i, r[0]);
    assert.doesNotMatch(r[2].replace(/(do not|never( by)?) uninstall(ing)?/gi, ""), /uninstall/i, r[0]);
  }
  // E1 is settled by E4's memory line, and E6 by the table of mismatches
  for (const e of ["E2", "E3", "E4", "E5", "E7", "E8"]) assert.ok(answers.some((r) => r[3].includes(e)), e);
  assert.ok(odd.some((r) => r[0] === "E6"));
});
test("every row that a capture or a mismatch points to is there", () => {
  const shown = answers.map((r) => r[0]).join("\n"), all = evidence + odd.map((r) => r[4]).join("\n");
  const names = { '"below that" row': "**GPU**, below that", '"Install refused" row': "Install refused: any other code", '"Install says done" row': "Install says done", '"No box" row': "No box", '"save is not there" row': "The save is not there", "SOFTWARE row": "**SOFTWARE**", "UNKNOWN row": "**UNKNOWN**" };
  for (const [name, row] of Object.entries(names)) assert.ok(all.includes(name) && shown.includes(row), name);
  for (const m of all.matchAll(/"[^"]+" row\b|\b[A-Z]{4,} row\b/g)) assert.ok(names[m[0]], `${m[0]} is pointed to and not known here`);
  assert.doesNotMatch(doc, /(first|second) photo/);
});
test("every message the shell can put on the TV has its answer, in the shell's own words", () => {
  const says = [...page.matchAll(/Show\("([^"]+)"/g)].map((m) => m[1]);
  assert.ok(new Set(says).size >= 5);
  for (const t of says) assert.ok(answers.some((r) => r[0].includes(`"${t}"`)), t);
});
test("both ways the install guide gives to make it a Game are accepted as E1", () => {
  const guide = read("../INSTALL.md"), e1 = /^\| E1 .*$/m.exec(evidence)[0];
  for (const t of ["Treat UWP apps as games by default", "View details"]) assert.ok(guide.includes(t) && e1.includes(t), t);
});
