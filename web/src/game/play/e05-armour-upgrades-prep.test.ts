// E05 only. Exercise current equipment helpers, then model proposed per-instance
// state without changing item definitions, gameplay, save files or SQL.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import { MODIFIERS, PLAY_ITEMS as items, SET_BONUS } from "../data/items.ts";
import { equip, type Stack } from "../rules.ts";
import { armourCode, armourLook } from "./gear.ts";

const slots = ["head", "chest", "hands", "legs", "feet"] as const;
const body = (def: string) => Object.hasOwn(items, def) && items[def].kind === "armour" &&
  slots.some(slot => slot === items[def].slot);
const stack = (def: string, equipped = false): Stack => ({ uid: randomUUID(), def, count: 1, equipped });
const suit = (id: string) => slots.map(slot => stack("arm_" + id + "_" + slot, true));
const worn = (bag: Stack[]) => bag.filter(s => s.equipped && body(s.def));
const code = (bag: Stack[]) => armourCode(armourLook(worn(bag).map(s => items[s.def])));

test("E05 main | equipping each of the five slots replaces only that slot and preserves hand gear", () => {
  const hands = [stack("wpn_stone_knife", true), stack("arm_iron_shield", true)];
  const replacements = suit("bk").map(s => ({ ...s, equipped: false }));
  let bag = [...hands, ...suit("hound"), ...replacements];
  assert.equal(code(bag), "hhhhh");
  for (const [index, next] of replacements.entries()) {
    const before = structuredClone(bag);
    bag = equip(bag, next.uid);
    assert.deepEqual(bag, before.map(s => items[s.def].slot === slots[index]
      ? { ...s, equipped: s.uid === next.uid } : s));
    assert.equal(code(bag), "b".repeat(index + 1) + "h".repeat(4 - index));
    assert.equal(worn(bag).length, 5);
    assert.deepEqual(equip(bag, next.uid), bag);
  }
});

test("E05 main | set membership uses catalogue identity even when silhouettes coincide", () => {
  for (const [id, bonus] of Object.entries(SET_BONUS)) {
    const pieces = Object.values(items).filter(d => d.set === id);
    assert.equal(pieces.length, bonus.pieces);
    assert.deepEqual(new Set(pieces.map(d => d.slot)), new Set(slots));
  }
  for (const set of ["leather", "iron", "steel", "hound", "bk", "gi", "home_bronze", "home_silver", "home_gold"]) {
    for (const [index, s] of suit(set).entries()) {
      assert.ok(body(s.def), s.def);
      assert.equal(items[s.def].slot, slots[index]);
      assert.equal(items[s.def].stack, 1);
    }
  }
  assert.equal(code(suit("gi")), code(suit("bk")));
  assert.equal(code(suit("home_silver")), code(suit("steel")));
  assert.equal(items.arm_home_hound_boots.set, undefined);
});

// Proposal only. A single character's equipment and repair materials, not a save parser.
type Piece = Stack & { rank: number; condition: number };
type Action = { id: string; uid: string; op: "equip" | "unequip" | "upgrade" | "repair"; revision: number };
type Result = { revision: number; uid: string; rank: number; condition: number; equipped: boolean };
type Save = {
  bag: Piece[];
  stock: { mat_fibre: number; mat_leather: number };
  revision: number;
  receipts: Record<string, { payload: string; result: Result }>;
};

function validate(save: Save) {
  const ids = new Set<string>(), occupied = new Set<string>(), unique = new Set<string>();
  for (const s of save.bag) {
    if (!s.uid || ids.has(s.uid)) throw Error("duplicate uid");
    ids.add(s.uid);
    if (!Object.hasOwn(items, s.def)) throw Error("unknown definition");
    const d = items[s.def];
    if (d.soulbound && unique.has(s.def)) throw Error("duplicate unique");
    unique.add(s.def);
    if (s.count !== 1 || !Number.isInteger(s.rank) || s.rank < 0 || s.rank > 3 ||
        !Number.isInteger(s.condition) || s.condition < 0 || s.condition > 100) throw Error("invalid piece");
    if (s.equipped) {
      if (occupied.has(d.slot)) throw Error("duplicate slot");
      occupied.add(d.slot);
    }
  }
  for (const n of Object.values(save.stock)) if (!Number.isSafeInteger(n) || n < 0) throw Error("invalid stock");
  return save;
}

function legacy(bag: Stack[]): Save {
  return validate({ bag: bag.map(s => ({ ...s, rank: 0, condition: 100 })),
    stock: { mat_fibre: 40, mat_leather: 40 }, revision: 0, receipts: {} });
}
const reload = (save: Save): Save => validate(JSON.parse(JSON.stringify(save)));
const request = (save: Save, uid: string, op: Action["op"]): Action =>
  ({ id: randomUUID(), uid, op, revision: save.revision });

