import assert from "node:assert/strict";
import test from "node:test";
import { ITEMS } from "../data/items.ts";
import { SEAMS } from "../data/mining.ts";
import { ff } from "../../ui/flags.ts";
import { CAVE_GATE_Z, CaveRockGate, buildCaveRockGate, caveDepthAt, checkDepthGate } from "./caveV05.ts";

test("V05 separates shallow copper from the deeper coal and iron", () => {
  assert.equal(caveDepthAt(4), 1);
  assert.equal(caveDepthAt(CAVE_GATE_Z - 0.01), 1);
  assert.equal(caveDepthAt(CAVE_GATE_Z), 2);
  for (const [id, depth] of [["copper_0", 1], ["coal_0", 2], ["iron_0", 2]] as const) {
    const seam = SEAMS.find((s) => s.id === `seam_mine_${id}`)!;
    assert.equal(caveDepthAt(seam.z), depth, seam.id);
  }
});

test("V05 names the correct pick and refuses insufficient tools", () => {
  const stone = ITEMS.wpn_stone_pick.tier;
  const copper = ITEMS.wpn_copper_pick.tier;
  assert.match(checkDepthGate(1, 0).message!, /Stone Pick/);
  assert.deepEqual(checkDepthGate(1, stone), { allowed: true, requiredTier: 2, requiredPickName: "Stone Pick" });
  assert.deepEqual(checkDepthGate(2, stone), {
    allowed: false, requiredTier: 3, requiredPickName: "Copper Pick",
    message: "Equip a Copper Pick or better to break this rock.",
  });
  assert.equal(checkDepthGate(2, copper).allowed, true);
  assert.equal(checkDepthGate(2, ITEMS.wpn_iron_pick.tier).allowed, true);
  const gate = new CaveRockGate();
  assert.equal(gate.strikeGate(stone, 0).status, "refused");
  assert.equal(gate.hp, gate.maxHp);
});

test("V05 rockfall holds through partial damage, then opens until its full respawn interval", () => {
  const gate = new CaveRockGate(), now = 10_000;
  assert.equal(gate.respawnMs, 150_000);
  assert.equal(gate.isBlocking(now), true);
  assert.deepEqual(gate.strikeGate(3, now), { status: "hit", hp: 2 });
  assert.equal(gate.isBlocking(now + 1), true);
  assert.equal(gate.strikeGate(4, now + 1).status, "depleted");
  assert.equal(gate.hp, 0);
  assert.equal(gate.depletedAt, now + 1);
  assert.equal(gate.isBlocking(now + gate.respawnMs), false);
  assert.equal(gate.strikeGate(3, now + 200).status, "open");
  assert.equal(gate.isBlocking(now + 1 + gate.respawnMs), true);
  assert.equal(gate.hp, gate.maxHp);
  assert.equal(gate.depletedAt, null);
});

test("V05 rockfall has one material, 300 vertices and no shadow draw", () => {
  const { mesh, sync } = buildCaveRockGate(17000);
  try {
    assert.equal(mesh.geometry.getAttribute("position").count, 300);
    assert.equal(mesh.geometry.groups.length, 0);
    assert.equal(Array.isArray(mesh.material), false);
    assert.equal(mesh.castShadow, false);
    sync(3, 3, true);
    const intact = mesh.geometry.getAttribute("color").getX(8 * 3);
    sync(2, 3, true);
    assert.ok(mesh.geometry.getAttribute("color").getX(8 * 3) < intact);
    assert.ok(mesh.scale.y < 1);
    sync(0, 3, false);
    assert.equal(mesh.visible, false);
    sync(3, 3, true);
    assert.equal(mesh.visible, true);
    assert.equal(mesh.scale.y, 1);
  } finally {
    mesh.geometry.dispose();
    mesh.material.dispose();
  }
});

test("V05 is off by default and reads only its opt-in storage key", (t) => {
  const storage = new Map<string, string>();
  const original = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  t.after(() => {
    if (original) Object.defineProperty(globalThis, "localStorage", original);
    else Reflect.deleteProperty(globalThis, "localStorage");
  });
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    get: () => ({ getItem: (key: string) => storage.get(key) ?? null }),
  });
  assert.equal(ff("cave_v05"), false);
  storage.set("veyrmarch.ff.cave_v05", "1");
  assert.equal(ff("cave_v05"), true);
  storage.set("veyrmarch.ff.cave_v05", "0");
  assert.equal(ff("cave_v05"), false);
});
