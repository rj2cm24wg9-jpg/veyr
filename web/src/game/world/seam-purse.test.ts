import assert from "node:assert/strict";
import test from "node:test";
import { PLAY_ITEMS } from "../data/items.ts";
import { SHOPS } from "../data/shops.ts";
import { BUYER, HALTS, reckoning, weigh } from "./seam-halts.ts";
import { gearCompare } from "../../ui/gearCompare.ts";
import { BLINK, errand, goalOf, look, ownedBy, reckoned, tradeNote, weighed, type Eye, type Trade } from "./seam-purse.ts";

const store = new Map<string, string>();
Object.defineProperty(globalThis, "localStorage", { configurable: true, value: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) } });
const HAUL = weigh({ coal: 5 }), never = () => null;
const at = (o: Partial<Trade> = {}): Trade => ({ due: 0, own: 3, best: 3, ...o });
const sight = (purse: number, shop: string | null = BUYER.name, own: number | null = 3) => ({ purse, shop, own });
/** Comes to a counter and does those things there. */
const visit = (t: Trade, ...seen: ReturnType<typeof sight>[]) => {
  let r: ReturnType<typeof look> = { t, eye: BLINK as Eye };
  const slips: (string | null)[] = [];
  for (const s of seen) { r = look(r.t, r.eye, s, 5000); slips.push(r.eye.slip && `${r.eye.slip.lead} | ${r.eye.slip.line}`); }
  return { ...r, slips };
};

test("the pick to save for is one the smith sells, at the price told, to whoever has none as good", () => {
  const goal = goalOf(3)!, entry = SHOPS.find((s) => s.id === BUYER.id)!.stock.find(([id]) => id === goal.id)!;
  assert.deepEqual([goal.price, goal.tier], [entry[1] ?? PLAY_ITEMS[goal.id].value, PLAY_ITEMS[goal.id].tier]);
  assert.equal(goalOf(goal.tier), null);
});

test("what they own is read from the smith's own words", () => {
  const says = (...ids: string[]) => ownedBy(`Tier 4 \u00b7 = ${gearCompare(BUYER.pick, ids.map((id) => ({ id, equipped: false })))!.text}`);
  assert.equal(says(), 0); assert.ok(says("wpn_copper_pick") < 4);
  assert.equal(says("wpn_copper_pick", BUYER.pick), 4); assert.equal(says("wpn_soulbreaker_pick"), 7);
});

test("the scales tell what a haul makes of the purse, with what is still unsold", () => {
  assert.equal(reckoning(HAUL, "wpn_copper_pick", reckoned(15, 0, 3, 40)), "Haul weighed: worth 15 crowns at Holt's Smithy in Harrenvale. With your 40 that makes 55 of the 80 for an Iron Pick.");
  assert.equal(reckoned(15, 30, 3, 40), " With your 40 and 30 from before that makes 85, enough for an Iron Pick.");
  assert.equal(reckoned(15, 0, 4, 70), " With your 70 that makes 85.");
  assert.equal(reckoned(15, 0, 3, null), "", "nothing is said of a purse that is not in sight");
  assert.equal(reckoned(0, 0, 3, 40), "");
});

test("the counter shows what was paid, the new total and what is wanting", () => {
  const r = visit(at({ due: 14 }), sight(60), sight(66), sight(66, BUYER.name, null), sight(74), sight(74, null, null));
  assert.deepEqual(r.slips, ["Your haul: 14 crowns | You have 60. 20 more for an Iron Pick", "+6 crowns | You have 66. 14 more for an Iron Pick", "+6 crowns | You have 66. 14 more for an Iron Pick", "+8 crowns | You have 74. 6 more for an Iron Pick", null]);
  assert.equal(r.say, "6 crowns more for an Iron Pick. Back to the seams."); assert.equal(r.t.due, 0);
  assert.equal(visit(at(), sight(70), sight(80)).slips[1], "+10 crowns | You have 80. Enough for an Iron Pick", "with no haul weighed, still short of a pick");
});

test("nothing is said of a pick to whoever may have one, or to whoever has no errand", () => {
  assert.equal(visit(at({ due: 9 }), sight(5, BUYER.name, 4), sight(14, BUYER.name, 4)).slips[1], "+9 crowns | You have 14", "one from the forge, in the bag");
  assert.equal(visit(at({ due: 9 }), sight(5, "The Infirmary", null), sight(8, "The Infirmary", null)).slips[1], "+3 crowns | You have 8");
  assert.deepEqual(visit(at({ own: 0, best: 0 }), sight(5), sight(9)).slips, [null, null], "never down the mine");
  assert.deepEqual(visit(at(), sight(5, "The Infirmary", null), sight(9, "The Infirmary", null)).slips, [null, null]);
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
  assert.deepEqual(errand("wpn_copper_pick", 40, 0, never), { cue: null, say: undefined }, "the first pick seen is no news");
  weighed(weigh({ copper: 5 }), "wpn_copper_pick");
  const { cue } = errand("wpn_copper_pick", 0, 0, never);
  assert.equal(cue!.at, -1); assert.deepEqual([cue!.sum!.due, cue!.sum!.goal!.name], [15, "Iron Pick"]);
  assert.equal(errand("wpn_copper_pick", 90, 0, never).cue!.at, -1, "crowns from a chest do not sell it");
  let r = errand("wpn_iron_pick", 0, 10_000, never);
  assert.equal(r.say, "Your Iron Pick opens the Cart Hall: iron and silver. Follow the lanterns."); assert.equal(HALTS[r.cue!.at].name, "Cart Hall");
  r = errand("wpn_iron_pick", 0, 11_000, never); assert.equal(r.say, undefined); assert.ok(r.cue);
  const broke = (what: string, ago: number) => errand("wpn_iron_pick", 0, 20_000, (id) => (id === what ? ago : null));
  assert.equal(broke("seam_mine_iron_0", 60).cue!.at, 2, "broken before they had it");
  assert.equal(broke("seam_mine_coal_3", 1).cue!.at, 2, "a lesser ore");
  assert.equal(broke("seam_mine_iron_3", 1).cue!.at, 2, "in another hall");
  r = broke("seam_mine_iron_0", 1);
  assert.equal(r.say, "Your Iron Pick has opened the Cart Hall."); assert.equal(r.cue!.at, -1, "and the ore is still to be sold"); assert.equal(r.cue!.sum!.goal, undefined);
  store.set("veyrmarch.char", "another"); assert.equal(tradeNote().best, 0, "each character's own");
  for (const bad of ["", "null", "[]", "{", '{"due":"x","best":-1,"open":{"stop":9}}']) { store.set("veyrmarch.trade.another", bad); assert.deepEqual(tradeNote(), { due: 0, own: 0, best: 0 }, bad); }
});
