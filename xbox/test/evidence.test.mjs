// The install evidence in RELEASE.md asks for words and fields that the shell really shows, and judges them as the shell does.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8").replace(/\r/g, "");
const doc = read("../RELEASE.md"), diag = read("../Veyrmarch/Bridge/diag.js"), page = read("../Veyrmarch/MainPage.xaml.cs");
const evidence = doc.split("## Install evidence")[1].split("\n## ")[0], decides = doc.split("## What the console's answer decides")[1];
const rows = evidence.split("| In the box")[1].split("\n").slice(2).filter((l) => l.startsWith("|")).map((l) => l.split("|").slice(1, -1).map((c) => c.trim()));
const ticks = (s) => [...s.matchAll(/`([^`]+)`/g)].map((m) => m[1]);

test("the seven captures are there once each, in the order they are judged", () => {
  assert.deepEqual([...evidence.matchAll(/^\| (E\d) \|/gm)].map((m) => m[1]), ["E1", "E2", "E3", "E4", "E5", "E6", "E7"]);
  assert.equal(rows.length, 7);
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
