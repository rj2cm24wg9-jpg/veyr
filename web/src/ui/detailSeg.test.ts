import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// Detail-pane actions were bare "Eat"/"Use"/"Equip"/"Set", so a
// screen reader (or a tab through the pane) never said which item
// or rune they act on. App.tsx is JSX, so pin the labels in source.
test("detail actions name the item or rune they act on", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(src.includes("const useLabel = `${useVerb} ${selName}`;") && src.includes("aria-label={useLabel}"), "eat/use label does not name the item");
  assert.ok(src.includes("const equipLabel = `Equip ${selName}`;") && src.includes("aria-label={equipLabel}"), "equip label does not name the item");
  assert.ok(src.includes("const setLabel = `Set ${runeName} on ${selName}:") && src.includes("aria-label={setLabel}"), "enchant label does not name rune and item");
});

test("detail Type labels every item kind, coin included", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  const items = readFileSync(new URL("../game/data/items.ts", import.meta.url), "utf8");
  const kinds = [...items.match(/export type Kind = ([^;]+);/)![1].matchAll(/"([a-z]+)"/g)].map((m) => m[1]);
  const labelBlock = src.match(/const KIND_LABEL[^=]*= \{([^}]+)\}/)![1];
  for (const kind of kinds) {
    assert.ok(new RegExp(`\\b${kind}: "`).test(labelBlock), `KIND_LABEL has no label for ${kind}; detail Type would show the raw kind`);
  }
});

test("enchant Set button announces its cost", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(src.includes("const setLabel = `Set ${runeName} on ${selName}: ${cost}") && src.includes("aria-label={setLabel}"), "enchant label hides cost");
});

test("kind and gear-slot labels are type-complete against the item unions", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  // Record<string, string> lets a new Kind/Slot ship unlabelled and fall
  // back to the raw id in the detail/gear panes; the Record types make
  // tsc demand a label for every union member.
  assert.ok(src.includes("const KIND_LABEL: Record<Kind, string>"), "KIND_LABEL is not keyed by Kind");
  assert.ok(src.includes('Record<Exclude<Slot, "none">, string>'), "gear slot labels are not keyed by Slot");
});

test("disabled enchant Set button says materials are short", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  // e.ok is purely "cost affordable" in Game's snapshot, so a disabled
  // Set button can state that reason instead of promising the action.
  assert.ok(src.includes("const setLabel =") && src.includes('${ok ? "" : ", not enough materials"}') && src.includes("aria-label={setLabel}"), "enchant label hides why it is disabled");
});

test("hotbar assign slots say why they are disabled", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  // Slots disable when the item cannot go on the bar, but the label
  // still promised "Put X in hotbar slot N"; the reason was a note below.
  assert.ok(src.includes("const assignLabel =") && src.includes('${usable ? "" : ", only weapons, tools and consumables go on the hotbar"}') && src.includes("aria-label={assignLabel}"), "hotbar assign label hides why it is disabled");
});

// The bag walked hud.load five times per render (stats line, foot
// gate, over class, readout, over text, bar width) and compared it
// against LOAD_LIMIT twice; now one load/overloaded pair of consts.
// The load !== null gate itself was still re-derived three times
// (overloaded, stats line, foot readout); now one hasLoad const.
test("bag resolves carry load and overloaded once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.equal([...src.matchAll(/\bhud\.load\b/g)].length, 1, "hud.load must be read once");
  assert.ok(src.includes("const load = hud.load;"), "load const missing");
  assert.equal([...src.matchAll(/\bload !== null\b/g)].length, 1, "load null gate re-derived outside hasLoad");
  assert.ok(src.includes("const hasLoad = load !== null;"), "hasLoad const missing");
  assert.ok(src.includes("const overloaded = hasLoad && load > LOAD_LIMIT;"), "overloaded const missing");
  assert.equal([...src.matchAll(/\{hasLoad &&/g)].length, 2, "load readouts do not gate on hasLoad");
});

// The bag walked hud.items four times per render (visible list, main
// hand, worn lookup, set-bonus count); now one `all` const. The
// visible list still drops arm_cloth, but equipped lookups keep the
// full list, so behaviour is unchanged.
test("bag resolves hud.items once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.equal([...src.matchAll(/\bhud\.items\b/g)].length, 1, "hud.items must be read once");
  assert.ok(src.includes("const all = hud.items;"), "all const missing");
  assert.ok(src.includes('if (id === "arm_cloth") continue;'), "visible list must derive from all");
});

// The bag read hud.hunger twice per render (stats Food line, foot
// hunger stat) and hud.crowns twice (stats count, foot readout);
// now destructured once. Play's hunger bar and the HUD/shop crown
// readouts keep their own single reads.
test("bag resolves hunger and crowns once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.equal([...src.matchAll(/\bhud\.hunger\b/g)].length, 1, "hud.hunger must be read once (Play bar only)");
  assert.ok(src.includes("const { hunger, crowns, level"), "hunger/crowns destructure missing");
  assert.ok(src.includes("`Food ${hunger}/${HUNGER_MAX}`"), "stats food line not from the destructure");
  assert.ok(src.includes('countLabel(crowns, "Crown")'), "stats crown count not from the destructure");
});

