// UI: Controls settings on the title screen (no game session, so it runs in seconds).
// Back from Settings returns focus to the Settings button; Settings opens with focus on Back;
// a changed key row offers Reset, which refuses while another action holds the default key.
//   node scripts/controls-settings.mjs [--url http://127.0.0.1:4173/]
import { arg, open } from "./lib/harness.mjs";

const url = arg("url", "http://127.0.0.1:4173/");
let bad = 0;
const ok = (c, m) => { console.log((c ? "ok   " : "FAIL ") + m); if (!c) bad++; };
const h = await open({ url, width: 1280, height: 720 });
const { page } = h;
await page.goto(url);
await page.waitForSelector(".vm-title");
const focused = () => page.evaluate(() => (document.activeElement?.getAttribute("aria-label") || document.activeElement?.textContent || "").trim().slice(0, 40));
ok((await focused()).startsWith("Play"), `the title opens with focus on Play (${await focused()})`);
await page.getByRole("button", { name: "Settings", exact: true }).click();
await page.waitForSelector(".vm-settings");
ok((await focused()) === "Back", `Settings opens with focus on Back (${await focused()})`);
await page.getByRole("button", { name: "Back", exact: true }).click();
await page.waitForSelector(".vm-title");
ok((await focused()) === "Settings", `Back returns focus to the Settings button (${await focused()})`);

await page.getByRole("button", { name: "Settings", exact: true }).click();
await page.locator(".vm-bindings summary").click();
const row = (label) => page.locator(".vm-binding-row", { has: page.locator(`span:text-is("${label}")`) });
const status = () => page.locator(".vm-bindings [role=status]").innerText();
const rebind = async (label, key) => { await row(label).locator("button").first().click(); await page.keyboard.press(key); };
ok(await row("Attack").locator(".vm-binding-reset").count() === 0, "an unchanged row has no Reset");
await rebind("Attack", "KeyU");
ok((await row("Attack").locator("button").first().innerText()) === "U" && await row("Attack").locator(".vm-binding-reset").count() === 1, "Attack moved to U and now offers Reset");
await rebind("Block", "KeyJ");
ok((await row("Block").locator("button").first().innerText()) === "J", "Block moved onto J, Attack's default");
await row("Attack").locator(".vm-binding-reset").click();
ok(/cannot go back.*Already used by Block/.test(await status()) && (await row("Attack").locator("button").first().innerText()) === "U", `Reset on Attack is refused while Block holds J (${await status()})`);
await row("Block").locator(".vm-binding-reset").click();
ok((await row("Block").locator("button").first().innerText()) === "F" && await row("Block").locator(".vm-binding-reset").count() === 0, "Block resets to F and its Reset goes away");
await row("Attack").locator(".vm-binding-reset").click();
ok((await row("Attack").locator("button").first().innerText()) === "J" && /Attack reset to J/.test(await status()), `Attack then resets to J (${await status()})`);
ok(await page.evaluate(() => localStorage.getItem("veyrmarch.bindings")) === "{}", "no override is left in storage");
const small = await page.evaluate(() => [...document.querySelectorAll(".vm-bindings button, .vm-bindings summary")].filter((e) => { const r = e.getBoundingClientRect(); return r.width && (r.width < 44 || r.height < 44); }).length);
ok(small === 0, `every Controls target is at least 44px (${small} under)`);
ok(h.errors.length === 0, `no page errors ${h.errors.slice(0, 2).join(" | ")}`);
await h.browser.close();
process.exit(bad ? 1 : 0);
