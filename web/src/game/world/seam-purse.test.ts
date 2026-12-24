import assert from "node:assert/strict";
import test from "node:test";
import { PLAY_ITEMS, RECIPES } from "../data/items.ts";
import { SHOPS } from "../data/shops.ts";
import { BUYER, HALTS, reckoning, weigh } from "./seam-halts.ts";
import { bagItemLabel } from "../../ui/bagItemLabel.ts";
import { BOSSES } from "../data/bosses.ts";
import { QUESTS } from "../data/quests.ts";
import { KINGDOM_NPCS } from "./zones/kingdom_npcs.ts";
import { MIRE_NPCS } from "./zones/mire_npcs.ts";
import { WASTE_NPCS } from "./zones/waste_npcs.ts";
import { gearCompare } from "../../ui/gearCompare.ts";
import { aimOf, along, anvil, BLINK, booked, carried, errand, KING, known, look, ownedBy, reckoned, tradeNote, weighed, type Eye, type Sale, type Sight, type Trade, WAY } from "./seam-purse.ts";

const store = new Map<string, string>();
Object.defineProperty(globalThis, "localStorage", { configurable: true, value: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) } });
const HAUL = weigh({ coal: 5 }), never = () => null;
const at = (o: Partial<Trade> = {}): Trade => ({ due: 0, own: 3, best: 3, ...o });
const sight = (purse: number, shop: string | null = BUYER.name, own: number | null = 3) => ({ purse, shop, own });
/** Comes to a counter and does those things there. */
const visit = (t: Trade, ...seen: Sight[]) => {
  let r: ReturnType<typeof look> = { t, eye: BLINK as Eye, got: 0, paid: [] };
  const slips: (string | null)[] = [];
  for (const s of seen) { r = look(r.t, r.eye, s, 5000); slips.push(r.eye.slip && `${r.eye.slip.lead} | ${r.eye.slip.line}`); }
  return { ...r, slips };
};

test("what is worked for next is what the smith sells at that price, and what the recipe asks", () => {
  const stock = SHOPS.find((s) => s.id === BUYER.id)!.stock, price = (id: string) => { const e = stock.find(([i]) => i === id)!; return e[1] ?? PLAY_ITEMS[id].value; };
  const iron = aimOf({ own: 3 })!; assert.deepEqual([iron.price, iron.what, HALTS[iron.stop].name], [price(BUYER.pick), "an Iron Pick", "Cart Hall"]);
  const fang = RECIPES.find((r) => r.out === "wpn_fangbreaker")!, need = fang.inputs.find((i) => i.id === "mat_steel")!.n;
  const next = aimOf({ own: 4 })!; assert.deepEqual([next.price, next.what, HALTS[next.stop].name, next.foot], [need * price("mat_steel"), "the Fangbreaker's 2 steel", "Deep Gallery", "Fangbreaker: steel 0 of 2"]);
  assert.equal(aimOf({ own: 5 })!.price, next.price, "a steel pick opens nothing more");
  const last = aimOf({ own: 4, steel: 1 })!; assert.deepEqual([last.price, last.what], [price("mat_steel"), "the Fangbreaker's last steel"]);
  const won = aimOf({ own: 4, steel: 3 })!; assert.deepEqual([won.price, won.what, won.foot], [0, "Boe's Fang", "Fangbreaker: steel 2 of 2"]);
  assert.equal(aimOf({ own: 4, steel: 2, fang: true })!.what, "forge it at Holt's");
  const king = aimOf({ own: 6, blade: true })!; assert.deepEqual([king.price, king.pick, king.what, HALTS[king.stop].tier, king.foot], [0, "Soulbreaker", "the Dead Citadel", 7, "Soulbreaker: the Grave King's"]);
  const he = BOSSES[KING.id as keyof typeof BOSSES]; assert.ok(he.rewards.some(([id]) => id === "wpn_soulbreaker_pick")); assert.equal(he.name.toLowerCase(), KING.name.toLowerCase());
  assert.equal(aimOf({ own: 7 }), null, "there is none after");
});

test("what they own is read from the smith's own words", () => {
  const says = (...ids: string[]) => ownedBy(`Tier 4 \u00b7 = ${gearCompare(BUYER.pick, ids.map((id) => ({ id, equipped: false })))!.text}`);
  assert.equal(says(), 0); assert.ok(says("wpn_copper_pick") < 4);
  assert.equal(says("wpn_copper_pick", BUYER.pick), 4); assert.equal(says("wpn_soulbreaker_pick"), 7);
});

