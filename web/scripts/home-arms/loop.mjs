// The three weapons a player forges at home, played in Single Player on its own saved realm: a forge and an anvil are built and
// improved, all three are made there, each goes to the hand and is seen in third and first person, mid-blow and on the back;
// then they are put on the hotbar and swapped, the game is reloaded, one is put away for another, and the two not held are sold.
//   npm run mp:build && npx vite preview --outDir scripts/mp/.build/test --host 127.0.0.1 --port 4180 --strictPort
//   node scripts/home-arms/loop.mjs --url http://127.0.0.1:4180/ --out <folder>     PHONE=1  QUALITY=low|medium|high  BEFORE=1 (a build without these looks: pictures only)  SWAP=1 (no views: made, taken up, swapped, reloaded, sold)
// Set up, not played: the materials, level 8, and the way there. The game has no "take off" for a weapon: one is put away by taking up another, and only then can it be sold.
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { arg, open, tap } from "../lib/harness.mjs";

const out = arg("out", "/tmp/home-arms"), quality = process.env.QUALITY ?? "low", before = process.env.BEFORE === "1", phone = !!process.env.PHONE;
mkdirSync(out, { recursive: true });
const t0 = Date.now(), log = (...a) => console.log(`${((Date.now() - t0) / 1000).toFixed(0)}s`, ...a), counts = {};
const ARMS = [
  { name: "Hearthforged Blade", def: "wpn_home_forged_blade", look: "homeblade", slot: 5 },
  { name: "Riveted War Axe", def: "wpn_home_forged_axe", look: "homeaxe", slot: 7 },
  { name: "Ember-Tip Spear", def: "wpn_home_tongspear", look: "homespear", slot: 9 },
];
const h = await open({ url: arg("url", "http://127.0.0.1:4180/"), width: phone ? 844 : 1280, height: phone ? 390 : 720, touch: phone, quality, query: "?bench=1" });
const { page, V } = h;
let failed = false;
try {
  const until = async (fn, timeout = 60000, every = 250) => { for (const end = Date.now() + timeout; ;) { const v = await fn(); if (v || Date.now() > end) return v; await page.waitForTimeout(every); } };
  const has = async (what, test, timeout) => { assert.ok(await until(test, timeout), what); log("ok", what); };
  const click = (sel) => page.evaluate((x) => { const b = document.querySelector(x); if (!b || b.disabled) return false; b.click(); return true; }, sel);
  const carries = async (def) => (await V("state")).items.some((i) => i.startsWith(def + ":"));
  /** What the renderer draws of a look: in the hand, or slung on the back. */
  const drawn = async (look) => (await V("heavy", 9000)).filter((m) => m.name.startsWith(look)).length;
  const drawnOnly = async (look) => { for (const a of ARMS) if ((await drawn(a.look) > 0) !== (a.look === look)) return false; return true; };
  /** What the screen says is in hand: the item bar's marked slot, or the card where there is no bar. */
  const held = () => page.evaluate(() => document.querySelector(".vm-hot-slot.is-equipped")?.getAttribute("aria-label").split(",")[0] ?? document.querySelector(".vm-weapon")?.innerText.trim().split("\n")[0].trim() ?? "");
  const frames = async (n) => { const f = (await V("state")).frameN; await until(async () => (await V("state")).frameN >= f + n, 90000, 20); };
  const shot = async (name) => {
    await V("renderMin", 1);
    await V("setHour", 11);
    await frames(5);
    await page.screenshot({ path: join(out, name + ".png"), timeout: 120000 });
    const s = await V("perfSample");
    counts[name] = s.passes?.main ?? { calls: s.calls, tris: s.tris };
    log("shot", name, JSON.stringify(counts[name]));
    await V("renderMin", 30);
  };
  /** The hero with it, on Hearthfen's road, clear of the trees. */
  const views = async (look) => {
    if (process.env.SWAP) return;
    const sera = await V("npc", "sera"), to = Math.atan2(-3.4, -4.6) + 2.4;
    await V("teleport", sera.x + 3.4, sera.z + 4.6, "over");
    await V("camDistance", 2.1);
    await V("face", to, 0.04, to + Math.PI + 0.9);
    await shot(look + "-1-front");
    await click(".vm-eye");
    await V("face", to, 0.02, to);
    await shot(look + "-2-first-person");
    await click(".vm-eye");
    await V("face", to, 0.08, to + 0.55);
    await shot(look + "-3-behind");
    await V("face", to, 0.06, to - Math.PI / 2);
    await V("renderMin", 1);
    await V("swing", false);
    await frames(3);
    await page.screenshot({ path: join(out, look + "-4-blow.png"), timeout: 120000 });
    await V("renderMin", 30);
  };
  /** As the harness enters, in one step inside the page: its `fill` can hang on a creator screen that has just closed, and a saved hero is never made twice. */
  let made = false;
  const enter = async () => {
    await page.goto(arg("url", "http://127.0.0.1:4180/") + "?bench=1");
    await page.waitForSelector(".vm-title", { timeout: 180000 });
    await has(made ? "back in the world" : "in the world", async () => {
      const at = await page.evaluate((made) => {
        if (window.__veyr?.state?.().mode === "play") return "play";
        const press = (r) => { const b = [...document.querySelectorAll("button")].find((x) => !x.disabled && r.test(x.textContent.trim())); b?.click(); return !!b; };
        const name = document.querySelector(".vm-creator:not(.vm-select) input");
        if (name && !name.value) {
          Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(name, "Warden");
          name.dispatchEvent(new Event("input", { bubbles: true }));
        } else press(/^(Create|Wake in Hearthfen)$/) || press(/^(Continue|Play)$/) || (!made && press(/^(New Character|New World)/)) || press(/^Single Player/);
        return "";
      }, made).catch(() => "");
      await page.waitForTimeout(at ? 0 : 1000);
      return at === "play";
    }, 300000);
    made = true;
    await V("god", true);
    await V("renderMin", 30);
  };

  await enter();
  page.setDefaultTimeout(60000);
  await V("soloXp", 8);
  await V("teleport", 12.9, -35, "over");
  await V("face", Math.PI, 0.55);
  await V("camDistance", 10);
  await V("homesteadTestFund", [["mat_stone", 14], ["mat_copper", 7], ["mat_coal", 16], ["mat_iron", 25], ["mat_wood", 11]]);
  await V("renderMin", 6);
  await frames(8);

  // a forge and an anvil, set down where the pointer is (to the right: on a phone the panel covers the left)
  await click('[aria-label="Open homestead building"]') || await page.keyboard.press("KeyB");
  await page.waitForSelector(".vm-builder");
  for (const [name, x, z, n] of [["Home Forge", 13, -38, 1], ["Home Anvil", 15, -38, 2]]) {
    await has(`the ${name} is built`, async () => {
      if ((await page.getAttribute(".vm-builder", "data-piece-count")) === String(n)) return true;
      await click(`.vm-build-picker button[aria-label^="${name}"][aria-pressed="false"]`);
      const at = await V("homesteadScreen", x, z);
      await page.mouse.move(at.x, at.y);
      await page.mouse.move(at.x + 1, at.y);
      await page.waitForTimeout(700);
      await click('.vm-builder button[aria-label^="Place "]');
      await page.waitForTimeout(700);
      return false;
    });
  }
  await tap(page, "Exit build mode");
  const craftTab = async (x) => {
    await V("press", "close").catch(() => {});
    await V("teleport", x, -36.1, "over");
    await V("aim", x, -38);
    await V("soloPlace");
    await page.waitForTimeout(600);
    await until(async () => { if ((await V("state")).mode === "bag") return true; await V("press", "bag"); return false; });
    await tap(page, /^Craft/);
  };
  const make = async ({ name, def, look }) => {
    await has(`the ${name} is made and goes straight to the hand`, async () => {
      if (await carries(def)) return true;
      await click(`button[aria-label^="Craft ${name}:"]`);
      await page.waitForTimeout(500);
      return false;
    });
    await V("press", "close");
    if (!before) { await has("in its own look", async () => (await drawn(look)) > 0); }
  };
  await craftTab(13);
  await has("the forge is improved", async () => { if (await click('button[aria-label^="Upgrade Home Forge"]')) return false; return !(await page.$('button[aria-label^="Upgrade Home Forge"]')); });
  await shot("home-0-forge");
  await make(ARMS[0]);
  if (!before) assert.ok(await drawnOnly("homeblade"), "only the blade");
  await views("homeblade");
  await craftTab(13);
  await make(ARMS[2]);
  await views("homespear");
  await craftTab(15);
  await has("the anvil is improved", async () => { if (await click('button[aria-label^="Upgrade Home Anvil"]')) return false; return !(await page.$('button[aria-label^="Upgrade Home Anvil"]')); });
  await make(ARMS[1]);
  await views("homeaxe");

  /** Taken up from the bag, as a player does. */
  const wear = (a, picture) => has(`the ${a.name} is taken up from the bag`, async () => {
    const { mode } = await V("state");
    if (mode === "play" && (await held()) === a.name) return true;
    if (mode === "play") { await V("press", "bag"); await page.waitForTimeout(400); }
    if (!(await click(`.vm-item[aria-label*="${a.name}"]`))) { await tap(page, /^(Bag|Backpack)/, { optional: true }); return false; }
    await page.waitForTimeout(400);
    if (picture) { await shot(picture); picture = null; }
    await click(`button[aria-label="Equip ${a.name}"]`);
    await page.waitForTimeout(400);
    await V("press", "close");
    await page.waitForTimeout(400);
    return false;
  });
  await wear(ARMS[0], "home-1-bag");
  // put on the hotbar, if not there already ("before" ends here)
  if (before) { log("PASS (pictures only)"); await h.browser.close(); process.exit(0); }
  // where the player wants them, which is nowhere the game would put them by itself: slots 5, 7 and 9
  const slotOf = (name) => page.evaluate((n) => [...document.querySelectorAll(".vm-hot-slot")].findIndex((b) => b.getAttribute("aria-label").startsWith(n)) + 1, name);
  const inPlace = async () => { for (const a of ARMS) if ((await slotOf(a.name)) !== a.slot) return false; return true; };
  await V("press", "bag");
  for (const a of ARMS) await has(`the ${a.name} is put in slot ${a.slot} from the bag`, async () => {
    await click(`.vm-item[aria-label*="${a.name}"]`);
    await page.waitForTimeout(400);
    if (await page.$(`.vm-hot-pick button[aria-label^="Remove ${a.name} from hotbar slot ${a.slot}"]`)) return true;
    await click(`.vm-hot-pick button[aria-label^="Put ${a.name} in hotbar slot ${a.slot}"]`);
    await page.waitForTimeout(400);
    return false;
  });
  await page.evaluate(() => document.querySelector(".vm-hot-pick")?.scrollIntoView({ block: "center" }));
  await shot("home-1-assign");
  await V("press", "close");
  await has("all three stand in those slots", inPlace);
  const swap = (a) => has(`the hotbar swaps to the ${a.name}`, async () => { if ((await held()) === a.name) return true; await click(`.vm-hot-slot[aria-label^="${a.name}"]`); return false; });
  for (const a of [ARMS[1], ARMS[2], ARMS[0], ARMS[2]]) {
    await swap(a);
    if (!before) await has("and the hand shows it", async () => (await drawn(a.look)) > 0);
  }
  if (!before) await has("with the blade put away on the back", async () => (await drawn("homeblade")) > 0);
  const sera = await V("npc", "sera"), to = Math.atan2(-3.4, -4.6) + 2.4;
  await V("teleport", sera.x + 3.4, sera.z + 4.6, "over");
  await V("camDistance", 2.1);
  await V("face", to, 0.08, to + 0.55);
  await shot("home-2-on-the-back");
  await enter(); // loads the page afresh
  await has("after a reload the Ember-Tip Spear is still in hand", async () => (await held()) === "Ember-Tip Spear");
  if (!before) await has("in its own look", async () => (await drawn("homespear")) > 0);
  for (const a of ARMS) assert.ok(await carries(a.def), `${a.name} is still carried`);
  await V("camDistance", 2.1);
  await has("and all three are still in their slots", inPlace);
  await shot("home-3-reloaded");

  // put away: the axe is taken up, so the spear leaves the hand; then the two not held are sold
  await swap(ARMS[1]);
  await has("the hand shows the axe, and the blade, first along the bar, is on the back", async () => (await drawn("homeaxe")) === 1 && (await drawn("homeblade")) === 1 && (await drawn("homespear")) === 0);
  await shot("home-4-put-away");
  const c = await V("npc", "corrin");
  await V("teleport", c.x - 1, c.z, "over");
  await V("soloPlace");
  await has("Corrin's stall is open", async () => {
    const { mode } = await V("state");
    if (mode === "shop") return true;
    if (mode === "talk") { if (!(await click('button[aria-label^="Trade with"]'))) await click(".vm-talk"); await frames(3); return false; } // as a player taps: the line finishes, then the next one
    if (mode !== "play") await V("press", "close");
    const at = await V("npc", "corrin");
    await V("aim", at.x, at.z);
    await V("press", "interact");
    await frames(3); // one press, one answer, however slow the frames
    return false;
  }, 180000);
  await tap(page, /^Sell/);
  assert.ok(!(await page.$('button[aria-label^="Sell one Riveted War Axe "]')), "what is in hand is not for sale");
  for (const a of [ARMS[2], ARMS[0]]) {
    await has(`the ${a.name} is sold`, async () => { if (!(await carries(a.def))) return true; await click(`button[aria-label^="Sell one ${a.name} "]`); await page.waitForTimeout(500); return false; });
    await has("and no longer drawn, in hand or on the back", async () => (await drawn(a.look)) === 0);
  }
  await V("press", "close");
  await page.waitForTimeout(15000); // Single Player saves run a little behind the game: a reload in the very second of a sale undoes it, crowns and all
  await enter();
  await has("after a second reload the axe is in hand, in its own look", async () => (await held()) === ARMS[1].name && (await drawn("homeaxe")) > 0);
  for (const a of [ARMS[0], ARMS[2]]) { assert.ok(!(await carries(a.def)), `${a.name} stays sold`); assert.equal(await drawn(a.look), 0); }
  log("ok the other two stay gone");
  assert.deepEqual(h.errors.filter((e) => !/favicon|Failed to load resource/.test(e)), [], "no browser errors");
  log("PASS");
} catch (e) {
  failed = true;
  console.error(e);
  console.error((await V("state").catch(() => null))?.mode, await page.evaluate(() => [...document.querySelectorAll("button")].filter((b) => b.offsetParent).map((b) => b.getAttribute("aria-label") || b.innerText.trim()).join(" | ").slice(0, 1800)).catch(() => ""));
  await page.screenshot({ path: join(out, "failed.png") }).catch(() => {});
} finally {
  writeFileSync(join(out, "counts.json"), JSON.stringify(counts, null, 1));
  await h.browser.close();
}
process.exit(failed ? 1 : 0);