// Bag's stats block walked hud.level/xp/xpLo/xpHi/hp/maxHp/stam/
// maxStam/defence inline while its other fields were resolved once
// above; one destructure with hunger/crowns.
test("bag resolves stats fields once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(src.includes("const { hunger, crowns, level, xp, xpLo, xpHi, hp, maxHp, stam, maxStam, defence } = hud;"), "bag stats fields not destructured once");
  assert.ok(src.includes("`Level ${level} · ${xpLabel(xp, xpLo, xpHi).title}`"), "level stat does not read the shared consts");
  assert.ok(src.includes("`Health ${hp}/${maxHp}`"), "health stat does not read the shared consts");
  assert.ok(src.includes("`Stamina ${Math.max(0, Math.min(maxStam, Math.ceil(stam)))}/${maxStam}`"), "stamina stat does not read the shared consts");
  assert.equal(src.split("hud.hp").length - 1, 0, "hud.hp still walked outside destructures");
  assert.equal(src.split("hud.defence").length - 1, 0, "hud.defence still walked outside the destructure");
});

// Bag category tabs filtered the whole item list once per category
// per render to count it; count each item's category in one pass.
test("bag counts categories in one pass", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.equal(src.split("items.filter((i) => inBagCategory(c,").length - 1, 0, "bag still filters items per category");
  assert.ok(src.includes("const catCounts = new Map<BagCat, number>();"), "category counts not gathered in one pass");
  assert.ok(src.includes("const n = c === \"all\" ? itemCount : catCounts.get(c) ?? 0;"), "category tab does not read the shared counts");
});

// Bag filtered the whole item list once per set to count equipped
// pieces, and looked the detail pane's set up three times; count
// equipped sets in one pass and resolve the shown set once.
test("bag counts equipped sets in one pass", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.equal(src.split("all.filter((i) => i.equipped && i.set").length - 1, 0, "bag still filters items per set");
  assert.ok(src.includes("const setCounts = new Map<string, number>();"), "equipped sets not counted in one pass");
  assert.equal(src.split("SET_BONUS[selSet]").length - 1, 1, "detail pane still looks its set up repeatedly");
  assert.ok(src.includes("const setBonus = selSet ? SET_BONUS[selSet] : undefined;"), "shown set not resolved once");
});

// Bag walked the item list six times per render (cloth filter,
// category filter, category counts, selected find, worn gather,
// set counts); gather everything in one pass over hud.items.
test("bag gathers items, shown, selected, worn and sets in one pass", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.equal(src.split("all.filter(").length - 1, 0, "bag still filters the full item list");
  assert.equal(src.split("items.filter(").length - 1, 0, "bag still filters the shown items");
  assert.equal(src.split("items.find(").length - 1, 0, "bag still scans for the selected item");
  assert.equal(src.split("for (const i of all)").length - 1, 1, "bag does not gather in a single pass");
});

// Each bag grid button walked i.uid (key, class, pressed, click),
// i.equipped and i.count repeatedly per render.
test("bag grid rows resolve their fields once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(src.includes("const { uid, id, count, equipped, rarity } = i;"), "bag grid fields not resolved once");
  assert.ok(src.includes("const on = sel === uid;"), "bag grid selection not resolved once");
  assert.ok(!src.includes("sel === i.uid"), "bag grid still walks i.uid for selection");
});

// Enchant rows walked e.ok (class, disabled, label), e.id, e.name
// and e.cost repeatedly per render.
test("enchant rows resolve their fields once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(src.includes("const { id, name: runeName, text, cost, ok } = e;"), "enchant fields not resolved once");
  assert.ok(!src.includes("disabled={!e.ok}"), "enchant row still walks e.ok");
});

// Hotbar-assign slots walked s.id five times, assignedSlot === i and
// hotbarKey(i) four times each per render.
test("hotbar assign slots resolve their fields once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(src.includes("const { id: slotId, name: slotName, kind: slotKind } = s;"), "assign slot fields not resolved once");
  assert.ok(src.includes("const here = assignedSlot === i;"), "assign slot here flag not resolved once");
  assert.ok(!src.includes("s.id ? ` (now ${s.name})`"), "assign slot still walks s.id/s.name");
});

// The eat/use verb ternary was computed twice per render (aria-label
// and button text); resolved once as useVerb.
test("detail eat/use verb is resolved once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(src.includes('const useVerb = edible ? (selRaw ? "Eat raw" : "Eat") : "Use";'), "use verb not resolved once");
  assert.equal(src.split('"Eat raw"').length - 1, 1, "eat verb still computed outside its const");
  assert.ok(src.includes("const useLabel = `${useVerb} ${selName}`;") && src.includes("aria-label={useLabel}"), "eat/use label does not read the verb const");
});