function apply(save: Save, action: Action, atBench = true): Result {
  const { id, op, uid, revision } = action;
  const payload = JSON.stringify([op, uid, revision]);
  if (Object.hasOwn(save.receipts, id)) {
    const prior = save.receipts[id];
    if (prior.payload !== payload) throw Error("changed payload");
    return structuredClone(prior.result);
  }
  if (save.revision !== revision) throw Error("stale revision");
  const next = structuredClone(save);
  const piece = next.bag.find(s => s.uid === uid);
  if (!piece || !body(piece.def)) throw Error("not body armour");
  switch (op) {
    case "equip":
      if (!piece.condition) throw Error("broken");
      next.bag = equip(next.bag, uid) as Piece[];
      break;
    case "unequip":
      if (!piece.equipped) throw Error("not worn");
      piece.equipped = false;
      break;
    case "upgrade":
      if (!atBench) throw Error("station");
      if (piece.condition !== 100) throw Error("repair first");
      if (piece.rank === 3) throw Error("maximum");
      piece.rank++;
      next.stock.mat_fibre -= 2 * piece.rank;
      next.stock.mat_leather -= piece.rank;
      break;
    case "repair":
      if (!atBench) throw Error("station");
      if (piece.condition === 100) throw Error("undamaged");
      next.stock.mat_fibre -= Math.ceil((100 - piece.condition) / 25);
      next.stock.mat_leather -= 1 + piece.rank;
      piece.condition = 100;
      break;
    default: throw Error("invalid operation");
  }
  const changed = next.bag.find(s => s.uid === uid)!;
  const result = { revision: ++next.revision, uid, rank: changed.rank,
    condition: changed.condition, equipped: changed.equipped };
  next.receipts[id] = { payload, result };
  Object.assign(save, validate(next));
  return structuredClone(result);
}

// Highest reached threshold replaces the partial effect. Cosmetic styles never count.
function stats(save: Save) {
  const active = validate(save).bag.filter(s => s.equipped && body(s.def) && s.condition > 0);
  const count = (id: string) => active.filter(s => items[s.def].set === id).length;
  const hound = count("hound"), bk = count("bk");
  return {
    defence: active.reduce((sum, s) => sum + items[s.def].defence + s.rank +
      (s.mod ? MODIFIERS[s.mod]?.def ?? 0 : 0), 0),
    regen: hound === SET_BONUS.hound.pieces ? 1.25 : hound >= 3 ? 1.10 : 1,
    blockCost: bk === SET_BONUS.bk.pieces ? 0.5 : bk >= 3 ? 0.85 : 1,
    damage: bk === SET_BONUS.bk.pieces ? 1.15 : 1,
  };
}

test("E05 proposal | explicit unequip and re-equip persist each slot independently", () => {
  let save = legacy(suit("iron"));
  for (const [i, piece] of save.bag.entries()) {
    const action = request(save, piece.uid, "unequip");
    const first = apply(save, action);
    save = reload(save);
    assert.deepEqual(apply(save, action), first);
    assert.equal(code(save.bag), "i".repeat(i) + "-" + "i".repeat(4 - i));
    apply(save, request(save, piece.uid, "equip"));
    assert.equal(code(save.bag), "iiiii");
  }
  assert.equal(save.revision, 10);
});

test("E05 proposal | every partial and full threshold counts distinct functioning slots", () => {
  for (let n = 0; n <= 5; n++) {
    const save = legacy([...suit("hound").slice(0, n), ...suit("bk").slice(n)]);
    const actual = stats(save);
    assert.equal(actual.regen, [1, 1, 1, 1.1, 1.1, 1.25][n]);
    assert.equal(actual.blockCost, [0.5, 0.85, 0.85, 1, 1, 1][n]);
    assert.equal(actual.damage, n === 0 ? 1.15 : 1);
  }
  const lookalike = legacy([...suit("hound").slice(0, 4), stack("arm_home_hound_boots", true)]);
  assert.equal(code(lookalike.bag), "hhhhh");
  assert.equal(stats(lookalike).regen, 1.1);
  assert.equal(stats(legacy(suit("gi"))).damage, 1);
});

test("E05 proposal | older Houndhide retains a recovery advantage against heavier sets", () => {
  const runner = stats(legacy(suit("hound")));
  const knight = stats(legacy(suit("bk")));
  const grave = stats(legacy(suit("gi")));
  assert.ok(runner.defence < knight.defence && knight.defence < grave.defence);
  assert.ok(runner.regen > knight.regen && runner.regen > grave.regen);
  assert.ok(knight.blockCost < grave.blockCost && knight.damage > grave.damage);
  const leather = legacy(suit("leather"));
  leather.stock = { mat_fibre: 60, mat_leather: 30 }; // five complete upgrade paths
  for (const s of leather.bag) for (let n = 0; n < 3; n++) apply(leather, request(leather, s.uid, "upgrade"));
  assert.deepEqual(leather.stock, { mat_fibre: 0, mat_leather: 0 });
  assert.ok(stats(leather).defence > stats(legacy(suit("iron"))).defence);
  assert.ok(stats(leather).defence < stats(legacy(suit("steel"))).defence);
});

