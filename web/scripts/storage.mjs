// Backpack, chest and hotbar acceptance checks in the real game (Single Player).
//   node scripts/storage.mjs [--url http://127.0.0.1:5173/] [--out dir]
// Runs on Vite dev: it funds the homestead and builds a chest through the DEV hooks, as homestead-forge does.
// 1 fill the backpack to 20 · 2 gather when full (the yield drops on the ground) · 3 one item to a chest · 4 a whole stack to a chest
// 5 take items back · 6 backpack ↔ hotbar · 7 no eighth hotbar item · 8 a full destination refuses
// 9 save and reload keep backpack, chest and hotbar · 10 nothing lost or copied (rapid clicks too)
// 11 equipping, crafting and gathering still work
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { arg, open, tap } from "./lib/harness.mjs";

const out = arg("out", process.env.HOME + "/storage-shots");
mkdirSync(out, { recursive: true });
const url = arg("url", "http://127.0.0.1:5173/");
const width = Number(arg("width", "1280"));
const height = Number(arg("height", "720"));
const { browser, page, V, settle, enter, errors } = await open({ url, width, height, query: "?bench=1&tier=low&seed=31", seed: 31 });
// No ?freeze=1 here (test 11 gathers, which needs game time), so the software renderer in a cloud
// container competes with the Solo DB worker: one chest placement measured 73 s there. Waits are long;
// every assertion stays exact.
page.setDefaultTimeout(300000);
let failed = 0;
const check = (ok, what) => { console.log((ok ? "ok   " : "FAIL ") + what); if (!ok) failed++; };
const shot = (name) => page.screenshot({ path: join(out, `${name}-${width}x${height}.png`), timeout: 120000 });
const render = async () => { await V("arrive"); await settle(30); };

const dialog = () => page.getByRole("dialog", { name: "Storage chest" });
/** every slot on one side of the open chest screen, by item name: { name: count } */
const side = (where) => page.evaluate((where) => {
  const out = {};
  for (const b of document.querySelectorAll(".vm-storage button[aria-label]")) {
    const m = (b.getAttribute("aria-label") || "").match(new RegExp(`^(.+?)(?: ×(\\d+))?(?: \\(runed\\))? in ${where}(?:,|$)`));
    if (m) out[m[1]] = (out[m[1]] ?? 0) + Number(m[2] ?? 1);
  }
  return out;
}, where);
const bagSide = () => side("your backpack");
const chestSide = () => side("the chest");
const total = async () => {
  const sum = { ...(await bagSide()) };
  for (const [k, n] of Object.entries(await chestSide())) sum[k] = (sum[k] ?? 0) + n;
  return sum;
};
/** the same items in the same numbers, whatever the order */
const same = (a, b) => JSON.stringify(Object.entries(a).sort()) === JSON.stringify(Object.entries(b).sort());
const counts = async () => page.evaluate(() => ({
  bag: document.querySelector('[data-testid="bag-count"]')?.textContent ?? "",
  chest: document.querySelector('[data-testid="chest-count"]')?.textContent ?? "",
}));
const idle = () => page.waitForFunction(() => document.querySelector(".vm-storage")?.getAttribute("data-busy") === "false");
const news = () => page.evaluate(() => document.querySelector(".vm-store-news")?.textContent ?? "");
const hotbar = () => page.evaluate(() => [...document.querySelectorAll(".vm-store-hotslot")].map((b) => b.getAttribute("title")));
const pickBag = (name) => tap(page, new RegExp(`^${name}( ×\\d+)? in your backpack(,.*)?$`));
const pickChest = (name) => tap(page, new RegExp(`^${name}( ×\\d+)? in the chest$`));
const openChest = async () => {
  await V("teleport", 11, -36.1, "over");
  await V("aim", 11, -38);
  await render();
  await page.keyboard.press("KeyE");
  await dialog().waitFor();
  await idle();
};
const closeChest = async () => { await tap(page, "Close Storage chest"); await dialog().waitFor({ state: "detached" }); };
/** waits until the chest screen shows `name` with n on `where`, or gone when n is 0 */
const until = (where, name, n) => page.waitForFunction(([where, name, n]) => {
  let got = 0;
  for (const b of document.querySelectorAll(".vm-storage button[aria-label]")) {
    const m = (b.getAttribute("aria-label") || "").match(new RegExp(`^(.+?)(?: ×(\\d+))?(?: \\(runed\\))? in ${where}(?:,|$)`));
    if (m && m[1] === name) got += Number(m[2] ?? 1);
  }
  return got === n;
}, [where, name, n]);