// Detail art border and name colour each looked up
// RARITY_COLOR[selected.rarity]; resolved once as rarityColor.
test("detail rarity colour is resolved once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(src.includes("const rarityColor = selRarity ? RARITY_COLOR[selRarity as Rarity] : undefined;"), "rarity colour not resolved once");
  assert.equal(src.split("RARITY_COLOR[selRarity").length - 1, 1, "rarity colour still looked up outside its const");
  assert.ok(src.includes('const detailBorderColor = selRarity !== "common" ? rarityColor : undefined;'), "detail art does not read the colour const");
  assert.ok(src.includes("style={{ color: rarityColor }}"), "detail name does not read the colour const");
});

// Detail pane walked selected.name six times (heading, eat/use,
// equip, hotbar remove/put labels, enchant label); resolved once.
test("detail item name is resolved once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  const bag = src.slice(src.indexOf("function Bag"), src.indexOf("function Shop"));
  assert.ok(bag.includes("const selName = selected?.name;"), "item name not resolved once");
  assert.equal(bag.split("selected.name").length - 1, 0, "selected.name still walked outside its const");
  assert.ok(bag.includes("const useLabel = `${useVerb} ${selName}`;") && bag.includes("aria-label={useLabel}"), "eat/use label does not read the name const");
});

// Detail pane walked selected.kind five times (usable pair, type
// label pair, eat/use gate); resolved once as selKind.
test("detail item kind is resolved once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  const bag = src.slice(src.indexOf("function Bag"), src.indexOf("function Shop"));
  assert.ok(bag.includes("const selKind = selected?.kind;"), "item kind not resolved once");
  assert.equal(bag.split("selected.kind").length - 1, 0, "selected.kind still walked outside its const");
  assert.ok(bag.includes('const usable = selKind === "weapon" || selConsumable;'), "usable does not read the kind consts");
});

// Detail pane walked selected.food three times and selected.raw
// three times (verb, food line pair, eat/use gate); resolved once.
test("detail food and raw flags are resolved once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  const bag = src.slice(src.indexOf("function Bag"), src.indexOf("function Shop"));
  assert.ok(bag.includes("const selFood = selected?.food ?? 0;"), "food value not resolved once");
  assert.ok(bag.includes("const selRaw = selected?.raw ?? false;"), "raw flag not resolved once");
  assert.equal(bag.split("selected.food").length - 1, 0, "selected.food still walked outside its const");
  assert.equal(bag.split("selected.raw").length - 1, 0, "selected.raw still walked outside its const");
});

// Detail pane walked selected.rarity three times (colour lookup,
// art border gate, rarity line); resolved once as selRarity.
test("detail item rarity is resolved once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  const bag = src.slice(src.indexOf("function Bag"), src.indexOf("function Shop"));
  assert.ok(bag.includes("const selRarity = selected?.rarity;"), "item rarity not resolved once");
  assert.equal(bag.split("selected.rarity").length - 1, 0, "selected.rarity still walked outside its const");
  assert.ok(bag.includes("const rarityColor = selRarity ? RARITY_COLOR[selRarity as Rarity] : undefined;"), "rarity colour does not read the rarity const");
});

// Detail stats walked selected.dmg twice and selected.def twice
// (gate + value each); resolved once as selDmg/selDef.
test("detail damage and defence are resolved once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  const bag = src.slice(src.indexOf("function Bag"), src.indexOf("function Shop"));
  assert.ok(bag.includes("const selDmg = selected?.dmg ?? 0;"), "damage not resolved once");
  assert.ok(bag.includes("const selDef = selected?.def ?? 0;"), "defence not resolved once");
  assert.equal(bag.split("selected.dmg").length - 1, 0, "selected.dmg still walked outside its const");
  assert.equal(bag.split("selected.def").length - 1, 0, "selected.def still walked outside its const");
});

// Detail pane walked selected.equipped twice (status row, equip
// gate); resolved once as selEquipped.
test("detail equipped flag is resolved once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  const bag = src.slice(src.indexOf("function Bag"), src.indexOf("function Shop"));
  assert.ok(bag.includes("const selEquipped = selected?.equipped ?? false;"), "equipped flag not resolved once");
  assert.equal(bag.split("selected.equipped").length - 1, 0, "selected.equipped still walked outside its const");
  assert.ok(bag.includes("{selEquipped && <><dt>Status</dt>"), "status row does not read the equipped const");
});

// Detail pane walked selected.desc/modText/passive twice each
// (gate + text); resolved once as selDesc/selModText/selPassive.
test("detail description texts are resolved once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  const bag = src.slice(src.indexOf("function Bag"), src.indexOf("function Shop"));
  assert.ok(bag.includes("const selDesc = selected?.desc;"), "description not resolved once");
  assert.ok(bag.includes("const selModText = selected?.modText;"), "mod text not resolved once");
  assert.ok(bag.includes("const selPassive = selected?.passive;"), "passive text not resolved once");
  assert.equal(bag.split("selected.desc").length - 1, 0, "selected.desc still walked outside its const");
  assert.equal(bag.split("selected.modText").length - 1, 0, "selected.modText still walked outside its const");
  assert.equal(bag.split("selected.passive").length - 1, 0, "selected.passive still walked outside its const");
});