test("the scales tell what a haul makes of the purse, with what is still unsold", () => {
  assert.equal(reckoning(HAUL, "wpn_copper_pick", reckoned(15, 0, aimOf({ own: 3 }), 40)), "Haul weighed: worth 15 crowns at Holt's Smithy in Harrenvale. With your 40 that makes 55 of the 80 for an Iron Pick.");
  assert.equal(reckoned(15, 30, aimOf({ own: 3 }), 40), " With your 40 and 30 from before that makes 85, enough for an Iron Pick.");
  assert.equal(reckoned(15, 0, aimOf({ own: 7 }), 70), " With your 70 that makes 85.");
  assert.equal(reckoning(weigh({ iron: 1 }), "wpn_iron_pick", reckoned(6, 0, aimOf({ own: 4 }), 1)), "Haul weighed: worth 6 crowns at Holt's Smithy in Harrenvale. With your 1 that makes 7 of the 80 for the Fangbreaker's 2 steel.");
  assert.doesNotMatch(reckoning(HAUL, undefined, reckoned(15, 0, aimOf({ own: 4 }), 10), 4), /Iron Pick/, "theirs, though not in their hand");
  assert.equal(reckoned(15, 0, aimOf({ own: 3 }), null), "", "nothing is said of a purse that is not in sight");
  assert.equal(reckoned(0, 0, aimOf({ own: 3 }), 40), "");
});

test("the counter shows what was paid, the new total and what is wanting", () => {
  const r = visit(at({ due: 14 }), sight(60), sight(66), sight(66, BUYER.name, null), sight(74), sight(74, null, null));
  assert.deepEqual(r.slips, ["Your haul: 14 crowns | You have 60. 20 more for an Iron Pick", "+6 crowns | You have 66. 14 more for an Iron Pick", "+6 crowns | You have 66. 14 more for an Iron Pick", "+8 crowns | You have 74. 6 more for an Iron Pick", null]);
  assert.equal(r.say, "6 crowns more for an Iron Pick. Back to the seams."); assert.equal(r.t.due, 0);
  assert.equal(visit(at(), sight(70), sight(80)).slips[1], "+10 crowns | You have 80. Enough for an Iron Pick", "with no haul weighed, still short of a pick");
});

test("nothing is said of a pick to whoever may have one, or to whoever has no errand", () => {
  assert.equal(visit(at({ due: 9 }), sight(5, BUYER.name, 4), sight(14, BUYER.name, 4)).slips[1], "+9 crowns | You have 14. 66 more for the Fangbreaker's 2 steel", "one from the forge, in the bag");
  assert.equal(visit(at({ due: 9 }), sight(5, BUYER.name, 7), sight(14, BUYER.name, 7)).slips[1], "+9 crowns | You have 14");
  assert.equal(visit(at({ due: 9 }), sight(5, "The Infirmary", null), sight(8, "The Infirmary", null)).slips[1], "+3 crowns | You have 8");
  assert.deepEqual(visit(at({ own: 0, best: 0 }), sight(5), sight(9)).slips, [null, null], "never down the mine");
  assert.deepEqual(visit(at(), sight(5, "The Infirmary", null), sight(9, "The Infirmary", null)).slips, [null, null]);
});

