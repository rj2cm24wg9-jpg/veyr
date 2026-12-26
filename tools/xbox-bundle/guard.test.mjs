// node --test tools/xbox-bundle/*.test.mjs
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { made, md5, pack } from "./fixture.mjs";
import { heldParts, standing } from "./guard.mjs";
import { readPack } from "./manifest.mjs";

const real = JSON.parse(readFileSync(new URL("held.json", import.meta.url), "utf8"));
const parts = (files, holds = real) => heldParts(readPack(pack(files)).files, holds).map((f) => f[1]);
const run = (...files) => {
  const dir = mkdtempSync(join(tmpdir(), "guard-"));
  const names = files.map((f, i) => { const p = join(dir, i + ".pck"); writeFileSync(p, f); return p; });
  const list = join(dir, "held.json");
  writeFileSync(list, JSON.stringify([{ ...real[0], remade: {} }]));
  return spawnSync(process.execPath, [fileURLToPath(new URL("guard.mjs", import.meta.url)), ...names, "--held", list], { encoding: "utf8" });
};

test("the owner's hold stands, for all five bodies, their pictures and Aldric's beard", () => {
  const [hold] = standing(real).filter((h) => h.id === "hero-clothes");
  for (const who of ["aldric", "corin", "edric", "hallam", "isolde"]) {
    for (const part of [".res", "_base.webp", "_normal.webp", "_orm.webp"]) assert.ok(hold.files[`art/heroes/${who}${part}`], who + part);
  }
  assert.ok(hold.files["art/heroes/aldric_hair.webp"]);
});

test("any one held file fails the pack, packed as it is or imported", () => {
  const holds = [{ ...real[0], remade: {} }];
  for (const path of Object.keys(real[0].files)) {
    assert.deepEqual(parts({ [path.endsWith(".res") ? path : made(path, "bptc.ctex")]: "x", "a.json": "y" }, holds), [path]);
  }
});

test("a held file under another name is known by its bytes", () => {
  const holds = [{ id: "h", state: "held", files: { "art/heroes/aldric.res": [md5(Buffer.from("tunic")).toString("hex")] } }];
  assert.deepEqual(parts({ "art/people/someone.res": "tunic" }, holds), ["art/heroes/aldric.res"]);
});

test("armour, moves, other people and other pictures of the same name pass", () => {
  assert.deepEqual(parts({ "art/heroes/suit_l.res": "1", "art/heroes/aldric_moves.res": "2", [made("art/people/aldric_base.webp", "ctex")]: "3", "art/people/tanic.res": "4" }), []);
});

test("every body made anew says so with its licence and commit, and its held bytes are still listed", () => {
  for (const [path, words] of Object.entries(real[0].remade)) {
    assert.match(words, /CC0|CC BY/, path);
    assert.match(words, /Commit [0-9a-f]{9}$/, path);
    assert.match(real[0].files[path][0], /^[0-9a-f]{32}$/, path);
  }
});

test("the skins of Corin and Isolde pass painted anew, and their old bytes are held", () => {
  const skins = real.find((h) => h.id === "hero-skins");
  assert.equal(Object.keys(skins.files).length, 6);
  for (const path of Object.keys(skins.files)) {
    assert.deepEqual(parts({ [made(path, "bptc.ctex")]: "x" }), [], path);
    assert.deepEqual(parts({ [made(path, "bptc.ctex")]: "x" }, [{ ...skins, remade: {} }]), [path]);
    assert.ok(skins.files[path].length >= 2 && skins.files[path].every((m) => /^[0-9a-f]{32}$/.test(m)), path);
  }
});

test("a hold ends only with evidence", () => {
  const files = { "a.res": [] };
  assert.throws(() => standing([{ id: "h", state: "cleared", evidence: " ", files }]), /without evidence/);
  assert.throws(() => standing([{ id: "h", state: "ok", files }]), /neither/);
  assert.throws(() => standing([{ id: "h", state: "held", files: {} }]), /no files/);
  assert.throws(() => standing([]), /nothing/);
  assert.deepEqual(standing([{ id: "h", state: "cleared", evidence: "letter of 1 January", files }]), []);
});

test("a body dressed anew passes once it is vouched for, and its old bytes never do", () => {
  const files = { "art/heroes/aldric.res": [md5(Buffer.from("tunic")).toString("hex")] };
  const holds = [{ id: "h", state: "held", files, remade: { "art/heroes/aldric.res": "robe, CC0, abc123" } }];
  assert.deepEqual(parts({ "art/heroes/aldric.res": "robe" }, holds), []);
  assert.deepEqual(parts({ "art/heroes/aldric.res": "tunic" }, holds), ["art/heroes/aldric.res"]);
  assert.throws(() => standing([{ ...holds[0], remade: { "art/heroes/aldric.res": " " } }]), /without a word/);
  assert.throws(() => standing([{ ...holds[0], remade: { "art/heroes/other.res": "robe" } }]), /never held/);
});

test("the command: 0 clean, 1 held or damaged, 2 unreadable", () => {
  const clean = pack({ "a.json": "1" }), held = pack({ "art/heroes/isolde.res": "1" });
  assert.equal(run(clean).status, 0);
  assert.equal(run(clean, held).status, 1);
  assert.match(run(held).stdout, /FAIL .*1 held\n +art\/heroes\/isolde\.res/);
  assert.equal(run(pack({ "a.json": "12" }, "a.json")).status, 1);
  assert.equal(run(Buffer.from("not a pack")).status, 2);
  assert.equal(run(pack({})).status, 2);
  assert.equal(run().status, 2);
});