// Detail pane walked selected.id three times (assigned-slot find,
// detail icon, hotbar assign); resolved once as selId.
test("detail item id is resolved once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  const bag = src.slice(src.indexOf("function Bag"), src.indexOf("function Shop"));
  assert.ok(bag.includes('const selId = selected?.id ?? "";'), "item id not resolved once");
  assert.equal(bag.split("selected.id").length - 1, 0, "selected.id still walked outside its const");
  assert.ok(bag.includes("s.id === selId"), "assigned-slot find does not read the id const");
});

// Detail pane walked selected.enchants twice (length gate, rune
// list map); resolved once as selEnchants.
test("detail enchants are resolved once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  const bag = src.slice(src.indexOf("function Bag"), src.indexOf("function Shop"));
  assert.ok(bag.includes("const selEnchants = selected?.enchants ?? [];"), "enchants not resolved once");
  assert.equal(bag.split("selected.enchants").length - 1, 0, "selected.enchants still walked outside its const");
  assert.ok(bag.includes("{selEnchants.length > 0 && ("), "enchant gate does not read the enchants const");
});

// Set-bonus lookup walked selected.set twice in one expression
// (gate + index); resolved once as selSet.
test("detail set is resolved once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  const bag = src.slice(src.indexOf("function Bag"), src.indexOf("function Shop"));
  assert.ok(bag.includes("const selSet = selected?.set;"), "item set not resolved once");
  assert.equal(bag.split("selected.set").length - 1, 0, "selected.set still walked outside its const");
  assert.ok(bag.includes("const setBonus = selSet ? SET_BONUS[selSet] : undefined;"), "set bonus does not read the set const");
});

// Bag grid walked items.length twice (all-category count, empty
// note) and shown.length twice (empty gate, filler cells).
test("bag grid counts are resolved once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  const bag = src.slice(src.indexOf("function Bag"), src.indexOf("function Shop"));
  assert.ok(bag.includes("const itemCount = items.length;"), "item count not resolved once");
  assert.ok(bag.includes("const shownCount = shown.length;"), "shown count not resolved once");
  assert.equal(bag.split("items.length").length - 1, 1, "items.length still walked outside its const");
  assert.equal(bag.split("shown.length").length - 1, 1, "shown.length still walked outside its const");
});

// The bag's one gather pass walked i.equipped/i.slot/i.set/i.id/
// i.kind/i.uid inline per item; destructure the fields once.
test("bag gather pass resolves item fields once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(src.includes("const { equipped, slot, set, id, kind, uid } = i;"), "item fields not destructured once");
  for (const walk of ["i.equipped", "i.slot", "i.set", "i.id", "i.kind", "i.uid"]) {
    assert.equal([...src.matchAll(new RegExp(`\\b${walk.replace(".", "\\.")}\\b`, "g"))].length, 0, `${walk} still walked in the gather pass`);
  }
});

// Detail pane compared selKind against "consumable" twice (hotbar
// usable pair, eat/use gate); resolve the flag once.
test("detail consumable flag is resolved once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  const bag = src.slice(src.indexOf("function Bag"), src.indexOf("function Shop"));
  assert.ok(bag.includes('const selConsumable = selKind === "consumable";'), "consumable flag not resolved once");
  assert.equal(bag.split('selKind === "consumable"').length - 1, 1, 'selKind === "consumable" still compared outside the flag');
});

// Bag walked hud.hotbar.slots twice per render (assigned-slot
// lookup, assign picker rows); resolve the slots once.
test("bag resolves hotbar slots once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  const bag = src.slice(src.indexOf("function Bag"), src.indexOf("function Shop"));
  assert.ok(bag.includes("const hotbarSlots = hud.hotbar.slots;"), "hotbar slots not resolved once");
  assert.equal(bag.split("hud.hotbar.slots").length - 1, 1, "hud.hotbar.slots still walked outside its const");
  assert.ok(bag.includes("hotbarSlots.findIndex"), "assigned lookup does not read the slots const");
  assert.ok(bag.includes("{hotbarSlots.map((s, i) => {"), "assign picker does not read the slots const");
});

// Detail hotbar note re-derived assignedSlot >= 0 twice (now-in-slot
// suffix, tap-again note); resolve the assigned gate once.
test("detail assigned gate is resolved once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  const bag = src.slice(src.indexOf("function Bag"), src.indexOf("function Shop"));
  assert.ok(bag.includes("const assigned = assignedSlot >= 0;"), "assigned gate not resolved once");
  assert.equal(bag.split("assignedSlot >= 0").length - 1, 1, "assignedSlot gate re-derived outside its const");
  assert.equal([...bag.matchAll(/\{assigned [?&]/g)].length, 1, "tap-again note does not gate on assigned");
  assert.ok(bag.includes("const assignedNote = assigned ?"), "assigned note does not gate on assigned");
});