test("the smith's steel is told as it is had, and what is left when there is enough of it", () => {
  const steel = (purse: number, more: Partial<Sight> = {}): Sight => ({ purse, shop: BUYER.name, own: 4, ...more }), miner = at({ due: 14, own: 4, best: 4 });
  let r = visit(miner, steel(70), steel(84), steel(44, { asked: 1 }));
  assert.deepEqual(r.slips.slice(1), ["+14 crowns | You have 84. Enough for the Fangbreaker's 2 steel", "Steel 1 of 2 | You have 44. Enough for the Fangbreaker's last steel"]);
  assert.equal(r.eye.slip!.fill, 0.5); assert.equal(r.eye.slip!.note, "The Fangbreaker opens the Deep Gallery: black iron");
  r = look(r.t, r.eye, steel(4, { asked: 1 })) as typeof r;
  assert.deepEqual([r.eye.slip!.lead, r.eye.slip!.line, r.eye.slip!.fill, r.t.steel], ["Steel 2 of 2", "You have 4. Next: Boe's Fang", 1, 2]);
  assert.equal(look(r.t, r.eye, sight(4, null, null)).say, "Steel 2 of 2. Next for the Fangbreaker: Boe's Fang.");
  assert.equal(visit(miner, steel(200), steel(110)).t.steel, undefined, "a sword is no steel");
  assert.equal(visit(miner, steel(200), steel(160), steel(120, { asked: 2 })).t.steel, 1, "only what was paid for");
  assert.equal(visit(miner, steel(200), steel(120, { asked: 2 })).t.steel, 2);
  r = visit(miner, steel(200), steel(160, { asked: 2 })); assert.equal(r.got, 1, "the other is still to come");
  assert.equal(look(r.t, r.eye, steel(120, { asked: 1 })).t.steel, 2);
  r = visit(miner, steel(200), steel(160, { asked: 1, steel: 1 })); assert.deepEqual([r.t.steel, r.eye.slip!.lead, r.got], [1, "Steel 1 of 2", 1], "seen among their own as it is paid for");
  // turned from the counter as it is paid for, or before
  assert.equal(visit(miner, steel(200), sight(160, null, null)).t.steel, undefined);
  assert.equal(visit(miner, steel(200), { ...sight(160, null, null), asked: 1 }).t.steel, 1);
  assert.equal(visit(miner, steel(200), { ...sight(200, null, null), asked: 1 }, { ...sight(160, null, null), asked: 1 }).t.steel, 1);
  assert.equal(visit({ ...miner, steel: 2 }, steel(9), steel(9, { steel: 0 })).t.steel, 0, "the list of what they may sell knows better");
});

test("the bag and the crafting book tell what they have for the Fangbreaker", () => {
  const line = (id: string, count = 1, equipped = false) => bagItemLabel({ name: PLAY_ITEMS[id].name, rarity: PLAY_ITEMS[id].rarity, count, equipped });
  assert.deepEqual(carried([line("wpn_copper_pick"), line("wpn_iron_pick", 1, true), line("mat_steel", 3), line("mat_steel"), line("wpn_steel_sword"), line("mat_boe_fang")]), { own: 4, pick: "Iron Pick", steel: 4, fang: true, black: 0, hide: false });
  assert.deepEqual(carried([line("wpn_fangbreaker")]), { own: 6, pick: "Fangbreaker Pickaxe", steel: 0, fang: false, black: 0, hide: false }); assert.deepEqual(carried([]), { own: 0, steel: 0, fang: false, black: 0, hide: false });
  const needs = (out: string, ...have: number[]) => RECIPES.find((r) => r.out === out)!.inputs.map((i, k) => `${PLAY_ITEMS[i.id].name} ${have[k]}/${i.n}`).join("");
  assert.deepEqual(booked([needs("wpn_iron_pick", 9, 9), needs("wpn_fangbreaker", 0, 1, 12)]), { iron: 9, steel: 1, fang: false });
  assert.deepEqual(booked([needs("wpn_steel_dagger", 12, 0)]), { steel: 12 }, "in any recipe"); assert.deepEqual(booked([needs("wpn_iron_pick", 9, 9)]), { iron: 9 });
  const t = at({ own: 4, best: 4, steel: 2, fang: true });
  assert.equal(known(t, {}), t); assert.equal(known(t, { steel: 2, fang: true }), t);
  const made = known(t, { steel: 0, fang: false }, 9);
  assert.deepEqual([made.own, made.best, made.open, aimOf(made)!.pick], [6, 6, { stop: 3, pick: "Fangbreaker Pickaxe", at: 9 }, "Black Iron Sword"], "forged, whatever is in their hand");
  assert.equal(known(t, { steel: 2, fang: false }).own, 4, "the fang was sold"); assert.equal(known(t, { steel: 0 }).own, 4, "a dagger");
  assert.equal(known(t, { own: 4, steel: 0, fang: false }).own, 4, "the bag knows");
  const found = known(t, carried([line("wpn_iron_pick", 1, true), line("wpn_fangbreaker")]), 9);
  assert.deepEqual([found.own, found.best, found.open], [6, 6, { stop: 3, pick: "Fangbreaker Pickaxe", at: 9 }], "first seen in the bag");
  assert.equal(known(at({ own: 3, best: 6 }), { own: 6, pick: "Fangbreaker Pickaxe" }).open, undefined, "no news");
});

