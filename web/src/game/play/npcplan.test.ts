// NPC dressing plans: pure data, derived from an NPC's own look, role and id (no spawn, stat or quest input).
//   node --experimental-strip-types --test src/game/play/npcplan.test.ts
import assert from "node:assert/strict";
import { test } from "node:test";
import { planNpc, silhouette, shade, type PlanInput } from "./npcplan.ts";

const base = { skin: 0xd8b8a0, hair: 0x3a2a1c, hairStyle: "short" as const, shirt: 0xcdbba6, coat: 0x6a5a48, trousers: 0x4a4036, boots: 0x2a2018 };
const npc = (id: string, role: string, look: Record<string, unknown>, hold?: string): PlanInput => ({ id, role, look: { ...base, ...look } as PlanInput["look"], hold });

const smith = npc("mara", "Smith", { apron: 0x4a3426, frame: 1.15, height: 1.74, belt: 0x2a1a10 }, "hammer");
const guard = npc("watch1", "West gate", { armour: { head: "iron" }, coat: 0x2f3a4a, belt: 0x231d18, beard: true, frame: 1.05 }, "spear");
const trader = npc("corrin", "Trader", { hairStyle: "long", height: 1.76, coat: 0x5a4a6a });
const beekeeper = npc("penn", "Beekeeper", { hat: "straw", beard: true, hair: 0xddd4c4, height: 1.68, frame: 0.95 });
const child = npc("child1", "Child", { height: 1.2, frame: 0.85, headScale: 1.15 });
const priest = npc("ivo", "Church of the March", { hairStyle: "hood", coatLong: true, height: 1.7 });
const elder = npc("v3", "Villager", { hairStyle: "hood", hair: 0xcdc4b4, height: 1.62, frame: 0.95 });
const laundress = npc("nell", "Laundress", { hairStyle: "tied", apron: 0xcdbba6, frame: 0.95, height: 1.62 });
const lamp = npc("tam", "Lamp-keeper", { beard: true, height: 1.8, frame: 0.9 });

test("armour wears the knight's body, helmet and a tabard", () => {
  const p = planNpc(guard);
  assert.equal(p.body, "knight");
  assert.equal(p.stock.helmet, true);
  assert.equal(p.stock.cape, true);
  assert.ok(p.props.some((x) => x.kind === "tabard"));
  assert.equal(p.head, null, "a helmed head is the knight's own");
});

test("workers read as workers: apron, broad build, kerchief for tied hair", () => {
  const s = planNpc(smith);
  assert.equal(s.body, "engineer");
  assert.equal(s.lowBody, "barbarian", "the Low tier keeps the lighter 1.0 body");
  assert.ok(s.width > 1.1);
  assert.ok(s.props.some((x) => x.kind === "apron" && x.color === 0x4a3426));
  assert.ok(planNpc(laundress).props.some((x) => x.kind === "coif"));
});

test("props follow the look: beard, straw hat, pack, staff, lantern", () => {
  assert.deepEqual(planNpc(beekeeper).props.map((x) => x.kind).slice(0, 2), ["beard", "strawHat"]);
  assert.ok(planNpc(trader).stock.extras.includes("Backpack") || planNpc(trader).props.some((x) => x.kind === "pack"));
  assert.ok(planNpc(elder).props.some((x) => x.kind === "staff"));
  assert.ok(planNpc(lamp).props.some((x) => x.kind === "lantern"));
  assert.ok(!planNpc(smith).props.some((x) => x.kind === "staff"), "someone holding a tool carries no staff");
});

test("hoods keep the hooded body; robes take the mage's; no stock hat or helmet shows unless worn", () => {
  assert.equal(planNpc(priest).body, "druid");
  assert.equal(planNpc(priest).lowBody, "hooded");
  assert.equal(planNpc(priest).head, null);
  assert.equal(planNpc({ ...trader, look: { ...trader.look, coatLong: true } }).body, "mage");
  for (const n of [smith, trader, beekeeper, child, priest]) assert.equal(planNpc(n).stock.helmet, false);
});