// Detail re-derived selFood > 0 twice (Eat/Use verb, food line
// gate); resolve the edible gate once.
test("detail edible gate is resolved once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  const bag = src.slice(src.indexOf("function Bag"), src.indexOf("function Shop"));
  assert.ok(bag.includes("const edible = selFood > 0;"), "edible gate not resolved once");
  assert.equal(bag.split("selFood > 0").length - 1, 1, "selFood gate re-derived outside its const");
  assert.ok(bag.includes("{edible && <p"), "food line does not gate on edible");
});

// Hotbar-assign rows re-derived slotId truthiness four times
// (filled class, now suffix, title, icon gate); resolve it once.
test("hotbar assign rows resolve filled gate once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  const bag = src.slice(src.indexOf("function Bag"), src.indexOf("function Shop"));
  assert.ok(bag.includes("const filled = !!slotId;"), "filled gate not resolved once");
  assert.equal(bag.split("slotId ?").length - 1, 0, "slotId truthiness still re-derived");
  assert.ok(bag.includes('filled && "is-filled"'), "filled class does not read the gate");
  assert.ok(bag.includes("{filled ? <ItemIcon id={slotId}"), "slot icon does not gate on filled");
});

// Detail actions walked selected.uid three times (use, equip,
// enchant handlers); resolve the uid once beside the other fields.
test("detail resolves selected uid once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  const bag = src.slice(src.indexOf("function Bag"), src.indexOf("function Shop"));
  assert.ok(bag.includes('const selUid = selected?.uid ?? "";'), "selected uid not resolved once");
  assert.equal(bag.split("selected.uid").length - 1, 0, "selected.uid still walked in detail actions");
  assert.ok(bag.includes("api.use(selUid)"), "use action does not read the uid const");
  assert.ok(bag.includes("api.equip(selUid)"), "equip action does not read the uid const");
  assert.ok(bag.includes("api.enchant(selUid, id)"), "enchant action does not read the uid const");
});

// Detail pane still walked selected.tier/count/slot in its JSX
// (rarity line, quantity row, equip gate) while every other field
// resolves once beside selName; finish the set.
test("detail resolves tier count and slot once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  const bag = src.slice(src.indexOf("function Bag"), src.indexOf("function Shop"));
  assert.ok(bag.includes("const selTier = selected?.tier;"), "selected tier not resolved once");
  assert.ok(bag.includes("const selCount = selected?.count;"), "selected count not resolved once");
  assert.ok(bag.includes("const selSlot = selected?.slot;"), "selected slot not resolved once");
  for (const field of ["tier", "count", "slot"])
    assert.equal(bag.split(`selected.${field}`).length - 1, 0, `selected.${field} still walked in detail JSX`);
  assert.ok(bag.includes("const rarityNote = `${selRarity} · tier ${selTier}`;"), "rarity line does not read the tier const");
  assert.ok(bag.includes("<dd>{selCount}</dd>"), "quantity row does not read the count const");
  assert.ok(bag.includes('selSlot !== "none" && !selEquipped'), "equip gate does not read the slot const");
});

// Bag grid rows built their on/eq class inline in JSX while the
// on gate was resolved once; resolve the row class once.
test("bag rows resolve row class once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  const bag = src.slice(src.indexOf("function Bag"), src.indexOf("function Shop"));
  assert.ok(bag.includes('const rowClass = ["vm-item", on && "on", equipped && "eq"].filter(Boolean).join(" ");'), "bag row class not resolved once");
  assert.ok(bag.includes("<button key={uid} className={rowClass}"), "bag row does not read rowClass");
  assert.equal(bag.split('vm-item ${on').length - 1, 0, "on still branched in bag row class");
  assert.equal(bag.split('equipped ? "eq"').length - 1, 0, "equipped still branched in bag row class");
});

// Hotbar-assign rows built their filled/here/consumable class
// inline in JSX while those gates were resolved once; resolve
// the slot class once.
test("hot-pick rows resolve slot class once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  const bag = src.slice(src.indexOf("function Bag"), src.indexOf("function Shop"));
  assert.ok(bag.includes('const slotClass = ["vm-hot-pick-slot", filled && "is-filled", here && "is-here", slotKind === "consumable" && "is-consumable"].filter(Boolean).join(" ");'), "hot-pick slot class not resolved once");
  assert.ok(bag.includes("className={slotClass}"), "hot-pick row does not read slotClass");
  assert.equal(bag.split('filled ? " is-filled"').length - 1, 0, "filled still branched in hot-pick class");
  assert.equal(bag.split('here ? " is-here"').length - 1, 0, "here still branched in hot-pick class");
});