test("steel is counted as it is forged, whether or not any recipe on show takes it", () => {
  const book = (iron: number, coal: number, more = "") => [`Iron ${iron}/3Wood 2/2`, `Iron ${iron}/2Coal ${coal}/1`, "Black Iron 0/3", ...(more ? [more] : [])];
  const t = at({ own: 4, best: 4 });
  assert.equal(anvil(t, undefined, book(4, 2), 0).iron, 4, "not the black iron");
  let r = anvil(t, 4, book(4, 2), 1); assert.deepEqual([r.got, r.slip, r.t], [0, undefined, t], "not made yet");
  r = anvil(t, 4, book(2, 1), 1); assert.deepEqual([r.got, r.t.steel, r.slip!.lead, r.slip!.line], [1, 1, "Steel 1 of 2", "1 more for the Fangbreaker"]);
  r = anvil(r.t, 2, book(0, 0), 1); assert.deepEqual([r.t.steel, r.slip!.lead, r.slip!.line], [2, "Steel 2 of 2", "Next: Boe's Fang"]);
  assert.equal(anvil(t, 9, book(3, 0), 3).t.steel, 3, "three at once"); assert.equal(anvil(t, 9, book(5, 0), 0).t.steel, undefined, "iron spent on something else");
  assert.equal(anvil(t, undefined, book(2, 1), 1).got, 0, "a book just opened");
  // two asked for at once are made one after the other
  r = anvil(t, 4, book(2, 1), 2); assert.deepEqual([r.got, r.t.steel], [1, 1]); r = anvil(r.t, r.iron, book(0, 0), 1); assert.deepEqual([r.got, r.t.steel], [1, 2]);
  // turned to a page with no iron on it, and back
  r = anvil(t, 4, ["Wood 2/2"], 1); assert.deepEqual([r.iron, r.got], [4, 0]); assert.equal(anvil(t, r.iron, book(2, 1), 1).t.steel, 1);
  assert.equal(booked(["Steel Ingot 0/2", "Steel Ingot 2/1"]).steel, 0, "not what is in the chests at home");
  // told outright, it is not counted twice
  const row = (fang: number, steel: number) => `Boe's Fang ${fang}/1Steel Ingot ${steel}/2Wood 2/2`;
  r = anvil(t, 4, book(2, 1, row(1, 1)), 1); assert.deepEqual([r.t.steel, r.t.fang, r.got], [1, true, 1]);
  r = anvil(r.t, 2, book(0, 0, row(1, 2)), 1); assert.deepEqual([r.t.steel, r.slip!.line], [2, "Next: forge it at Holt's"]);
  r = anvil(r.t, 0, book(0, 0, row(0, 0)), 0, 7); assert.deepEqual([r.t.own, r.t.open!.stop, r.slip!.lead, r.slip!.line, r.slip!.note], [6, 3, "Fangbreaker forged!", "Opens the Deep Gallery: black iron", "Put it in your hand"]);
  assert.equal(anvil(at({ own: 6, best: 6, blade: true }), 4, book(2, 1), 1).slip, undefined, "whoever has one is not told of steel");
});

test("with the black iron sword the smith is only a buyer, and the way is to the Grave King", () => {
  const t = at({ own: 6, best: 6, due: 24, blade: true }), r = visit(t, sight(0, BUYER.name, 6), sight(24, BUYER.name, 6));
  assert.deepEqual(r.slips, ["Your haul: 24 crowns | You have 0. Next: the Dead Citadel", "+24 crowns | You have 24. Next: the Dead Citadel"]);
  assert.equal(look(r.t, r.eye, sight(24, null, null)).say, "Next: the Soulbreaker, won from the Grave King in the Dead Citadel.");
  assert.deepEqual(visit({ ...t, due: 0 }, sight(90, BUYER.name, 6), { ...sight(50, BUYER.name, 6), asked: 1 }).slips, [null, null], "no errand, no slip");
});

