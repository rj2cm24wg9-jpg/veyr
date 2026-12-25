import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { CREDITS, type Credit } from "./credits.ts";

const register = readFileSync(new URL("../../../CREDITS.md", import.meta.url), "utf8");
const headings = register.split("\n").filter((l) => l.startsWith("## ") && /CC[ -]BY/.test(l));

test("every CC BY heading in CREDITS.md has its maker and licence version in the game", () => {
  assert.ok(headings.length > 0, "CREDITS.md has CC BY headings");
  for (const h of headings) {
    // "## what — Maker (CC BY n.n) — batch": the maker sits between the first dash and the licence
    const m = h.match(/^## .*?— (.+?) \((CC BY \d\.\d)\)/);
    assert.ok(m, `heading not in the "— Maker (CC BY n.n)" form: ${h}`);
    const [, maker, licence] = m;
    assert.ok(
      CREDITS.some((c) => c.maker === maker && c.licence.name === licence),
      `${maker} (${licence}) is in CREDITS.md but not in data/credits.ts`,
    );
  }
});

const sections = register.split(/\n(?=## )/).slice(1);
const all = (c: Credit) => [c.note, ...c.uses.flatMap((u) => [u.what, u.changed, ...(u.links ?? []).flatMap((l) => [l.label, l.url])])].join("\n");

test("a CC BY maker's entry names each titled work and its author, links to the maker's page and says the work was changed", () => {
  let named = 0;
  for (const s of sections.filter((s) => /^## .*\(CC BY/.test(s))) {
    const maker = s.match(/^## .*?— (.+?) \(CC BY/)![1]!, c = CREDITS.find((x) => x.maker === maker)!, said = all(c);
    // `- "Title" by Author — file` and `- [Title](page) and [Title](page) by Author; what was changed`
    const owed = [...s.matchAll(/^- "([^"]+)" by (.+?) —/gm)].flatMap((m) => (m[2] === maker ? [m[1]!] : [m[1]!, m[2]!]));
    for (const l of s.match(/^- \[.*$/gm) ?? []) owed.push(...[...l.matchAll(/\[([^\]]+)\]\((https:[^)]+)\)/g)].flatMap((m) => [m[1]!, m[2]!]), l.match(/\bby (\w+);/)![1]!);
    for (const o of owed) assert.ok(said.includes(o), `${maker}: ${o} is not on the panel`);
    named += owed.length;
    assert.ok(c.link || c.uses.every((u) => u.links?.length), `${maker} has no link`);
    assert.match(c.uses.map((u) => u.changed ?? c.note).join("\n"), /changed|simplified|resized|removed|tinted|bronze/i, `${maker}: nothing says the work was changed`);
    assert.ok(c.uses.every((u) => u.changed || c.note), `${maker}: a use without a word on its changes`);
  }
  assert.ok(named >= 16, `${named} titles, authors and pages read from CREDITS.md`);
});

test("a maker who gave work under CC0 is not said to demand credit", () => {
  for (const s of sections.filter((s) => /^## .*\(CC0 1\.0\)/.test(s))) {
    const heading = s.split("\n")[0]!, makers = CREDITS.filter((c) => heading.includes(c.maker));
    assert.ok(makers.length > 0, `nobody on the panel for: ${heading}`);
    for (const c of makers) assert.equal(c.licence.name, "CC0 1.0", c.maker);
  }
});

test("every entry has a licence link and says what it is in the game", () => {
  assert.ok(CREDITS.length > 0);
  for (const c of CREDITS) {
    assert.match(c.licence.url, /^https:\/\/creativecommons\.org\//, `${c.maker} has no licence link`);
    assert.ok(c.uses.length > 0 && c.uses.every((u) => u.what.length > 0), `${c.maker} names no use`);
    for (const l of c.uses.flatMap((u) => u.links ?? [])) assert.match(l.url, /^https:\/\//);
    if (c.link) assert.match(c.link, /^https:\/\//);
  }
});

test("makers whose licence demands credit come first", () => {
  const required = CREDITS.map((c) => c.licence.name.startsWith("CC BY"));
  assert.deepEqual(required, [...required].sort((a, b) => Number(b) - Number(a)));
});

test("the shipped corpses keep the credit line their maker put in each file, and say that they were changed", () => {
  const files = [...register.matchAll(/^- ("[^"]+") by vinish\.dev — `web\/public\/(models\/[\w.]+)\.glb` and `_lod1`/gm)];
  assert.equal(files.length, 3);
  for (const [, title, file] of files) for (const end of ["", "_lod1"]) {
    const b = readFileSync(new URL(`../../public/${file}${end}.glb`, import.meta.url)), said = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString("utf8")).asset.copyright ?? "";
    assert.ok(said.includes(`${title} by vinish.dev`) && /CC BY 4\.0.*[Cc]hanged/.test(said), `${file}${end}: "${said}"`);
  }
});
