import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { GRAVES, NAMEABLE, canName, carriedName, graveLabel, laid, namesLeft, objectiveWithName } from "./naming.ts";
import { FINDS } from "./explore.ts";
import { ZONES } from "./zones.ts";
import { UNDEAD_KINDS } from "./marks.ts";
import { BEASTS } from "./codex.ts";

test("every grave has its own name, sits inside the Wasteland and clear of other finds", () => {
  assert.equal(new Set(GRAVES.map((g) => g.id)).size, GRAVES.length);
  assert.equal(new Set(GRAVES.map((g) => g.name)).size, GRAVES.length);
  const b = ZONES.waste.bounds;
  for (const g of GRAVES) {
    assert.equal(g.zone, "waste");
    assert.ok(g.x > b.minX + 10 && g.x < b.maxX - 10 && g.z > b.minZ + 10 && g.z < b.maxZ - 10, g.id);
    for (const f of FINDS) if (f.zone === "waste") assert.ok(Math.hypot(f.x - g.x, f.z - g.z) > 8, g.id + " near " + f.id);
    assert.ok(!FINDS.some((f) => f.id === g.id));
  }
});

test("only the rank-and-file dead can be named", () => {
  for (const k of NAMEABLE) {
    assert.ok(UNDEAD_KINDS.includes(k), k);
    assert.ok(BEASTS[k], k);
  }
  assert.equal(canName("skeleton"), true);
  assert.equal(canName("grave_confessor"), false);
  assert.equal(canName("boss_grave_king"), false);
  assert.equal(canName("wolf"), false);
});

test("a stone offers its name until it is carried or given back; old saves have none given", () => {
  const g = GRAVES[0];
  assert.match(graveLabel(g, undefined, "")!, new RegExp(g.name));
  assert.equal(graveLabel(g, undefined, g.id), null);
  assert.notEqual(graveLabel(g, undefined, GRAVES[1].id), null);
  assert.equal(graveLabel(g, [g.id], ""), null);
  assert.equal(laid(undefined, g.id), false);
  assert.equal(namesLeft(undefined), GRAVES.length);
  assert.equal(namesLeft(GRAVES.map((x) => x.id)), 0);
});

test("a carried grave-name has a reminder and a journal line; an empty or unknown id has neither", () => {
  assert.equal(carriedName(""), null);
  assert.equal(carriedName("no_such_grave"), null);
  for (const g of GRAVES) {
    const held = carriedName(g.id);
    assert.ok(held);
    assert.equal(held!.grave, g.id);
    assert.equal(held!.id, "grave-name");
    assert.equal(held!.name, g.name);
    assert.equal(held!.reminder, `Carrying ${g.name}`);
    assert.equal(held!.step, `You carry the name ${g.name}`);
    assert.equal(held!.sub, "Strike one of the walking dead and it will hear it");
    assert.equal(held!.line, `You carry the name ${g.name}. Strike one of the walking dead and it will hear it.`);
  }
});

test("the reminder stays on the objective title except where that text is matched exactly", () => {
  const g = GRAVES[0];
  const same = { text: "Speak to Sera", sub: "By the north stakes · 1/5" };
  assert.deepEqual(objectiveWithName("over", same.text, same.sub, g.id), same);
  assert.deepEqual(objectiveWithName("castle", same.text, same.sub, g.id), same);
  assert.deepEqual(objectiveWithName("waste", same.text, same.sub, ""), same);
  assert.deepEqual(objectiveWithName("waste", same.text, same.sub, "nope"), same);
  const reminded = { text: `Speak to Sera · Carrying ${g.name}`, sub: same.sub };
  assert.deepEqual(objectiveWithName("waste", same.text, same.sub, g.id), reminded);
  assert.deepEqual(objectiveWithName("citadel", reminded.text, reminded.sub, g.id), reminded);
  assert.deepEqual(objectiveWithName("waste", "", "Keep this", g.id), { text: `Carrying ${g.name}`, sub: "Keep this" });
  assert.deepEqual(objectiveWithName("waste", "", "", g.id), { text: `Carrying ${g.name}`, sub: "Strike one of the walking dead and it will hear it" });
});

test("the HUD reminds from the helper and the Journal records the carried name", () => {
  const src = readFileSync(new URL("../Game.ts", import.meta.url), "utf8");
  assert.ok(src.includes("objectiveWithName(P.zone, obj.text, obj.sub, carried)"), "objective title does not use the reminder");
  assert.ok(src.includes("carriedName(carried)"), "journal does not record the carried name");
  assert.ok(src.includes("say(held.line)"), "taking a name does not speak the shared line");
});