test("black iron is kept for the sword, as many as the recipe asks, and then its steel, level and leather are told", () => {
  const sword = RECIPES.find((r) => r.out === "wpn_blackiron_sword")!, n = (id: string) => sword.inputs.find((i) => i.id === id)!.n;
  const own = { own: 6 }, aim = (o: object, lv: number | null = 10) => aimOf({ ...own, ...o }, lv)!;
  assert.deepEqual(aim({}).tally, [0, n("mat_black_iron")]); assert.deepEqual([aim({ black: 1 }).what, aim({ black: 1 }).foot, HALTS[aim({}).stop].name], ["3 more black iron", "Black Iron Sword: 1 of 4", "Deep Gallery"]);
  assert.deepEqual([aim({ black: 4 }).price, aim({ black: 4, steel: 1 }).price], [n("mat_steel") * BUYER.steel, BUYER.steel]);
  assert.deepEqual([aim({ black: 5, steel: 2 }, 7).foot, aim({ black: 4, steel: 2 }, 7).what], [`Black Iron Sword: level 7 of ${sword.level}`, `reach level ${sword.level}`]);
  assert.equal(aim({ black: 4, steel: 2, hide: false }).what, "leather at the Market"); assert.equal(aim({ black: 4, steel: 2 }).what, "Holt's anvil"); assert.equal(aim({ black: 4, steel: 2, hide: true }, null).foot, "Black Iron Sword: ready to forge");
  store.clear(); store.set("veyrmarch.trade.local", JSON.stringify({ due: 0, own: 6, best: 6 }));
  const tell = (h: ReturnType<typeof weigh>) => reckoning(h, "wpn_fangbreaker", weighed(h, "wpn_fangbreaker"), 6);
  assert.equal(tell(weigh({ blackiron: 1 })), "Haul weighed. Keep the black iron: 2 of 4 for the Black Iron Sword."); assert.deepEqual([tradeNote().black, tradeNote().due], [2, 0]);
  const two = weigh({ blackiron: 2, iron: 1 }); assert.equal(tell(two), "Haul weighed. Keep the black iron: 4 of 4 for the Black Iron Sword. The rest is worth 30 crowns at Holt's Smithy.", "two are kept, two and the iron sold"); assert.deepEqual([tradeNote().black, tradeNote().due, two.crowns], [6, 30, 30]);
  assert.equal(tell(weigh({ blackiron: 1 })), "Haul weighed: worth 24 crowns at Holt's Smithy in Harrenvale. Next: the Black Iron Sword.", "no more is needed"); assert.equal(tradeNote().black, 8);
  // seen in the bag before it was weighed, it is not counted again
  store.set("veyrmarch.haul.local", JSON.stringify({ owed: { blackiron: 1, iron: 3 } }));
  const seen = known(at({ own: 6, best: 6 }), { black: 2 }); assert.deepEqual([seen.black, seen.pre], [2, 2]);
  store.set("veyrmarch.trade.local", JSON.stringify(seen)); assert.match(tell(weigh({ blackiron: 1 })), /2 of 4/); assert.deepEqual([tradeNote().black, tradeNote().pre, tradeNote().due], [2, undefined, 0]);
  store.clear();
});

test("the sword is told as it is forged, and the way on to the Grave King", () => {
  const row = (b: number, st: number, l: number) => [`Black Iron ${b}/4Steel Ingot ${st}/2Leather ${l}/1`], t = at({ own: 6, best: 6, black: 4, steel: 2 });
  assert.equal(anvil(t, undefined, row(4, 2, 1), 0, 1, "Black Iron Sword").slip, undefined, "not made yet");
  const r = anvil(t, undefined, row(0, 0, 0), 0, 1, "Black Iron Sword");
  assert.deepEqual([r.t.blade, r.t.black, r.slip!.lead, r.slip!.line], [true, 0, "Black Iron Sword forged!", "It is in your hand: damage 33"]);
  assert.equal(r.slip!.say, "Your Black Iron Sword is in your hand. Next: the Soulbreaker, won from the Grave King in the Dead Citadel."); assert.equal(aimOf(r.t)!.pick, "Soulbreaker");
  assert.equal(anvil(t, undefined, row(0, 0, 0), 0, 1, "Black Iron Pick").t.blade, undefined, "a pick is no blade"); assert.equal(anvil(t, undefined, row(0, 0, 0), 0, 1, "Black Iron Mace").t.blade, true);
  assert.equal(carried(["Black Iron Mace, rare"]).blade, true);
  assert.equal(anvil(at({ own: 4, best: 4, black: 4, steel: 2 }), undefined, row(0, 0, 0), 0, 1, "Black Iron Sword").slip!.say, "Your Black Iron Sword is in your hand. Next: the Fangbreaker's 2 steel.");
  store.clear(); store.set("veyrmarch.trade.local", JSON.stringify({ due: 0, own: 6, best: 6 })); assert.equal(errand("wpn_blackiron_sword", 1, 0, never).aim!.pick, "Soulbreaker", "one they had before"); assert.equal(tradeNote().blade, true);
});

