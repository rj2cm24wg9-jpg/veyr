// How a foe's body answers what the fight and the wild ask of it: every clip named must be one its model carries.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { CORPSES, DEER_BODIES, FIGURES, WOLF_BODY, beastLow, clipsOf } from "../engine/beasts.ts";
import { blowClip, calmClip, CORPSE, DEER, FANG, HOUND, noticeClip, type BeastClips } from "./clips.ts";

const mobs = readFileSync(new URL("./mobs.ts", import.meta.url), "utf8");
/** The attacks play/mobs.ts gives a kind: name, wind-up and blow. */
const attacks = (kind: string) => {
  const from = mobs.indexOf(`\n  ${kind}: {\n    hp:`), block = mobs.slice(from, mobs.indexOf("\n  },", from));
  assert.ok(from > 0, kind);
  return [...block.matchAll(/A\(\{ name: "(\w+)".*?tellPose: "(\w+)", hitPose: "(\w+)"/g)].map(([, name, tell, hit]) => ({ name, tell, hit }));
};

test("a foe strikes the way its warning is drawn: a thrust stabs, a sweep cuts across, a heavy blow comes down", () => {
  assert.equal(blowClip("thrust"), "1H_Melee_Attack_Stab");
  assert.equal(blowClip("light1"), "1H_Melee_Attack_Slice_Diagonal");
  assert.equal(blowClip("light2"), "1H_Melee_Attack_Chop");
  assert.equal(blowClip("heavy"), "2H_Melee_Attack_Chop");
  assert.equal(blowClip("heavy", true), "1H_Melee_Attack_Chop", "who carries a shield or a spear never lets go of it");
  assert.equal(blowClip("anything else"), "1H_Melee_Attack_Chop");
});

test("every blow in a figure's list of attacks is one its body can strike", () => {
  for (const [kind, urls] of Object.entries(FIGURES)) {
    const list = attacks(kind);
    assert.ok(list.length > 0, kind);
    for (const url of urls) for (const a of list) for (const shield of [false, true]) {
      if (a.tell === "cast") for (const c of ["Spellcast_Raise", "Spellcast_Shoot"]) assert.ok(clipsOf(url).includes(c), `${kind} ${a.name} ${c}`);
      else assert.ok(clipsOf(url).includes(blowClip(a.hit, shield)), `${kind} ${a.name}: ${blowClip(a.hit, shield)} is not in ${url}`);
    }
  }
});

const named = (c: BeastClips) => [c.idle, c.walk, c.run, c.hurt, c.death, c.tell, c.hit, c.alert, c.notice, c.lurk, c.graze, c.stare, ...Object.values(c.atk ?? {}).flat()].filter((n): n is string => !!n);

test("wolves, corpses and deer carry every clip their maps name, full and light, and each of their attacks has its own", () => {
  const wears: [BeastClips, string[], string[]][] = [[HOUND, [WOLF_BODY], ["wolf", "blackwolf"]], [CORPSE, CORPSES, ["zombie", "crypt_dead", "drowned"]], [DEER, DEER_BODIES, []]];
  for (const [map, urls, kinds] of wears) {
    for (const url of urls.flatMap((u) => [u, beastLow(u)])) {
      const b = readFileSync(new URL(`../../../public${url}`, import.meta.url)), g = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString("utf8")) as { animations: { name: string }[] };
      for (const clip of named(map)) assert.ok(g.animations.some((a) => a.name === clip), `${url} ${clip}`);
    }
    for (const kind of kinds) assert.ok(attacks(kind).length > 0, kind);
  }
  for (const a of attacks("wolf").concat(attacks("blackwolf"))) assert.ok(HOUND.atk?.[a.name], `the wolves' ${a.name} has no clips of its own`);
});

test("a deer at peace grazes with its head down, freezes when it hears you, and rests slowly; a bear just stands", () => {
  assert.deepEqual(calmClip(DEER, "graze"), ["Graze", 1]);
  assert.deepEqual(calmClip(DEER, "feed"), ["Graze", 1.3]);
  assert.deepEqual(calmClip(DEER, "alert"), ["Alert", 1]);
  assert.deepEqual(calmClip(DEER, "rest"), ["Idle", 0.45]);
  assert.deepEqual(calmClip(DEER, "idle"), ["Idle", 1]);
  assert.deepEqual(calmClip(FANG, "graze"), ["Idle", 1], "no such clip: it stands");
});

test("only the kinds whose fights were made with it stand still to howl when they notice you: a hound or a corpse comes straight on", () => {
  const rows = mobs.slice(mobs.indexOf("const MODELS"), mobs.indexOf("\n};", mobs.indexOf("const MODELS"))).split(/\n  (?=\w+: \{)/).slice(1);
  const tables = { FANG, HOUND, CORPSE, DEER } as Record<string, BeastClips>;
  const still = rows.filter((r) => /notice: "/.test(r) || !!tables[/beast: ([A-Z]+)/.exec(r)?.[1] ?? ""]?.notice).map((r) => r.slice(0, r.indexOf(":")));
  assert.deepEqual(still.sort(), ["bat", "bear", "broodmother", "cave_bat", "gravewolf", "ooze", "oozeling", "warg"]);
});

test("a howl cut short does not stick: it shows only while the foe stands facing you", () => {
  assert.equal(noticeClip(FANG, "chase", 0.8), "Howl");
  assert.equal(noticeClip(FANG, "chase", 0), undefined);
  assert.equal(noticeClip(HOUND, "chase", 0.8), undefined);
  for (const state of ["flee", "return", "idle", "stagger", "tell"]) assert.equal(noticeClip(FANG, state, 0.8), undefined, state);
});

test("a foe whose body did not come is asked for again, not left in its stand-in for the whole session", () => {
  assert.match(mobs, /again\(\(\) => Promise\.all\(\[loadModel\(url\), loadModel\(anim\)\]\)\)/);
  for (const boss of ["bram", "finlay"]) assert.match(readFileSync(new URL(`./bosses/${boss}.ts`, import.meta.url), "utf8"), /again\(\(\) => Promise\.all\(\[loadModel\(url\), loadModel\(anim\)[^;]*?\]\)\)\.then/, boss);
});