// Enchant rows built their ok class inline in JSX while the ok gate
// was resolved once; resolve the row class once.
test("enchant rows resolve row class once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  const bag = src.slice(src.indexOf("function Bag"), src.indexOf("function Shop"));
  assert.ok(bag.includes('const rowClass = ["vm-enchant", ok && "ok"].filter(Boolean).join(" ");'), "enchant row class not resolved once");
  assert.ok(bag.includes("<div key={id} className={rowClass}>"), "enchant row does not read rowClass");
  assert.equal(bag.split('vm-enchant ${ok').length - 1, 0, "ok still branched in enchant class");
});

// Bag foot built the carry-weight over class inline in JSX while
// overloaded was resolved once; resolve the weight class once.
test("bag resolves carry weight class once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(src.includes('const weightClass = ["vm-weight", overloaded && "over"].filter(Boolean).join(" ");'), "weight class not resolved once");
  assert.ok(src.includes("<span className={weightClass}>"), "carry weight does not read weightClass");
  assert.equal(src.split('overloaded ? " over"').length - 1, 0, "overloaded still branched in weight class");
});

// Bag foot built its hunger-stat state class inline in JSX; resolve
// the hunger class once beside weightClass.
test("bag resolves hunger class once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(src.includes('const hungerClass = ["vm-hunger-stat", hungerState].filter(Boolean).join(" ");'), "hunger class not resolved once");
  assert.ok(src.includes("<span className={hungerClass}>"), "hunger stat does not read hungerClass");
  assert.equal(src.split("vm-hunger-stat ${").length - 1, 0, "hunger class still built inline");
});

// Detail use/equip buttons built their accessible labels inline in
// JSX beside resolved useVerb/selName; resolve the labels once.
test("detail resolves use and equip labels once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(src.includes("const useLabel = `${useVerb} ${selName}`;"), "use label not resolved once");
  assert.ok(src.includes("const equipLabel = `Equip ${selName}`;"), "equip label not resolved once");
  assert.ok(src.includes("aria-label={useLabel}"), "use button does not read useLabel");
  assert.ok(src.includes("aria-label={equipLabel}"), "equip button does not read equipLabel");
  assert.equal(src.split("aria-label={`${useVerb}").length - 1, 0, "use label still built inline");
  assert.equal(src.split("aria-label={`Equip").length - 1, 0, "equip label still built inline");
});

// Hot-pick rows built their assign/remove accessible label inline in
// JSX beside resolved here/filled/usable; resolve the label once.
test("hot-pick rows resolve assign label once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  const bag = src.slice(src.indexOf("function Bag"), src.indexOf("function Shop"));
  assert.ok(bag.includes("const assignLabel = (here ? `Remove ${selName} from hotbar slot ${k}` : `Put ${selName} in hotbar slot ${k}${filled ? ` (now ${slotName})` : \"\"}`) + `${usable ? \"\" : \", only weapons, tools and consumables go on the hotbar\"}`;"), "assign label not resolved once");
  assert.ok(bag.includes("aria-label={assignLabel}"), "hot-pick row does not read assignLabel");
  assert.equal(bag.split("aria-label={(here ?").length - 1, 0, "assign label still built inline");
});

// Enchant rows built their Set accessible label inline in JSX beside
// resolved runeName/cost/ok; resolve the label once.
test("enchant rows resolve set label once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  const bag = src.slice(src.indexOf("function Bag"), src.indexOf("function Shop"));
  assert.ok(bag.includes("const setLabel = `Set ${runeName} on ${selName}: ${cost}${ok ? \"\" : \", not enough materials\"}`;"), "set label not resolved once");
  assert.ok(bag.includes("aria-label={setLabel}"), "enchant row does not read setLabel");
  assert.equal(bag.split("aria-label={`Set").length - 1, 0, "set label still built inline");
});

// Hot-pick and gear rows built their title inline in JSX beside
// resolved here/filled/slotName and filled/slotLabel; resolve once.
test("hot-pick and gear rows resolve title once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  const bag = src.slice(src.indexOf("function Bag"), src.indexOf("function Shop"));
  assert.ok(bag.includes('const pickTitle = here ? "Tap again to remove" : filled ? slotName : `Slot ${k}`;'), "hot-pick title not resolved once");
  assert.ok(bag.includes("title={pickTitle}"), "hot-pick row does not read pickTitle");
  assert.ok(bag.includes("const slotTitle = filled ? slotLabel : label;"), "gear title not resolved once");
  assert.ok(bag.includes("title={slotTitle}"), "gear row does not read slotTitle");
  assert.ok(!bag.includes('title={here ? "Tap again'), "hot-pick title still inline");
  assert.ok(!bag.includes("title={filled ? slotLabel"), "gear title still inline");
});