test("the smith's steel for the sword is told, and black iron sold is no longer counted", () => {
  const t = at({ own: 6, best: 6, black: 4 }), shop = (purse: number, o: Partial<Sight> = {}) => ({ ...sight(purse, BUYER.name, 6), ...o });
  assert.deepEqual(visit(t, shop(80), shop(40, { asked: 1 }), shop(0, { asked: 1 })).slips.slice(1), ["Steel 1 of 2 | You have 40. Enough for the sword's last steel", "Steel 2 of 2 | You have 0. Next: Holt's anvil"]);
  const r = visit({ ...t, due: 5 }, shop(0), shop(24, { black: 2, steel: 0 })); assert.deepEqual([r.t.black, r.slips[1]], [2, "+24 crowns | You have 24. Next: 2 more black iron"]);
});

test("black iron sold as the counter is shut is taken off the count when it is paid for, and that alone", () => {
  const dark = (n: number, o: Partial<Sale> = {}): Sale => ({ name: "Black Iron", n, pay: n * 12, last: true, on: true, at: 0, ...o }), t = at({ own: 6, best: 6, black: 4, steel: 2, hide: true });
  const list = (purse: number, o: Partial<Sight> = {}) => ({ ...sight(purse, BUYER.name, 6), black: 4, steel: 2, hide: true, ...o }), gone = (purse: number, ...sold: Sale[]) => ({ ...sight(purse, null, null), sold });
  let r = look(t, BLINK, list(5)); r = look(r.t, r.eye, list(5, { sold: [dark(4)] })); assert.equal(r.t.black, 4);
  const shut = look(r.t, r.eye, gone(5, dark(4))); assert.deepEqual([shut.t.black, shut.paid.length, shut.say], [4, 0, undefined], "not paid yet, and it may be refused");
  const all = look(shut.t, shut.eye, gone(53, dark(4))); assert.deepEqual([all.t.black ?? 0, all.paid.length, all.say], [0, 1, "+48 crowns. Black Iron Sword: 0 of 4. Next: 4 more black iron."]);
  assert.deepEqual([aimOf(all.t, 10)!.tally, look(all.t, all.eye, gone(53)).say], [[0, 4], undefined], "the board asks for it again, and it is told once");
  assert.equal(look(r.t, r.eye, gone(53, dark(4))).t.black, 0, "paid in the very moment of shutting it");
  assert.equal(look(shut.t, shut.eye, gone(40, dark(4))).t.black, 4, "other coin, too little for it"); assert.equal(look(shut.t, shut.eye, gone(17, dark(4), dark(1))).t.black, 3, "of two, the one it pays for");
  assert.equal(look(shut.t, shut.eye, gone(65, dark(4), dark(1))).t.black, 0); const seen = look(r.t, r.eye, list(17, { black: 3, sold: [dark(1)] })); assert.deepEqual([seen.t.black, seen.paid.length], [3, 1], "in sight of the list, that is right, and it is not taken off twice");
  assert.equal(look(seen.t, seen.eye, gone(17)).t.black, 3); assert.equal(look(shut.t, shut.eye, gone(17, { ...dark(1), on: false })).say, "+12 crowns. Black Iron Sword: 3 of 4. Next: 1 more black iron."); assert.equal(look(shut.t, shut.eye, gone(17, { ...dark(1), name: "Coal", on: false })).say, undefined, "no errand");
  const both = look(shut.t, shut.eye, { ...gone(13, dark(4)), asked: 1 }); assert.deepEqual([both.t.black ?? 0, both.t.steel, both.got, both.paid.length], [0, 3, 1, 1], "a sale and a purchase in one moment");
  assert.equal(look(shut.t, shut.eye, gone(17, { ...dark(1), name: "Steel Ingot" })).t.steel, 1); assert.equal(aimOf(look(shut.t, shut.eye, gone(17, { ...dark(1), name: "Leather" })).t, 10)!.foot, "Black Iron Sword: wants leather");
});

