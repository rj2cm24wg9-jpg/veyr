// A room built by hand in first person, then lived in: bed, chest and workbench. On a production preview:
//   node scripts/homestead-interior.mjs --url http://127.0.0.1:4184/ --out <dir> [--touch]
import assert from "node:assert/strict";
import { mkdirSync, readFileSync } from "node:fs";
import { arg, open, tap } from "./lib/harness.mjs";

const out = arg("out", "homestead-interior"), touch = process.argv.includes("--touch"), label = touch ? "mobile" : "desktop";
mkdirSync(out, { recursive: true });
const h = await open({ url: arg("url", "http://127.0.0.1:4184/"), width: touch ? 844 : 1280, height: touch ? 390 : 720, touch, seed: 41, serviceWorkers: "block",
  query: `?bench=1&weather=zone&tier=${arg("tier", "low")}`, storage: { "veyrmarch.view": JSON.stringify({ first: true, bob: 0 }) } });
const { V, page } = h;
const wait = (fn, a) => page.waitForFunction(fn, a, { timeout: 45000 });
let C = { x: 52, z: 37 }; // where four cells meet; moved to clear, level ground once in the world
const X = (x) => x - 52 + C.x, Z = (z) => z - 37 + C.z; // the plan below is drawn around (52, 37)
const look = (x, z, drop = 1.6) => V("face", Math.atan2(x - 52, z - 37), Math.atan2(drop, Math.hypot(x - 52, z - 37)));
const shot = async (name) => { await V("renderMin", 1); await h.settle(10); await page.screenshot({ path: `${out}/${label}-${name}.png`, timeout: 90000 }); await V("renderMin", 24); };
const pieces = () => V("homesteadPieces");
const says = (text) => wait((t) => window.__veyr.prompt()?.includes(t), text).catch(async (e) => { console.error("wanted", text, "got", await V("prompt")); await shot("fail"); throw e; });
const use = async () => {
  if (!touch) return page.keyboard.press("KeyE");
  await wait(() => document.querySelector(".vm-prompt")?.textContent.includes(window.__veyr.prompt()));
  await h.settle(2);
  await page.locator(".vm-prompt").tap({ force: true }); // the prompt sways, so it never counts as still
};
let turn = 2; // a preview starts out facing somebody who looks along +z
const place = async (name, x, z, want) => {
  const n = (await pieces()).length;
  await page.locator(".vm-build-picker button").filter({ hasText: new RegExp(`^${name}$`) }).evaluate((b) => b.click());
  for (; want !== undefined && turn % 4 !== want; turn++) await V("buildCommand", "rotate");
  await look(x, z);
  await h.settle(2);
  await wait(() => document.querySelector(".vm-builder").dataset.valid === "true").catch(async (e) => { console.error(name, x, z, await page.locator(".vm-build-status").innerText()); await shot("fail"); throw e; });
  // a press while the last piece is still being saved is dropped, so press again as a player would
  for (let i = 0; i < 6 && (await pieces()).length === n; i++) {
    if (touch) await page.locator(".vm-build-actions button").last().tap(); else await page.keyboard.press("KeyE");
    await page.waitForFunction((n) => window.__veyr.homesteadPieces().length > n, n, { timeout: 6000 }).catch(() => {});
  }
  if ((await pieces()).length !== n + 1) { await shot("fail"); throw new Error(`${name} ${x},${z} not placed: ${await page.locator(".vm-builder").innerText()}`); }
  turn = (await pieces())[n].turn; // the game's own count, not ours
};
try {
  await h.enter("Householder");
  await V("god", true);
  await V("setHour", 13);
  await V("renderMin", 24);
  C = await page.evaluate(() => {
    const at = window.__veyr.ground;
    for (let x = 52; x <= 72; x += 2) for (let z = 31; z <= 47; z += 2) {
      let lo = Infinity, hi = -Infinity, clear = true;
      for (let dx = -2.6; dx < 2.7 && clear; dx += 0.2) for (let dz = -6; dz < 2.7; dz += 0.2) {
        const p = at(x + dx, z + dz);
        if (p.blocked || p.solid) { clear = false; break; }
        if (dz > -2.7) { lo = Math.min(lo, p.y); hi = Math.max(hi, p.y); }
      }
      if (clear && hi - lo < 0.4) return { x, z };
    }
    return null;
  });
  assert.ok(C, "no clear plot to build on");
  console.log("building at", JSON.stringify(C));
  const stand = async () => { await V("teleport", C.x, C.z, "over"); await V("soloPlace"); };
  await stand();
  await V("face", 0, 0.5);
  for (const [id, n] of [["mat_wood", 36], ["mat_stone", 6], ["mat_fibre", 2], ["mat_iron", 1], ["mat_copper", 1]]) await V("give", id, n);
  await V("refresh");
  if (touch) await page.locator(".vm-home-toggle").tap(); else await page.keyboard.press("KeyB");
  await page.locator(".vm-builder").waitFor();
  assert.equal(await page.locator(".vm-vitals .vm-tracker:visible").count(), 0, "the quest tracker does not cover the builder");
  await shot("0-builder");
  const cells = [[51, 36], [53, 36], [51, 38], [53, 38]];
  for (const c of cells) await place("Floor", ...c);
  await place("Bedroll", 53, 38, 2);
  await page.locator(".vm-builder button[aria-label='Exit build mode']").evaluate((b) => b.click());
  await look(53, 38, 1.3);
  await says("Set home respawn here");
  await use();
  await wait(() => /To sleep here the bed needs a roof overhead/.test(document.body.innerText));
  console.log("ok  in the open the bed sets home and says it needs a roof");

  await V("face", 0, 0.5);
  if (touch) await page.locator(".vm-home-toggle").tap(); else await page.keyboard.press("KeyB");
  await page.locator(".vm-builder").waitFor();
  await place("Chest", 51, 38);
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
  await tap(page, "Store all Wood");
  await page.getByRole("button", { name: /^Store Wood/ }).waitFor({ state: "detached" });
  await shot("4-chest-open");
  // nothing of the HUD may sit on the open chest: a hint card once hid its name
  assert.ok(await page.locator(".vm-storage h2").evaluate((h) => { const r = h.getBoundingClientRect(); return h.closest(".vm-storage").contains(document.elementFromPoint(r.left + 4, r.top + r.height / 2)); }), "the chest's name is in the open");
  assert.equal(await page.locator(".vm-tip:visible").count(), 0, "no hint over an open chest");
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
  await V("face", 0.4, -0.9);
  await shot("6b-ceiling");
  // boards, not a flat slab: count the seams and grain lines crossing three level lines of the ceiling
  const edges = await page.evaluate(async (src) => {
    const img = new Image(); img.src = src; await img.decode();
    const c = Object.assign(document.createElement("canvas"), { width: img.width, height: img.height }).getContext("2d");
    c.drawImage(img, 0, 0);
    return [0.3, 0.42, 0.66].map((row) => {
      const { data } = c.getImageData(img.width * 0.25, img.height * row, img.width * 0.5, 1);
      let n = 0, was = false;
      for (let i = 4; i < data.length; i += 4) {
        const step = Math.abs(data[i] + data[i + 1] - data[i - 4] - data[i - 3]) > 12;
        if (step && !was) n++;
        was = step;
      }
      return n;
    });
  }, "data:image/png;base64," + readFileSync(`${out}/${label}-6b-ceiling.png`, "base64"));
  console.log("ceiling edges on three lines:", edges.join(", "));
  assert.ok(edges.every((n) => n > 0) && edges.reduce((a, b) => a + b) >= 6, `the ceiling reads as a flat slab: ${edges}`); // a flat one scores 0, 0, 0
  await V("teleport", X(53), Z(35.9), "over");
  await V("face", -0.35, 0.3);
  await shot("7-after-reload");
  await V("teleport", X(53), Z(31.5), "over");
  await V("face", -0.1, 0.02);
  await shot("8-outside");
  console.log("ok  the room, the bed and the chest's wood are there after a reload");

  // the morning after: sleep the night through from inside the house
  const home = () => page.evaluate(() => ({ ...document.documentElement.dataset }));
  // out of bench mode, which snaps the light: here it eases to the new hour, as a player sees it
  const plain = new URL(page.url());
  plain.searchParams.delete("bench");
  await page.waitForTimeout(7000);
  await page.goto(plain.href);
  await h.enter("Householder");
  await V("god", true);
  await V("renderMin", 24);
  await V("teleport", C.x, C.z, "over");
  await V("worldClockTest", 23);
  await wait(() => document.documentElement.dataset.homeDay === "night");
  assert.equal((await home()).homeCue, "", "nothing is pointed out at night");
  await look(53, 38, 1.3);
  await says("Sleep until morning");
  await shot("9-night");
  await use();
  await wait(() => /Morning, under your own roof\. Mended\./.test(document.body.innerText));
  await wait(() => document.documentElement.dataset.homeCue === "chest bench");
  assert.equal((await home()).homeDay, "day", "the candle is out");
  await h.settle(20);
  await shot("10-woke");
  await look(51, 37, 0.3);
  await shot("11-cues");
  await V("teleport", X(52.2), Z(37.9), "over"); // up to the chest
  await look(51, 38, 1.2);
  await says("Open storage chest");
  await wait(() => !document.documentElement.dataset.homeCue.includes("chest"));
  assert.equal((await home()).homeCue, "bench", "the bench is still to be visited");
  await shot("12-at-chest");
  await V("teleport", X(53), Z(37.6), "over");
  await V("face", Math.PI, 0.75); // back at the doorway, the light on the floor
  await shot("13-doorway-light");
  console.log("ok  woke to daylight with the candle out, and was shown the chest and the bench");
  assert.deepEqual(h.errors, []);
} finally { await h.browser.close(); }