// The carry-weight readout built its fill width inline in JSX beside
// resolved load/hasLoad/weightClass; resolve it once.
test("bag resolves carry load width once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(src.includes('const loadWidth = hasLoad ? `${Math.min(100, (load / LOAD_LIMIT) * 100)}%` : "0%";'), "load width not resolved once");
  assert.ok(src.includes("<i style={{ width: loadWidth }} />"), "carry weight fill does not read loadWidth");
  assert.equal(src.split("(load / LOAD_LIMIT) * 100").length - 1, 1, "load width still built inline");
});

// Detail built the food raw suffix inline in JSX beside resolved
// selFood/selRaw; resolve the note once.
test("detail resolves food raw note once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  const bag = src.slice(src.indexOf("function Bag"), src.indexOf("function Shop"));
  assert.ok(bag.includes('const rawNote = selRaw ? " (raw: cook it for far more)" : "";'), "raw note not resolved once");
  assert.ok(bag.includes("const foodNote = `Food: fills hunger by ${selFood}${rawNote}`;"), "food line does not read rawNote");
  assert.equal(bag.split('{selRaw ? " (raw:').length - 1, 0, "raw note still branched in JSX");
});

// The carry-weight readout built its overloaded suffix inline in JSX
// beside resolved load/overloaded; resolve the note once.
test("bag resolves overloaded note once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(src.includes('const overloadedNote = overloaded ? " · Overloaded" : "";'), "overloaded note not resolved once");
  assert.ok(src.includes("{loadFrac}{overloadedNote}"), "carry readout does not read overloadedNote");
  assert.equal(src.split('{overloaded ? " · Overloaded"').length - 1, 0, "overloaded note still branched in JSX");
});

// Detail built the hotbar assigned-slot suffix inline in JSX beside
// resolved assigned/assignedSlot; resolve the note once.
test("detail resolves hotbar assigned note once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  const bag = src.slice(src.indexOf("function Bag"), src.indexOf("function Shop"));
  assert.ok(bag.includes('const assignedNote = assigned ? ` (now in slot ${hotbarKey(assignedSlot)})` : "";'), "assigned note not resolved once");
  assert.ok(bag.includes("const hotbarNote = `Hotbar — tap a slot to put this item there${assignedNote}.`;"), "hotbar help does not read assignedNote");
  assert.equal(bag.split("{assigned ? ` (now in slot").length - 1, 0, "assigned note still branched in JSX");
});

// Bag item rows built their rarity border colour inline in JSX beside
// resolved rarity/rowClass; resolve the border colour once per row.
test("bag item rows resolve rarity border once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  const bag = src.slice(src.indexOf("function Bag"), src.indexOf("function Shop"));
  assert.ok(bag.includes('const borderColor = rarity !== "common" ? RARITY_COLOR[rarity as Rarity] : undefined;'), "border colour not resolved once");
  assert.ok(bag.includes("style={{ borderColor }}"), "bag item does not read borderColor");
  assert.equal(bag.split('style={{ borderColor: rarity !== "common"').length - 1, 0, "border colour still branched in JSX");
});

// Detail art built its rarity border colour inline in JSX beside
// resolved selRarity/rarityColor; resolve the border colour once.
test("detail art resolves rarity border once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  const bag = src.slice(src.indexOf("function Bag"), src.indexOf("function Shop"));
  assert.ok(bag.includes('const detailBorderColor = selRarity !== "common" ? rarityColor : undefined;'), "detail border colour not resolved once");
  assert.ok(bag.includes('className="vm-detail-art" style={{ borderColor: detailBorderColor }}'), "detail art does not read detailBorderColor");
  assert.equal(bag.split('style={{ borderColor: selRarity !== "common"').length - 1, 0, "detail border still branched in JSX");
});

// Detail built the set-bonus line inline in JSX beside resolved
// setBonus; resolve the line once with it.
test("detail resolves set bonus note once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(src.includes('const setBonusNote = setBonus ? `Set: ${setBonus.name}, ${setBonus.pieces} pieces. ${setBonus.text}` : "";'), "set bonus note not resolved once");
  assert.ok(src.includes('{setBonus && <p className="vm-sub">{setBonusNote}</p>}'), "detail does not read setBonusNote");
  assert.equal(src.split("Set: {setBonus.name}").length - 1, 0, "set bonus note still built in JSX");
});

// Detail built the food line inline in JSX beside resolved
// selFood/rawNote; resolve the line once.
test("detail resolves food note once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(src.includes("const foodNote = `Food: fills hunger by ${selFood}${rawNote}`;"), "food note not resolved once");
  assert.ok(src.includes('{edible && <p className="vm-sub">{foodNote}</p>}'), "food line does not read foodNote");
  assert.equal(src.split("Food: fills hunger by {selFood}").length - 1, 0, "food note still built in JSX");
});