test("E05 proposal | three paid ranks preserve UID, modifier and a second copy across reload", () => {
  const target = { ...stack("arm_iron_chest", true), mod: "sturdy" };
  const spare = stack(target.def);
  let save = legacy([target, spare]);
  assert.equal(stats(save).defence, 11);
  const pending = request(save, target.uid, "upgrade");
  const first = apply(save, pending);
  assert.deepEqual(save.stock, { mat_fibre: 38, mat_leather: 39 });
  for (const rank of [2, 3]) {
    const result = apply(save, request(save, target.uid, "upgrade"));
    assert.equal(result.rank, rank);
    assert.equal(stats(save).defence, 11 + rank);
  }
  save = reload(save);
  assert.deepEqual(save.stock, { mat_fibre: 28, mat_leather: 34 });
  assert.deepEqual(save.bag, [{ ...target, rank: 3, condition: 100 }, { ...spare, rank: 0, condition: 100 }]);
  const before = structuredClone(save);
  assert.deepEqual(apply(save, pending, false), first);
  for (const change of [{ uid: spare.uid }, { op: "repair" as const }, { revision: 3 }])
    assert.throws(() => apply(save, { ...pending, ...change }), /changed payload/);
  assert.throws(() => apply(save, request(save, target.uid, "upgrade")), /maximum/);
  assert.deepEqual(save, before);
});

test("E05 proposal | repair charges once at wear boundaries and restores the set on reload", () => {
  for (const [condition, cost] of [[99, 1], [75, 1], [74, 2], [1, 4], [0, 4]]) {
    const save = legacy(suit("bk"));
    const helm = save.bag[0];
    helm.condition = condition;
    helm.rank = 2;
    assert.equal(stats(save).damage, condition ? 1.15 : 1);
    assert.equal(stats(save).defence, condition ? 48 : 38);
    const repair = request(save, helm.uid, "repair");
    const receipt = apply(save, repair);
    const loaded = reload(save);
    assert.deepEqual(apply(loaded, repair), receipt);
    assert.deepEqual(loaded.stock, { mat_fibre: 40 - cost, mat_leather: 37 });
    assert.equal(stats(loaded).damage, 1.15);
    assert.equal(stats(loaded).defence, 48);
    assert.equal(loaded.revision, 1);
    assert.deepEqual(loaded, save);
  }
});

test("E05 proposal | failed costs, invalid station, stale intents and invalid targets are atomic", () => {
  const save = legacy([...suit("iron"), stack("arm_iron_shield"), stack("trk_home_amethyst_ring")]);
  const uid = save.bag[0].uid;
  const upgrade = request(save, uid, "upgrade");
  const refuse = (action: Action, error: RegExp, bench = true) => {
    const before = structuredClone(save);
    assert.throws(() => apply(save, action, bench), error);
    assert.deepEqual(save, before);
  };
  refuse(upgrade, /station/, false);
  refuse(request(save, uid, "repair"), /undamaged/);
  for (const target of [save.bag[5].uid, save.bag[6].uid, "absent"])
    refuse(request(save, target, "upgrade"), /not body armour/);
  save.stock.mat_leather = 0;
  refuse(upgrade, /invalid stock/);
  save.bag[0].condition = 0;
  refuse(upgrade, /repair first/);
  refuse(request(save, uid, "equip"), /broken/);
  refuse(request(save, uid, "repair"), /invalid stock/);
  save.stock.mat_leather = 2;
  const repair = request(save, uid, "repair");
  apply(save, repair);
  refuse(upgrade, /stale revision/);
  assert.equal(Object.keys(save.receipts).length, 1);
});

test("E05 proposal | corrupt save IDs, duplicate slots and impossible ranks fail closed", () => {
  assert.throws(() => legacy([stack("unknown")]), /unknown definition/);
  assert.throws(() => legacy([...suit("hound"), stack("arm_iron_feet", true)]), /duplicate slot/);
  assert.throws(() => legacy([...suit("bk"), stack("arm_bk_head")]), /duplicate unique/);
  const save = legacy(suit("iron"));
  for (const change of [{ rank: 4 }, { rank: 1.5 }, { condition: -1 }, { count: 2 }]) {
    const invalid = structuredClone(save);
    Object.assign(invalid.bag[0], change);
    assert.throws(() => reload(invalid), /invalid piece/);
  }
  save.bag[0].uid = save.bag[1].uid;
  assert.throws(() => reload(save), /duplicate uid/);
});
