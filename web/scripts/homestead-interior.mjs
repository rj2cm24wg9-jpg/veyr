// A room built by hand in first person, then lived in: bed, chest and workbench. On a production preview:
//   node scripts/homestead-interior.mjs --url http://127.0.0.1:4184/ --out <dir> [--touch]
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { arg, open, tap } from "./lib/harness.mjs";

const out = arg("out", "homestead-interior"), touch = process.argv.includes("--touch"), label = touch ? "mobile" : "desktop";
mkdirSync(out, { recursive: true });
const h = await open({ url: arg("url", "http://127.0.0.1:4184/"), width: touch ? 844 : 1280, height: touch ? 390 : 720, touch, seed: 41, serviceWorkers: "block",
  query: `?bench=1&weather=zone&tier=${arg("tier", "low")}`, storage: { "veyrmarch.view": JSON.stringify({ first: true, bob: 0 }) } });
const { V, page } = h;
const wait = (fn, a) => page.waitForFunction(fn, a, { timeout: 45000 });
const C = { x: 52, z: 37 }; // where four cells meet, on level ground off the old plot
const look = (x, z, drop = 1.6) => V("face", Math.atan2(x - C.x, z - C.z), Math.atan2(drop, Math.hypot(x - C.x, z - C.z)));
const shot = async (name) => { await V("renderMin", 1); await h.settle(10); await page.screenshot({ path: `${out}/${label}-${name}.png`, timeout: 90000 }); await V("renderMin", 24); };
const pieces = () => V("homesteadPieces");
const says = (text) => wait((t) => window.__veyr.prompt()?.includes(t), text).catch(async (e) => { console.error("wanted", text, "got", await V("prompt")); await shot("fail"); throw e; });
const use = async () => {
  if (!touch) return page.keyboard.press("KeyE");
  await wait(() => document.querySelector(".vm-prompt")?.textContent.includes(window.__veyr.prompt()));
  await h.settle(2);
  await page.locator(".vm-prompt").tap();
};
let turn = 2; // a preview starts out facing somebody who looks along +z
const place = async (name, x, z, want) => {
  const n = (await pieces()).length;
  await page.locator(".vm-build-picker button").filter({ hasText: new RegExp(`^${name}$`) }).evaluate((b) => b.click());
  for (; want !== undefined && turn % 4 !== want; turn++) await V("buildCommand", "rotate");
  await look(x, z);
  await h.settle(2);
  await wait(() => document.querySelector(".vm-builder").dataset.valid === "true").catch(async (e) => { console.error(name, x, z, await page.locator(".vm-build-status").innerText()); await shot("fail"); throw e; });
  if (touch) await page.locator(".vm-build-actions button").last().tap(); else await page.keyboard.press("KeyE");
  await wait((n) => window.__veyr.homesteadPieces().length === n, n + 1);
};
try {
  await h.enter("Householder");
  await V("god", true);
  await V("setHour", 13);
  await V("renderMin", 24);
  const stand = async () => { await V("teleport", C.x, C.z, "over"); await V("soloPlace"); };
  await stand();
  await V("face", 0, 0.5);
  for (const [id, n] of [["mat_wood", 36], ["mat_stone", 6], ["mat_fibre", 2], ["mat_iron", 1], ["mat_copper", 1]]) await V("give", id, n);
  await V("refresh");
  if (touch) await page.locator(".vm-home-toggle").tap(); else await page.keyboard.press("KeyB");
  await page.locator(".vm-builder").waitFor();
  const cells = [[51, 36], [53, 36], [51, 38], [53, 38]];
  for (const c of cells) await place("Floor", ...c);
  await place("Bedroll", 53, 38, 2);
  await page.locator(".vm-builder button[aria-label='Exit build mode']").evaluate((b) => b.click());
  await look(53, 38, 1.3);
  await says("Set home respawn at this bedroll");
  await use();
  await wait(() => /To sleep here the bed needs a roof overhead/.test(document.body.innerText));
  console.log("ok  in the open the bed sets home and says it needs a roof");

  await V("face", 0, 0.5);
  if (touch) await page.locator(".vm-home-toggle").tap(); else await page.keyboard.press("KeyB");
  await page.locator(".vm-builder").waitFor();
  turn = 2;
  await place("Chest", 51, 38, 2);
  await V("give", "mat_wood", 30); await V("refresh");
  await place("Home Workbench", 51, 36, 0);
  for (const x of [51, 53]) await place("Wall", x, 39, 2);
  for (const z of [36, 38]) { await place("Wall", 50, z, 1); await place("Wall", 54, z, 1); }
  await place("Wall", 51, 35, 0);
  await place("Doorway", 53, 35, 0);
  await V("give", "mat_wood", 20); await V("refresh");
  for (const c of cells) await place("Flat roof", ...c);
  await page.locator(".vm-builder button[aria-label='Exit build mode']").evaluate((b) => b.click());
  console.log("ok  nineteen pieces placed by hand:", (await pieces()).length);

  await look(53, 38, 1.3);
  await says("Rest in your own bed");
  await shot("1-bed");
  await use();
  await wait(() => /under your own roof/.test(document.body.innerText));
  await h.settle(20);
  await shot("2-rested");
  console.log("ok  indoors the bed rests and mends");

  await look(51, 38, 1.2);
  await says("Open storage chest · empty");
  await shot("3-chest");
  await use();
  await tap(page, "Store Wood");
  await page.getByRole("button", { name: /^Take Wood/ }).waitFor();
  await shot("4-chest-open");
  await tap(page, "Close (Storage )?chest");
  await says("Open storage chest · 1/16 full");

  await look(51, 36, 0.8);
  await says("Craft at your bench");
  await shot("5-bench");
  await use();
  await page.locator(".vm-craft").first().waitFor();
  await shot("6-crafting");
  await tap(page, "Close");
  console.log("ok  the chest keeps wood and the bench opens on Craft");

  const kept = await pieces();
  await page.waitForTimeout(7000);
  await page.reload();
  await h.enter("Householder");
  await V("renderMin", 24);
  assert.deepEqual(await pieces(), kept);
  await stand();
  await V("setHour", 13);
  await look(51, 38, 1.2);
  await says("Open storage chest · 1/16 full");
  await V("teleport", 53, 35.9, "over");
  await V("face", -0.35, 0.3);
  await shot("7-after-reload");
  await V("teleport", 53, 30, "over");
  await V("face", -0.1, 0.02);
  await shot("8-outside");
  console.log("ok  the room, the bed and the chest's wood are there after a reload");
  assert.deepEqual(h.errors, []);
} finally { await h.browser.close(); }