// Bag foot built the hunger line inline in JSX beside resolved
// hungerState/hunger; resolve the line once.
test("bag resolves hunger note once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(src.includes("const hungerNote = `Hunger ${HUNGER_LABEL[hungerState]} · ${hunger}/${HUNGER_MAX}`;"), "hunger note not resolved once");
  assert.ok(src.includes("<span className={hungerClass}>{hungerNote}</span>"), "hunger stat does not read hungerNote");
  assert.equal(src.split("Hunger {HUNGER_LABEL[hungerState]}").length - 1, 0, "hunger note still built in JSX");
});

// Stats and bag foot each built the carry fraction inline in JSX beside
// resolved load/hasLoad; resolve it once for both.
test("bag resolves carry fraction once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(src.includes('const loadFrac = hasLoad ? `${load}/${LOAD_LIMIT}` : "";'), "carry fraction not resolved once");
  assert.ok(src.includes("{hasLoad && <span>{carryStat}</span>}"), "stats carry line does not read loadFrac");
  assert.ok(src.includes("<b>Carry weight</b> {loadFrac}{overloadedNote}"), "bag foot does not read loadFrac");
  assert.equal(src.split("Carry weight {load}/{LOAD_LIMIT}").length - 1, 0, "carry fraction still built in JSX");
});

// Bag stats built level/health/stamina/food/damage lines inline in JSX
// beside the resolved destructure; resolve each line once.
test("bag stats resolve lines once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(src.includes("const levelStat = `Level ${level} · ${xpLabel(xp, xpLo, xpHi).title}`;"), "level stat not resolved once");
  assert.ok(src.includes("const healthStat = `Health ${hp}/${maxHp}`;"), "health stat not resolved once");
  assert.ok(src.includes("const staminaStat = `Stamina ${Math.max(0, Math.min(maxStam, Math.ceil(stam)))}/${maxStam}`;"), "stamina stat not resolved once");
  assert.ok(src.includes("const foodStat = `Food ${hunger}/${HUNGER_MAX}`;"), "food stat not resolved once");
  assert.ok(src.includes("const damageStat = `Damage ${main?.dmg ?? ITEMS.wpn_fists.damage} · Defence ${defence}`;"), "damage stat not resolved once");
  assert.ok(src.includes("<span>{levelStat}</span>"), "level line does not read levelStat");
  assert.ok(src.includes("<span>{damageStat}</span>"), "damage line does not read damageStat");
  assert.equal(src.split("Level {level}").length - 1, 0, "level stat still built in JSX");
});

// Bag stats built carry/crowns lines inline in JSX beside resolved
// loadFrac/crowns; resolve each line once.
test("bag stats resolve carry and crowns once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(src.includes("const carryStat = `Carry weight ${loadFrac}`;"), "carry stat not resolved once");
  assert.ok(src.includes('const crownsStat = countLabel(crowns, "Crown");'), "crowns stat not resolved once");
  assert.ok(src.includes("{hasLoad && <span>{carryStat}</span>}"), "carry line does not read carryStat");
  assert.ok(src.includes("<span>{crownsStat}</span>"), "crowns line does not read crownsStat");
  assert.equal(src.split("Carry weight {loadFrac}").length - 1, 0, "carry stat still built in JSX");
});

// Bag stats built each set-bonus line inline in JSX beside resolved sets;
// resolve the notes once.
test("bag stats resolve set bonus notes once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(src.includes("const setNotes = sets.map(([k, { name, text }]) => ({ k, note: `${name}: ${text}` }));"), "set notes not resolved once");
  assert.ok(src.includes("{setNotes.map(({ k, note }) => ("), "set rows do not read setNotes");
  assert.ok(src.includes('<span key={k} className="vm-setbonus">{note}</span>'), "set row does not read note");
  assert.equal(src.split("{name}: {text}").length - 1, 0, "set note still built in JSX");
});

// Detail built rarity/tier and type lines inline in JSX beside resolved
// selRarity/selTier/selKind; resolve each once.
test("detail resolves rarity and kind once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(src.includes("const rarityNote = `${selRarity} · tier ${selTier}`;"), "rarity note not resolved once");
  assert.ok(src.includes("const kindLabel = KIND_LABEL[selKind as Kind] ?? selKind;"), "kind label not resolved once");
  assert.ok(src.includes('<p className="vm-rarity">{rarityNote}</p>'), "rarity line does not read rarityNote");
  assert.ok(src.includes("<dt>Type</dt><dd>{kindLabel}</dd>"), "type line does not read kindLabel");
  assert.equal(src.split("{selRarity} · tier {selTier}").length - 1, 0, "rarity note still built in JSX");
});

// Detail built the hotbar intro line inline in JSX beside resolved
// assignedNote; resolve the line once.
test("detail resolves hotbar intro once", () => {
  const src = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.ok(src.includes("const hotbarNote = `Hotbar — tap a slot to put this item there${assignedNote}.`;"), "hotbar intro not resolved once");
  assert.ok(src.includes('<p className="vm-sub">{hotbarNote}</p>'), "hotbar help does not read hotbarNote");
  assert.equal(src.split("put this item there{assignedNote}").length - 1, 0, "hotbar intro still built in JSX");
});