test("the Soulbreaker's board tells the road to the Grave King by the step the tracker is at", () => {
  const legs = ["q_collar", "q_causeway", "q_keep", "q_wasteland"].map((id) => QUESTS.find((q) => q.id === id)!), named = new Map([...KINGDOM_NPCS, ...MIRE_NPCS, ...WASTE_NPCS].map((n) => [n.id, n.name]));
  assert.deepEqual(WAY, legs.flatMap((q) => [`Speak to ${named.get(q.giver)}`, ...q.steps.map((s) => s.text)].map((what, n) => ({ quest: q.name.replace(/^The /, ""), what, n, of: q.steps.length }))), "the same road as the quests");
  for (const q of legs) for (const s of q.steps) assert.equal(QUESTS.flatMap((x) => x.steps).filter((x) => x.text === s.text).length, 1, `${s.text}: no other quest's`);
  const own = { own: 6, blade: true }, on = (road: number, now: string | null = null) => aimOf({ ...own, road }, 10, now)!, gate = along(0, "Open the bone gate"), g = on(gate);
  assert.deepEqual([g.pick, g.road, g.what, g.tell, g.tally, g.foot, g.price], ["Soulbreaker", "Grave King 5 of 7", "Open the bone gate", "won in the Dead Citadel", [4, 7], "Soulbreaker: Grave King 5 of 7", 0]);
  assert.equal(along(gate, "Follow a side road"), gate); assert.equal(along(gate, null), gate); assert.equal(along(gate, "Cross to the Black Keep"), gate, "no step back");
  const back = along(0, "Return the collar to Elspeth"), voss = along(back, "Speak to Castellan Voss"); const v = on(voss, "Speak to Castellan Voss"); assert.deepEqual([v.tell, v.road, v.what, v.tally], ["Grave King, Dead Citadel", "Causeway 0 of 5", "Speak to Castellan Voss", [0, 5]]);
  assert.equal(along(gate, "Speak to Mother Phem"), gate, "she has other work"); assert.equal(along(0, "Speak to Castellan Voss"), 0);
  // whether the last of a quest is behind them, only the tracker can tell
  const end = along(gate, "Defeat the Grave King"); assert.equal(on(end, "Defeat the Grave King").road, "Grave King 7 of 7");
  for (const [n, now] of [[end, "Speak to Sera"], [along(0, "Defeat Finlay"), "Speak to Sera"], [voss, "Clear the Kingsroad bandits"]] as const) assert.deepEqual([on(n, now).road, on(n, now).what], [undefined, "the Dead Citadel"]);
  const dust = on(along(gate, "The Grave King is dust")); assert.deepEqual([dust.what, dust.foot, dust.road], ["look in your bag", "Soulbreaker: the King is dust", undefined]); assert.equal(aimOf({ own: 7, road: 99 }), null);
  const looked = known(at({ ...own, best: 6, road: WAY.length + 1 }), carried(["Fangbreaker Pickaxe, rare", "Black Iron Sword, rare"])); assert.deepEqual([looked.road, on(along(looked.road, "The Grave King is dust")).what], [WAY.length + 2, "the Dead Citadel"], "he fell before they came");
  store.clear(); store.set("veyrmarch.trade.local", JSON.stringify({ due: 0, ...own, best: 6, road: gate })); assert.equal(errand("wpn_blackiron_sword", 1, 0, never).aim!.road, "Grave King 5 of 7", "kept with the note"); store.clear();
  const sale: Sale = { name: "Gold Ore", n: 1, pay: 9, last: true, on: true, at: 0 };
  assert.equal(look(at({ ...own, best: 6, road: gate }), BLINK, { ...sight(9, null, null), sold: [sale] }).say, "+9 crowns. Next: the Soulbreaker, won from the Grave King in the Dead Citadel. Grave King 5 of 7: Open the bone gate.");
});

test("looking in at the smith and leaving ends the errand, and at another's only a sale does", () => {
  assert.equal(visit(at({ due: 9 }), sight(0), sight(0, null)).t.due, 0);
  assert.equal(visit(at({ due: 9 }), sight(0, "The Infirmary", null), sight(0, null)).t.due, 9);
  assert.equal(visit(at({ due: 9 }), sight(0, null), sight(65, null)).t.due, 9, "a chest is no sale");
});

