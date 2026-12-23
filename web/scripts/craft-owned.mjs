// The crafting list's "craftable now" and "carrying" loop in the real game, by touch, on Low. Needs Vite dev for the test fund.
//   node scripts/craft-owned.mjs --url http://127.0.0.1:5173/ --out /tmp/craft [--width 390 --height 844] [--rows 4] [--before 1]
// --rows is how many recipes must show without scrolling.
// --before 1 only photographs the screen, for a build without the feature.
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { arg, open } from "./lib/harness.mjs";

const out = arg("out", process.env.HOME + "/craft-shots"); mkdirSync(out, { recursive: true });
const width = Number(arg("width", "390")), height = Number(arg("height", "844")), before = arg("before", "") === "1", rowsMin = Number(arg("rows", "4"));
const { browser, page, enter, V, errors } = await open({ url: arg("url", "http://127.0.0.1:5173/"), width, height, touch: true, dpr: 2, query: "?bench=1&freeze=1&tier=low&seed=31", seed: 31 });
page.setDefaultTimeout(60000);
let failed = 0;
const check = (ok, what) => { console.log((ok ? "ok   " : "FAIL ") + what); if (!ok) failed++; };
const shot = async (name) => {
  // the panel fades in: photograph it once every finite animation is done
  await page.evaluate(() => Promise.all(document.getAnimations().filter((a) => a.effect?.getTiming().iterations !== Infinity).map((a) => a.finished.catch(() => {}))));
  await page.screenshot({ path: join(out, `${name}-${width}x${height}.png`), timeout: 120000 });
};
const held = async (id) => (await V("state")).items.filter((s) => s.startsWith(id + ":")).reduce((a, s) => a + Number(s.split(":")[1]), 0);
const openCraft = async () => {
  await page.evaluate(() => [...document.querySelectorAll("button")].find((b) => b.getAttribute("aria-label") === "Bag").click());
  await page.locator(".vm-tabs").getByRole("button", { name: /^Craft/ }).evaluate((e) => e.click());
  await page.locator(".vm-craft").first().waitFor();
};
const rows = () => page.evaluate(() => [...document.querySelectorAll(".vm-craft")].map((r) => ({ name: r.querySelector("b").textContent, tags: [...r.querySelectorAll(".vm-craft-tags i")].map((t) => t.textContent), ready: !!r.querySelector(".is-ready"), button: !r.querySelector(".vm-mbtn").disabled })));
/** Recipes whose whole row shows without scrolling. */
const inView = () => page.evaluate(() => { const l = document.querySelector(".vm-crafts"), b = l.getBoundingClientRect(); l.scrollTop = 0; return [...l.querySelectorAll(".vm-craft")].filter((r) => { const q = r.getBoundingClientRect(); return q.top >= b.top - 1 && q.bottom <= b.bottom + 1; }).length; });
const bandage = async () => (await rows()).find((r) => r.name === "Bandage");
const show = page.getByRole("group", { name: "Show recipes" });
const count = async (label) => Number(await show.getByRole("button", { name: new RegExp(`^${label}, `) }).locator("em").innerText());
try {
  await enter("Craft Check");
  await V("homesteadTestFund", [["mat_fibre", 4], ["mat_wood", 6], ["mat_iron", 1], ["mat_coal", 3], ["mat_copper", 4], ["mat_flint", 1]]);
  await openCraft();
  const visible = await inView();
  console.log(`     ${visible} recipes in view`);
  if (before) await shot("before");
  else {
    await page.waitForFunction(() => document.querySelector(".vm-craft .is-ready"));
    const all = await rows(), can = all.filter((r) => r.ready);
    console.log(all.map((r) => `     ${r.name}: ${r.tags.join(" | ")}`).join("\n"));
    check(all.every((r) => r.ready === r.button), "\"Craftable now\" is shown exactly where the Craft button works");
    check(can.length > 0 && can.length < all.length && all.some((r) => /^Missing \d/.test(r.tags[0])), `${can.length} of ${all.length} craftable, the rest say why not`);
    check((await count("All")) === all.length && (await count("Craftable now")) === can.length, "both counts match the list");
    check(visible >= rowsMin, `at least ${rowsMin} recipes show without scrolling (${visible})`);
    await shot("1-all");
    await show.getByRole("button", { name: /^Craftable now/ }).tap();
    check((await rows()).map((r) => r.name).join() === can.map((r) => r.name).join(), `filtered to ${can.map((r) => r.name).join(", ")}`);
    const had = await held("cons_bandage"), fibre = await held("mat_fibre");
    await page.locator(".vm-craft").filter({ hasText: "Bandage" }).locator(".vm-craft-pick").tap();
    const need = Number((await page.locator(".vm-needs li b").first().innerText()).split("/")[1]), times = Math.floor(fibre / need);
    const own = page.locator(".vm-craft-own");
    check((await own.innerText()) === (had ? `Carrying ${had}` : "None carried"), `details say "${await own.innerText()}"`);
    await shot("2-craftable");
    for (let k = 1; k < times; k++) await page.getByRole("button", { name: "One more" }).tap();
    await page.locator(".vm-craft-go").tap();
    await page.waitForFunction((t) => document.querySelector(".vm-craft-own")?.textContent === t, `Carrying ${had + times}`).catch(() => {});
    const b = await bandage();
    check((await held("cons_bandage")) === had + times && (await own.innerText()) === `Carrying ${had + times}` && b?.tags.includes(`Carrying ${had + times}`), `made ${times}: the row and the details both say "${await own.innerText()}"`);
    check(b?.tags[0] === "Missing 1 material" && (await page.locator(".vm-craft.on b").innerText()) === "Bandage", "with the fibre gone it says so, and stays the picked recipe");
    await shot("3-made");
    await page.getByRole("group", { name: "Recipe categories" }).getByRole("button", { name: /^Armour/ }).tap();
    if ((await rows()).length === 0) { check(/Nothing here can be made|No recipes/.test(await page.locator(".vm-crafts > .vm-sub").first().innerText()), "an empty list says what to do"); await shot("4-empty"); }
    const layout = await page.evaluate(() => {
      const list = document.querySelector(".vm-crafts");
      return { small: [...document.querySelectorAll(".vm-craftbook button")].map((e) => [e.getAttribute("aria-label") || e.textContent, e.getBoundingClientRect()]).filter(([, r]) => r.width < 43.95 || r.height < 43.95).map(([n]) => n), over: list.scrollWidth - list.clientWidth, page: document.documentElement.scrollWidth - innerWidth };
    });
    check(layout.small.length === 0, `every crafting button is at least 44px (${layout.small.join("; ") || "all"})`);
    check(layout.over <= 0 && layout.page <= 0, "nothing is cut off sideways");
    await page.waitForTimeout(4000); // Single Player writes its save a moment after the last change
    await enter("Craft Check"); await openCraft();
    await page.waitForFunction((t) => [...document.querySelectorAll(".vm-craft-tags i")].some((e) => e.textContent === t), `Carrying ${had + times}`).catch(() => {});
    check((await bandage())?.tags.includes(`Carrying ${had + times}`), "the carried count is right after a reload");
  }
  check(errors.length === 0, `no page errors (${errors.slice(0, 2).join(" | ")})`);
} finally { await browser.close(); }
console.log(failed ? `${failed} FAILED` : `PASS crafting, craftable now and carried ${width}×${height}`);
process.exit(failed ? 1 : 0);