try {
  await enter("Storage Check");
  await V("setHour", 13.5);
  await V("teleport", 12.9, -35, "over");
  await V("face", Math.PI, 0.55);
  await V("camDistance", 10);
  await render();
  await V("homesteadTestFund", [["mat_wood", 12], ["mat_iron", 2], ["mat_fibre", 6]]);

  // build a chest beside the plot centre
  await page.keyboard.press("KeyB");
  await page.getByRole("region", { name: "Homestead building" }).waitFor();
  await tap(page, /^Chest: /);
  const point = await V("homesteadScreen", 11, -38);
  await page.mouse.move(point.x, point.y);
  await V("arrive");
  await page.waitForFunction(() => document.querySelector(".vm-builder")?.getAttribute("data-valid") === "true");
  await tap(page, "Place Chest");
  await page.waitForFunction(() => document.querySelector(".vm-builder")?.getAttribute("data-piece-count") === "1");
  await tap(page, "Exit build mode");

  await openChest();
  const start = await total();
  const wood = (await bagSide()).Wood;
  check(wood >= 2, `the backpack holds wood to move (${wood})`);
  check(/^\d+ \/ 20 slots$/.test((await counts()).bag), `the chest screen shows backpack slots out of 20 (${(await counts()).bag})`);
  check((await counts()).chest === "0 / 16 slots", `the chest shows its 16 slots, all free (${(await counts()).chest})`);
  await shot("01-chest-open");

  // 3: one item into the chest
  await pickBag("Wood");
  await tap(page, /^Store 1 /);
  await until("the chest", "Wood", 1);
  await idle();
  check((await bagSide()).Wood === wood - 1, `3 stored one wood: backpack ${wood} → ${(await bagSide()).Wood}`);
  check(/Stored Wood/.test(await news()), `3 the screen says so ("${await news()}")`);
  // 4: the rest of the stack
  await tap(page, /^Store all /);
  await until("the chest", "Wood", wood);
  await idle();
  check(!(await bagSide()).Wood && (await chestSide()).Wood === wood, `4 stored the whole stack: chest wood ${(await chestSide()).Wood}`);
  await shot("02-stack-stored");
  // 5: back again, one then the rest
  await pickChest("Wood");
  await tap(page, /^Take 1 /);
  await until("your backpack", "Wood", 1);
  await idle();
  await tap(page, /^Take all /);
  await until("your backpack", "Wood", wood);
  await idle();
  check(!(await chestSide()).Wood && (await bagSide()).Wood === wood, `5 took it all back: backpack wood ${(await bagSide()).Wood}`);

  // 10: rapid clicks move each item once
  await pickBag("Wood");
  await page.evaluate(() => { const b = [...document.querySelectorAll(".vm-storage button")].find((x) => x.textContent === "Store 1"); for (let i = 0; i < 6; i++) b?.click(); });
  await page.waitForTimeout(400);
  await idle();
  const rapid = await total();
  check(same(rapid, start), `10 six fast clicks lose and copy nothing (wood ${rapid.Wood} = ${start.Wood}; chest ${(await chestSide()).Wood ?? 0})`);
  await pickChest("Wood").catch(() => {});
  if ((await chestSide()).Wood) { await tap(page, /^Take all /); await until("the chest", "Wood", 0); await idle(); }

  // 6: backpack ↔ hotbar
  await closeChest();
  await V("give", "wpn_copper_pick", 1);
  await settle(4);
  await openChest();
  await pickBag("Copper Pick");
  await tap(page, "Put Copper Pick in hotbar slot 7");
  await page.waitForFunction(() => document.querySelectorAll(".vm-store-hotslot")[6]?.getAttribute("title") === "Copper Pick");
  check((await hotbar())[6] === "Copper Pick", `6 the copper pick went on hotbar slot 7 (${(await hotbar()).join(", ")})`);
  await tap(page, "Take Copper Pick off hotbar slot 7");
  await page.waitForFunction(() => document.querySelectorAll(".vm-store-hotslot")[6]?.getAttribute("title") === "Slot 7");
  check((await hotbar())[6] === "Slot 7" && (await bagSide())["Copper Pick"] === 1, "6 taken off the hotbar, it is still in the backpack");

  // 7: seven slots and no eighth
  await closeChest();
  const usable = ["wpn_copper_sword", "wpn_stone_knife", "wpn_ash_staff", "wpn_graveiron_axe", "wpn_graveiron_dagger", "cons_bread", "cons_jerky"];
  for (const id of usable) await V("give", id, 1);
  await settle(4);
  await openChest();
  const names = ["Copper Sword", "Stone Knife", "Ash Staff", "Grave Iron Axe", "Grave Iron Dirk", "Harrenvale Loaf", "Smoked Jerky"];
  for (let i = 0; i < 7; i++) {
    await pickBag(names[i]);
    await tap(page, `Put ${names[i]} in hotbar slot ${i + 1}.*`);
    await page.waitForFunction(([i, n]) => document.querySelectorAll(".vm-store-hotslot")[i]?.getAttribute("title") === n, [i, names[i]]);
  }
  const seven = await hotbar();
  check(seven.length === 7 && seven.every((t, i) => t === names[i]), `7 seven slots, all filled (${seven.join(", ")})`);
  await pickBag("Copper Pick");
  check(await page.evaluate(() => document.querySelectorAll(".vm-store-hotslot").length) === 7, "7 there is no eighth hotbar slot to put the copper pick in");
  await tap(page, "Put Copper Pick in hotbar slot 7.*");
  await page.waitForFunction(() => document.querySelectorAll(".vm-store-hotslot")[6]?.getAttribute("title") === "Copper Pick");
  const after = await hotbar();
  check(after.filter((t) => !/^Slot /.test(t)).length === 7 && (await bagSide())["Smoked Jerky"] === 1,
    `7 an eighth item replaces slot 7; still seven on the bar, the jerky stays in the backpack (${after.join(", ")})`);
  await shot("03-hotbar-seven");

  // 8a: a full chest refuses with the reason
  const before8 = await total();
  // one wood and one fibre go in first, so later the rest of each stack can join them and free a backpack slot
  for (const name of ["Wood", "Fibre"]) {
    await pickBag(name);
    await tap(page, /^Store 1 /);
    await until("the chest", name, 1);
    await idle();
  }
  const keep = ["Wood", "Fibre", "Copper Pick", ...names];
  for (const name of Object.keys(await bagSide())) {
    if ((await counts()).chest === "16 / 16 slots") break;
    if (keep.includes(name)) continue;
    const locked = await page.evaluate((n) => [...document.querySelectorAll(".vm-storage button[aria-label]")].some((b) => (b.getAttribute("aria-label") || "").startsWith(n) && b.getAttribute("aria-label").includes("stays with you")), name);
    if (locked) continue;
    await pickBag(name);
    await tap(page, /^Store all /);
    await until("the chest", name, before8[name]);
    await idle();
  }
  if ((await counts()).chest !== "16 / 16 slots") {
    const fillers = ["mat_bone", "mat_leather", "mat_copper", "mat_coal", "mat_wheat", "mat_tin", "mat_silver", "mat_gold", "gem_amethyst", "gem_sapphire", "gem_ruby", "mat_oak", "mat_brick", "mat_glass", "mat_plank", "mat_tallow"];
    for (const id of fillers) {
      if ((await counts()).chest === "16 / 16 slots") break;
      await closeChest();
      await V("give", id, 1);
      await settle(2);
      await openChest();
      const bag = await bagSide();
      const name = Object.keys(bag).find((k) => !(k in before8));
      if (!name) continue;
      before8[name] = bag[name];
      await pickBag(name);
      await tap(page, /^Store all /);
      await until("the chest", name, bag[name]);
      await idle();
    }
  }
  check((await counts()).chest === "16 / 16 slots", `8 the chest is full (${(await counts()).chest})`);
  await pickBag("Copper Pick");
  const blocked = await page.evaluate(() => [...document.querySelectorAll(".vm-store-actions button")].filter((b) => /^Store/.test(b.textContent)).every((b) => b.disabled));
  const reason = await page.evaluate(() => document.querySelector(".vm-store-actions em")?.textContent ?? "");
  check(blocked && /No room in this chest \(16\/16 slots\)/.test(reason), `8 a full chest refuses a new kind and says why ("${reason}")`);
  await shot("04-chest-full");

  // 1: fill the backpack to 20 slots
  const spare = ["mat_stone", "mat_steel", "mat_meat", "mat_hound_hide", "mat_bronze_bar", "mat_silver_bar", "mat_gold_bar", "mat_ironwood", "mat_black_iron", "herb_marigold", "herb_rotcap", "herb_widowsveil", "mat_grave_dust", "mat_ember_shard", "mat_boar_haunch", "mat_grave_iron", "mat_ruined_banner", "mat_boe_fang", "mat_king_marrow"];
  await closeChest();
  for (const id of spare) {
    await openChest();
    const used = Number((await counts()).bag.split("/")[0]);
    await closeChest();
    if (used >= 20) break;
    await V("give", id, 1);
    await settle(2);
  }
  await openChest();
  check((await counts()).bag === "20 / 20 slots", `1 the backpack holds 20 slots (${(await counts()).bag})`);
  check(await page.evaluate(() => document.querySelector('[data-testid="bag-count"]').classList.contains("is-full")), "1 the count is marked full");

  // 8b: a full backpack refuses a withdraw of a new kind, with the reason, and the chest keeps it
  const bagNow = await bagSide();
  const newKind = Object.keys(await chestSide()).find((k) => !(k in bagNow));
  check(!!newKind, `8 the chest holds a kind the backpack has none of (${newKind})`);
  const chestBefore = await chestSide();
  await pickChest(newKind);
  await tap(page, /^Take 1 /);
  await page.waitForFunction(() => /backpack is full/.test(document.querySelector(".vm-store-news")?.textContent ?? ""));
  await idle();
  check(/Your backpack is full \(20\/20 slots\)/.test(await news()), `8 taking into a full backpack is refused: "${await news()}"`);
  check(JSON.stringify(await chestSide()) === JSON.stringify(chestBefore), `8 the chest still holds the ${newKind}`);
  await shot("05-backpack-full");

  // 2: gathering with a full backpack: the flint lands on the ground (terrain overflow) and nothing is lost
  await closeChest();
  const flint = await V("nodes", "flint");
  const s0 = await V("state");
  const near = flint.filter((n) => n.left > 0).sort((a, b) => Math.hypot(a.x - s0.x, a.z - s0.z) - Math.hypot(b.x - s0.x, b.z - s0.z))[0];
  check(!!near, "2 a flint node to gather from");
  const flintHad = (await V("state")).items.filter((s) => s.startsWith("mat_flint:")).length;
  await V("teleport", near.x + 1.2, near.z, "over");
  await V("aim", near.x, near.z);
  await render();
  check(/Gather Flint/.test(await V("prompt")), `2 standing at the flint node ("${await V("prompt")}")`);
  check(flintHad === 0, `2 the backpack holds no flint to top up (${flintHad} stacks)`);
  await V("interact");
  const spent = await page.waitForFunction(([id, left]) => window.__veyr.nodes("flint").find((n) => n.id === id)?.left === left - 1, [near.id, near.left]).then(() => true, () => false);
  check(spent, `2 the gather went ahead: the node gave one flint (${near.left} → ${(await V("nodes", "flint")).find((n) => n.id === near.id)?.left})`);
  const onGround = await page.waitForFunction(() => /^Pick up 1 × Flint$/.test(window.__veyr.prompt()), null, { timeout: 120000 }).then(() => true, () => false);
  check(onGround, `2 the flint lies on the ground to pick up ("${await V("prompt")}")`);
  const flintNow = (await V("state")).items.filter((s) => s.startsWith("mat_flint:")).length;
  check(flintNow === flintHad, `2 nothing went into the full backpack (flint stacks ${flintHad} → ${flintNow})`);
  await openChest();
  check((await counts()).bag === "20 / 20 slots", `2 the backpack is still full (${(await counts()).bag})`);
  await shot("06-flint-on-ground");
  await closeChest();

  // 9 and 10: save, reload, compare
  await openChest();
  const saved = { bag: await bagSide(), chest: await chestSide(), hot: await hotbar(), counts: await counts() };
  await closeChest();
  await page.waitForTimeout(2500);
  await enter("Storage Check");
  await V("setHour", 13.5);
  await V("face", Math.PI, 0.55);
  await V("camDistance", 10);
  await openChest();
  const back = { bag: await bagSide(), chest: await chestSide(), hot: await hotbar(), counts: await counts() };
  check(same(back.bag, saved.bag), `9 the backpack came back the same after a reload (${back.counts.bag})`);
  check(same(back.chest, saved.chest), `9 the chest came back the same (${back.counts.chest})`);
  check(JSON.stringify(back.hot) === JSON.stringify(saved.hot), `9 the hotbar came back the same (${back.hot.join(", ")})`);
  const end = await total();
  const lost = Object.keys(start).filter((k) => (end[k] ?? 0) !== start[k]);
  check(lost.length === 0, `10 everything held at the start is still held, once (${lost.join(", ") || "no differences"})`);
  await shot("06-after-reload");

  // 11: make room by moving the rest of the wood to the wood already in the chest
  await pickBag("Wood");
  await tap(page, /^Store all /);
  await until("your backpack", "Wood", 0);
  await idle();
  check((await counts()).bag === "19 / 20 slots", `11 room made (${(await counts()).bag})`);
  await closeChest();
  await page.getByRole("button", { name: "Bag", exact: true }).evaluate((b) => b.click());
  await page.locator(".vm-pack").waitFor();
  const footer = await page.evaluate(() => document.querySelector('[data-testid="bag-slots"]')?.textContent ?? "");
  check(/Backpack \d+\/20 slots/.test(footer), `the backpack screen shows its slots ("${footer}")`);
  await shot("07-backpack-screen");
  await tap(page, /^Copper Sword(, .*)?$/);
  const hadSword = (await V("state")).items.includes("wpn_copper_sword:1");
  await tap(page, "Equip Copper Sword");
  await page.waitForFunction(() => [...document.querySelectorAll(".vm-item.eq")].some((b) => /^Copper Sword(, .*)?, equipped$/.test(b.getAttribute("aria-label") ?? ""))).catch(() => {});
  check(hadSword && await page.evaluate(() => [...document.querySelectorAll(".vm-item.eq")].some((b) => /^Copper Sword(, .*)?, equipped$/.test(b.getAttribute("aria-label") ?? ""))), "11 equipping the copper sword still works");
  await page.locator(".vm-tabs").getByRole("button", { name: /^Craft/ }).evaluate((b) => b.click());
  const bandage = page.locator(".vm-craft").filter({ hasText: "Bandage" }).first();
  await bandage.scrollIntoViewIfNeeded();
  const bandagesBefore = (await V("state")).items.filter((s) => s.startsWith("cons_bandage:")).reduce((n, s) => n + Number(s.split(":")[1]), 0);
  await bandage.getByRole("button", { name: "Craft" }).evaluate((b) => b.click());
  await page.waitForFunction((n) => window.__veyr.state().items.filter((s) => s.startsWith("cons_bandage:")).reduce((a, s) => a + Number(s.split(":")[1]), 0) > n, bandagesBefore);
  check(true, "11 crafting a bandage by hand still works");
  await tap(page, "Close");
  await openChest();
  await pickBag("Fibre");
  await tap(page, /^Store all /);
  await until("your backpack", "Fibre", 0);
  await idle();
  check(Number((await counts()).bag.split("/")[0]) < 20, `11 room for a new stack again (${(await counts()).bag})`);
  await closeChest();
  await V("teleport", near.x + 1.2, near.z, "over");
  await V("aim", near.x, near.z);
  await render();
  const flintOf = () => page.evaluate(() => window.__veyr.state().items.filter((s) => s.startsWith("mat_flint:")).reduce((a, s) => a + Number(s.split(":")[1]), 0));
  // the flint that fell on the ground in test 2 is still there, and now there is room for it
  check(/^Pick up 1 × Flint$/.test(await V("prompt")), `11 the flint from test 2 is still on the ground ("${await V("prompt")}")`);
  const groundBefore = await flintOf();
  await V("interact");
  const claimed = await page.waitForFunction((n) => window.__veyr.state().items.filter((s) => s.startsWith("mat_flint:")).reduce((a, s) => a + Number(s.split(":")[1]), 0) === n + 1, groundBefore).then(() => true, () => false);
  check(claimed, `11 picked up once there is room (flint ${groundBefore} → ${await flintOf()})`);
  await render();
  const flintBefore = await flintOf();
  check(/Gather Flint/.test(await V("prompt")), `11 the node is next ("${await V("prompt")}")`);
  await V("interact");
  const gathered = await page.waitForFunction((n) => window.__veyr.state().items.filter((s) => s.startsWith("mat_flint:")).reduce((a, s) => a + Number(s.split(":")[1]), 0) > n, flintBefore).then(() => true, () => false);
  const why = await page.evaluate(() => document.querySelector(".vm-toast")?.textContent ?? "");
  check(gathered, `11 gathering flint with room in the backpack still works (prompt "${await V("prompt")}", toast "${why}")`);
  check(errors.length === 0, `no page errors (${errors.slice(0, 3).join(" | ")})`);
} catch (error) {
  console.log("FAIL " + (error?.stack ?? error));
  failed++;
  await shot("error").catch(() => {});
} finally {
  await browser.close();
}
console.log(failed ? `${failed} FAILED` : "PASS storage: backpack 20, chest both ways, hotbar 7, save and reload");
process.exit(failed ? 1 : 0);