test("the pick bought is told with the hall it opens, whatever else is bought for as much", () => {
  assert.equal(visit(at({ due: 5 }), sight(200), sight(120)).t.open, undefined, "two of steel");
  const r = visit(at(), sight(94), sight(14, BUYER.name, 4));
  assert.equal(r.slips[1], "An Iron Pick! | Opens the Cart Hall: iron and silver");
  assert.deepEqual([r.t.own, r.t.best, r.t.open], [4, 4, { stop: 2, pick: "Iron Pick", at: 5000 }]);
  assert.equal(look(r.t, r.eye, sight(14, null, null)).say, "Your Iron Pick opens the Cart Hall: iron and silver. Put it in your hand.");
  assert.equal(visit(at({ best: 4, own: 4 }), sight(94), sight(14, BUYER.name, 4)).t.open, undefined, "sold and bought back opens nothing new");
});

test("a haul is an errand to the smith until it is sold; a new pick, one to its hall until its best ore is broken there", () => {
  store.clear();
  const start = errand("wpn_copper_pick", 40, 0, never); assert.deepEqual([start.cue, start.say, start.aim!.foot], [null, undefined, "Iron Pick: 40 of 80 crowns"], "the first pick seen is no news");
  weighed(weigh({ copper: 5 }), "wpn_copper_pick");
  const { cue, aim } = errand("wpn_copper_pick", 0, 0, never);
  assert.equal(cue!.at, -1); assert.deepEqual([cue!.sum!.due, aim!.pick, aim!.foot], [15, "Iron Pick", "Iron Pick: 0 of 80 crowns"]);
  assert.equal(errand("wpn_copper_pick", 90, 0, never).cue!.at, -1, "crowns from a chest do not sell it");
  let r = errand("wpn_iron_pick", 0, 10_000, never);
  assert.equal(r.say, "Your Iron Pick opens the Cart Hall: iron and silver. Follow the lanterns."); assert.equal(HALTS[r.cue!.at].name, "Cart Hall");
  r = errand("wpn_iron_pick", 0, 11_000, never); assert.equal(r.say, undefined); assert.ok(r.cue);
  const broke = (what: string, ago: number) => errand("wpn_iron_pick", 0, 20_000, (id) => (id === what ? ago : null));
  assert.equal(broke("seam_mine_iron_0", 60).cue!.at, 2, "broken before they had it");
  assert.equal(broke("seam_mine_coal_3", 1).cue!.at, 2, "a lesser ore");
  assert.equal(broke("seam_mine_iron_3", 1).cue!.at, 2, "in another hall");
  // the first of its ore is to be weighed, before what is still to be sold of the last
  r = broke("seam_mine_iron_0", 1);
  assert.equal(r.say, "Your Iron Pick has opened the Cart Hall. Weigh its ore in the Lantern Room.");
  assert.equal(r.cue, null, "the tub is on its way with it");
  store.set("veyrmarch.haul.local", JSON.stringify({ owed: { iron: 1 } }));
  r = errand("wpn_iron_pick", 1, 24_000, never); assert.deepEqual([r.cue!.at, r.cue!.strip], [0, "Weigh haul"]);
  store.set("veyrmarch.haul.local", JSON.stringify({ owed: {} }));
  assert.equal(weighed(weigh({ iron: 1 }), "wpn_iron_pick"), "", "no purse in sight");
  r = errand("wpn_iron_pick", 1, 25_000, never);
  assert.deepEqual([r.cue!.at, r.cue!.sum!.due, r.aim!.foot], [-1, 21, "Fangbreaker: steel 0 of 2"]);
  // and if the tub never brought it, it is not waited for
  store.set("veyrmarch.trade.local", JSON.stringify({ due: 5, own: 4, best: 4, first: 1000 }));
  assert.equal(errand("wpn_iron_pick", 1, 5000, never).cue, null); assert.equal(errand("wpn_iron_pick", 1, 30_000, never).cue!.at, -1);
  store.set("veyrmarch.trade.local", JSON.stringify({ due: 0, own: 3, best: 3 })); assert.equal(errand("wpn_cookie_pick", 1, 0, never).cue!.pick, "Cookie's Pickaxe");
  store.set("veyrmarch.trade.local", JSON.stringify({ due: 0, own: 4, best: 4 })); assert.equal(errand("wpn_fangbreaker", 1, 0, never).cue!.pick, "Fangbreaker");
  store.set("veyrmarch.char", "another"); assert.equal(tradeNote().best, 0, "each character's own");
  for (const bad of ["", "null", "[]", "{", '{"due":"x","best":-1,"open":{"stop":9}}']) { store.set("veyrmarch.trade.another", bad); assert.deepEqual(tradeNote(), { due: 0, own: 0, best: 0 }, bad); }
});