test("children are small, real-proportioned and carry nothing", () => {
  const p = planNpc(child);
  assert.equal(p.child, true);
  assert.ok(p.height < 1.3);
  assert.ok(p.headScale > planNpc(smith).headScale, "a child's head is a larger share of the body");
  assert.ok(p.headScale <= 0.7, "never the stock oversized head");
  assert.equal(p.props.length, 0);
});

test("proportions stay realistic for every frame and height", () => {
  for (const frame of [0.7, 0.85, 1, 1.15, 1.3, 2]) {
    for (const height of [1.1, 1.5, 1.75, 1.95]) {
      const p = planNpc(npc("x" + frame + height, "Villager", { frame, height }));
      assert.ok(p.width >= 0.76 && p.width <= 1.22, `width ${p.width}`);
      assert.ok(p.depth >= 0.86 && p.depth <= 1.14, `depth ${p.depth}`);
      assert.ok(p.headScale >= 0.55 && p.headScale <= 0.7, `head ${p.headScale}`);
    }
  }
});

test("plans are deterministic and the named cast reads as different people", () => {
  const cast = [smith, guard, trader, beekeeper, child, priest, elder, laundress, lamp];
  const a = cast.map((n) => silhouette(planNpc(n)));
  const b = cast.map((n) => silhouette(planNpc(n)));
  assert.deepEqual(a, b);
  assert.equal(new Set(a).size, cast.length);
});

test("a plan never reads or changes anything but the look: same input, same plan, input untouched", () => {
  const before = JSON.stringify(smith);
  planNpc(smith);
  assert.equal(JSON.stringify(smith), before);
});

test("shade clamps", () => {
  assert.equal(shade(0xffffff, 2), 0xffffff);
  assert.equal(shade(0x808080, 0), 0);
});

test("every 2.0 body has a 1.0 stand-in for Low, and the stock extras fit the role", () => {
  const cast = [smith, trader, beekeeper, priest, elder, laundress, lamp, npc("sera", "Hunter", { hairStyle: "hood", kit: true }), npc("tanic", "Workshop lane", { coatLong: true, apron: 0x333333 })];
  for (const n of cast) {
    const p = planNpc(n);
    assert.ok(["knight", "rogue", "hooded", "barbarian", "mage"].includes(p.lowBody), p.lowBody);
    assert.ok(p.colourway >= 0 && p.colourway < 4);
  }
  assert.deepEqual(planNpc(npc("hunt", "Hunter", { kit: true })).stock.extras, ["Quiver"]);
  assert.deepEqual(planNpc(npc("holt", "Blacksmith", { apron: 0x333333, frame: 1.2 })).stock.extras, ["Goggles"]);
  assert.ok(!planNpc(npc("w", "Market trader", { apron: 0x333333 })).props.some((x) => x.kind === "pack"), "a stock backpack replaces the prop one");
});

test("each role gets a Gobkit body that suits it, and the choice is stable", () => {
  assert.equal(planNpc(guard).gob, "captain", "a helmeted guard wears the captain");
  assert.equal(planNpc(npc("g2", "Watch", { armour: {} })).gob, "footman");
  assert.equal(planNpc(trader).gob, "vendor");
  assert.equal(planNpc(laundress).gob, "vendor");
  assert.equal(planNpc(beekeeper).gob, "shepherd");
  assert.equal(planNpc(elder).gob, "shepherd");
  assert.equal(planNpc(smith).gob, "militia");
  assert.equal(planNpc(npc("hunt", "Hunter", { kit: true })).gob, "militia");
  const keys = new Set(["footman", "captain", "vendor", "militia", "shepherd"]);
  for (let i = 0; i < 40; i++) {
    const p = planNpc(npc("villager" + i, "Villager", {}));
    assert.ok(keys.has(p.gob));
    assert.ok(p.gob !== "footman" && p.gob !== "captain", "an ordinary villager is not a soldier");
    assert.equal(planNpc(npc("villager" + i, "Villager", {})).gob, p.gob);
  }
});
