// The backpack's sort, filter and pin loop in the real game, by touch, on Low. Needs Vite dev for the test fund.
//   node scripts/backpack-sort.mjs --url http://127.0.0.1:5173/ --out /tmp/bag [--width 390 --height 844] [--before 1]
// --before 1 only photographs the backpack, for a build without the sort bar.
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { arg, open } from "./lib/harness.mjs";

const out = arg("out", process.env.HOME + "/backpack-shots"); mkdirSync(out, { recursive: true });
const width = Number(arg("width", "390")), height = Number(arg("height", "844")), before = arg("before", "") === "1";
const { browser, page, enter, V, errors } = await open({ url: arg("url", "http://127.0.0.1:5173/"), width, height, touch: true, dpr: 2, query: "?bench=1&freeze=1&tier=low&seed=31", seed: 31 });
page.setDefaultTimeout(60000);
let failed = 0;
const check = (ok, what) => { console.log((ok ? "ok   " : "FAIL ") + what); if (!ok) failed++; };
// the panel fades in: photograph it once every finite animation is done
const settled = () => page.evaluate(() => Promise.all(document.getAnimations().filter((a) => a.effect?.getTiming().iterations !== Infinity).map((a) => a.finished.catch(() => {}))));
const shot = async (name) => { await settled(); await page.screenshot({ path: join(out, `${name}-${width}x${height}.png`), timeout: 120000 }); };
const FUND = [["mat_wood", 12], ["cons_bandage", 3], ["wpn_iron_pick", 1], ["mat_steel", 2], ["mat_flint", 9], ["wpn_copper_sword", 1], ["mat_leather", 4], ["mat_copper", 6], ["herb_marigold", 2], ["wpn_stone_knife", 1], ["mat_coal", 5]];
const tiles = () => page.evaluate(() => [...document.querySelectorAll(".vm-grid button.vm-item")].map((b) => b.getAttribute("aria-label").replace(/ ×.*|,.*/, "")));
const count = () => page.locator(".vm-bagcount").innerText();
const button = (name) => page.getByRole("button", { name, exact: true });
const openBag = async () => { await page.evaluate(() => [...document.querySelectorAll("button")].find((b) => b.getAttribute("aria-label") === "Bag").click()); await page.locator(".vm-grid").waitFor(); };
const category = (label) => page.getByRole("group", { name: "Item categories" }).getByRole("button", { name: new RegExp(`^${label}, `) }).tap();
const tile = (name) => page.locator(".vm-grid").getByRole("button", { name: new RegExp(`^${name}( ×|,|$)`) }).tap();
const held = async () => JSON.stringify((await V("state")).items.slice().sort());
try {
  await enter("Pack Check");
  await V("homesteadTestFund", FUND);
  await openBag();
  await page.waitForFunction((n) => document.querySelectorAll(".vm-grid button.vm-item").length >= n, FUND.length);
  if (before) { await shot("before"); }
  else {
    const start = await held(), found = await tiles();
    await shot("1-found");
    check((await count()) === `${found.length} items`, `the count covers everything carried ("${await count()}")`);
    await button("Sort by name").tap();
    const names = await tiles();
    check(names.join() === [...found].sort((a, b) => a.localeCompare(b, "en")).join(), `by name: ${names.join(", ")}`);
    await button("Sort by type").tap();
    const typed = await tiles();
    check(typed.slice(0, 3).join() === "Copper Sword,Iron Pick,Stone Knife" && typed[3] === "Bandage", `by type: ${typed.join(", ")}`);
    check(await page.locator(".vm-bagpin").isDisabled(), "nothing selected, nothing to pin");
    await tile("Flint"); await button("Pin Flint").tap();
    await tile("Bandage"); await button("Pin Bandage").tap();
    check((await tiles()).slice(0, 2).join() === "Flint,Bandage", "pinned items lead, first pinned first");
    check((await count()).endsWith("· 2 pinned"), `the count says so ("${await count()}")`);
    await shot("2-type-pinned");
    await button("Sort by name").tap();
    check((await tiles()).slice(0, 2).join() === "Flint,Bandage", "they stay put when the sort changes");
    await category("Resources");
    const res = await tiles();
    check(res[0] === "Flint" && !res.includes("Bandage"), `filtered to resources, its pinned item still first: ${res.join(", ")}`);
    check((await count()) === `${res.length} of ${found.length} items · 1 pinned`, `filtered count ("${await count()}")`);
    await shot("3-resources");
    await category("Quest");
    check((await tiles()).length === 0 && /No quest items here/.test(await page.locator(".vm-bagnone").innerText()), "an empty category says what is missing");
    await shot("4-empty");
    await button(`Show all ${found.length}`).tap();
    check((await tiles()).length === found.length, "Show all brings everything back");
    const small = await page.evaluate(() => [...document.querySelectorAll(".vm-bagbox button, .vm-bag-cats button")].map((b) => [(b.getAttribute("aria-label") || b.textContent), b.getBoundingClientRect()]).filter(([, r]) => r.width < 43.95 || r.height < 43.95).map(([n, r]) => `${n} ${r.width.toFixed(0)}×${r.height.toFixed(0)}`));
    check(small.length === 0, `sort, pin, category and item buttons are at least 44px (${small.join("; ") || "all"})`);
    const cut = await page.evaluate(() => [...document.querySelectorAll(".vm-bag-cats button")].filter((b) => { const n = b.querySelector("em").getBoundingClientRect(), r = b.getBoundingClientRect(); return !n.width || n.right > r.right - 2; }).map((b) => b.getAttribute("aria-label")));
    check(cut.length === 0, `every category shows its count (${cut.join("; ") || "all"})`);
    const box = await page.evaluate(() => { const g = document.querySelector(".vm-grid").getBoundingClientRect(), b = document.querySelector(".vm-bagbar"), p = document.querySelector(".vm-panel.bag"); return { rows: g.height / document.querySelector(".vm-grid .vm-item").getBoundingClientRect().height, bar: b.scrollWidth - b.clientWidth, panel: p.scrollWidth - p.clientWidth }; });
    check(box.rows >= 2 && box.bar <= 0 && box.panel <= 0, `at least two rows of items show and nothing is cut off (${box.rows.toFixed(1)} rows)`);
    check((await held()) === start, "the inventory itself never changed");
    await page.waitForTimeout(4000); // Single Player writes its save a moment after the last change
    await enter("Pack Check"); await openBag();
    await page.waitForFunction((n) => document.querySelectorAll(".vm-grid button.vm-item").length >= n, FUND.length);
    check((await tiles()).slice(0, 2).join() === "Flint,Bandage" && (await count()).endsWith("· 2 pinned"), "pins are back after a reload");
    check((await button("Sort by name").getAttribute("aria-pressed")) === "true", "and so is the sort");
    await shot("5-after-reload");
    await tile("Flint"); await button("Unpin Flint").tap();
    check((await tiles())[0] === "Bandage" && (await count()).endsWith("· 1 pinned"), "unpinning puts it back in the sort");
  }
  check(errors.length === 0, `no page errors (${errors.slice(0, 2).join(" | ")})`);
} finally { await browser.close(); }
console.log(failed ? `${failed} FAILED` : `PASS backpack sort, filter and pin ${width}×${height}`);
process.exit(failed ? 1 : 0);
