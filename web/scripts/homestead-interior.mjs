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

  const home = () => page.evaluate(() => ({ ...document.documentElement.dataset }));
  /** Every plaque up stands on bare view: nothing of the HUD over any part of it, and no hint card under it. */
  /** `words`: the first word of each plaque that must be on screen, and no other. */
  const readable = async (name, ...words) => {
    await page.waitForFunction((want) => [...document.querySelectorAll(".vm-home-cue:not([hidden])")].map((e) => e.textContent.split(" ")[0]).sort().join() === want, [...words].sort().join(), { timeout: 45000 });
    await shot(name);
    const covered = await page.evaluate(() => {
      const view = document.querySelector("canvas").getBoundingClientRect(), bad = [], placed = [];
      for (const label of document.querySelectorAll(".vm-home-cue:not([hidden])")) {
        const b = label.getBoundingClientRect(), name = label.textContent;
        const meets = (r) => r.width && r.left < b.right && r.right > b.left && r.top < b.bottom && r.bottom > b.top;
        if (b.left < view.left || b.right > view.right || b.top < view.top || b.bottom > view.bottom) bad.push(`${name} off screen`);
        for (const el of document.querySelectorAll(".vm-tip, .vm-prompt")) if (meets(el.getBoundingClientRect())) bad.push(`${name} under ${el.className}`);
        for (const r of placed) if (meets(r)) bad.push(`${name} overprinted`);
        placed.push(b);
        // the label takes no pointer, so this finds what else is there; .vm-touch is the bare look-around layer and draws nothing
        for (const fx of [0.02, 0.25, 0.5, 0.75, 0.98]) for (const fy of [0.1, 0.5, 0.9]) {
          const el = document.elementFromPoint(b.left + b.width * fx, b.top + b.height * fy);
          if (el?.tagName !== "CANVAS" && el?.className !== "vm-touch") bad.push(`${name} under ${el?.className || el?.tagName}`);
        }
      }
      return bad;
    });
    assert.deepEqual([...new Set(covered)], [], `${name}: plaques clear of the HUD`);
  };
  await V("teleport", C.x, C.z, "over");
  await look(51, 37, 0.3);
  await wait(() => document.documentElement.dataset.homeCue === "chest bench bed");
  await readable("2b-first-visit", "Chest", "Workbench");
  // the game opens in third person, where the camera stands outside the house: it is the player who is indoors
  await page.keyboard.press("KeyV");
  await h.settle(20);
  await wait(() => document.documentElement.dataset.homeCue.startsWith("chest bench")); // the bed's own prompt may be up
  await readable("2c-first-visit-third", "Chest", "Workbench");
  await page.keyboard.press("KeyV");
  await h.settle(20);
  console.log("ok  first time indoors with them, the chest and the bench are named, clear of the HUD");
  const bedSays = () => page.locator(".vm-home-cue:visible", { hasText: /^Bed/ });
  await V("teleport", X(53), Z(35.9), "over");
  await look(53, 38, 0.6);
  await bedSays().waitFor();
  assert.equal(await bedSays().textContent(), "Bed · sleep here at night");
  await readable("2d-bed-by-day", "Bed");
  await V("teleport", C.x, C.z, "over");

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
  await V("teleport", C.x, C.z, "over");
  await look(51, 37, 0.3);
  await wait(() => document.documentElement.dataset.homeCue === "bench bed"); // the chest has been used; the bench only looked at is not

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
  assert.equal(await page.locator(".vm-home-cue:visible").count(), 0, "no plaque on the ceiling picture");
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
  await look(53, 38, 1.3);
  await says("Sleep until morning");
  await shot("9-night");
  await V("teleport", X(53), Z(35.9), "over");
  await look(53, 38, 0.6);
  await bedSays().waitFor();
  assert.equal(await bedSays().textContent(), "Bed · sleep till morning");
  await readable("9a-bed-plaque", "Bed");
  await V("teleport", C.x, C.z, "over");
  await look(53, 38, 1.3);
  await says("Sleep until morning");
  await use();
  await wait(() => /Morning, under your own roof\. Mended\./.test(document.body.innerText));
  // the game's own black lifts first (.vm-fade), onto the dusk
  await wait(() => {
    const dusk = document.querySelector(".vm-home-night"), black = document.querySelector(".vm-fade");
    return !!dusk && Number(getComputedStyle(dusk).opacity) > 0.9 && Number(getComputedStyle(black).opacity) < 0.3;
  });
  // at once, with no fresh frame asked for: software rendering is slow enough to sleep through it otherwise
  const dusk = await page.screenshot({ path: `${out}/${label}-9b-night-passes.png`, timeout: 90000 });
  const light = await page.evaluate(async (src) => {
    const img = new Image(); img.src = src; await img.decode();
    const g = Object.assign(document.createElement("canvas"), { width: img.width, height: img.height }).getContext("2d");
    g.drawImage(img, 0, 0);
    const { data } = g.getImageData(img.width * 0.3, img.height * 0.55, img.width * 0.4, img.height * 0.3);
    let sum = 0;
    for (let i = 0; i < data.length; i += 4) sum += data[i] + data[i + 1] + data[i + 2];
    return sum / (data.length / 4) / 3;
  }, "data:image/png;base64," + dusk.toString("base64"));
  assert.ok(light > 14 && light < 80, `the view darkens through the night, mean ${Math.round(light)}`);
  assert.equal(await page.locator(".vm-home-cue:visible").count(), 0, "nothing pointed at through the night");
  await page.locator(".vm-home-morning").waitFor({ state: "visible" });
  await page.waitForTimeout(500);
  await shot("9c-morning-card");
  await page.locator(".vm-home-morning").waitFor({ state: "hidden", timeout: 20000 });
  await wait(() => document.documentElement.dataset.homeDay === "day"); // the candle is out
  await h.settle(20);
  await shot("10-woke");
  await look(51, 37, 0.3);
  await wait(() => document.documentElement.dataset.homeCue === "bench"); // the chest has been used and the bed slept in
  await readable("11-morning", "Workbench");
  await look(51, 36, 0.8); // up to the bench, where the game's own prompt takes over
  await says("Craft at your bench");
  await wait(() => document.documentElement.dataset.homeCue === "");
  await V("give", "mat_wood", 30); await V("give", "mat_fibre", 30); await V("give", "mat_stone", 30); await V("refresh");
  await use();
  await page.locator(".vm-craft.ok .vm-craft-pick").first().click();
  await page.locator(".vm-craft-go:not([disabled])").click();
  await page.waitForTimeout(800);
  await shot("12-crafted");
  await tap(page, "Close");
  await V("teleport", C.x, C.z, "over");
  await look(51, 37, 0.3);
  await h.settle(20);
  assert.equal((await home()).homeCue, "", "crafted at and slept in, so neither is named again");
  await V("teleport", X(53), Z(37.6), "over");
  await V("face", Math.PI, 0.75); // back at the doorway, the light on the floor
  await shot("13-doorway-light");
  console.log("ok  woke to daylight with the candle out, and saw the night pass, and was shown the bench until crafting at it");
  assert.deepEqual(h.errors, []);
} finally { await h.browser.close(); }
