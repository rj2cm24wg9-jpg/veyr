// U-11: the painted survey, on a production preview in headless Chromium / SwiftShader.
//   node scripts/map.mjs [--url http://127.0.0.1:4173/] [--out dir] [--only desktop|phone|phone-wide]
import { mkdirSync, statSync } from "node:fs";
import { resolve } from "node:path";
import { arg, open } from "./lib/harness.mjs";
import { chartPoint } from "../src/game/data/chart.ts";
import { decodeSurvey, pointRevealed } from "../src/game/data/discovery.ts";
import { ZONES } from "../src/game/data/zones.ts";

const out = arg("out", "");
if (out) mkdirSync(out, { recursive: true });
const url = arg("url", "http://127.0.0.1:4173/");
const bounds = ZONES.over.bounds;
const timeout = 45000;
let failures = 0;
const check = (ok, what) => { console.log(`${ok ? "ok  " : "FAIL"} ${what}`); if (!ok) failures++; };

async function mode(page, expected) {
  await page.waitForFunction((value) => window.__veyr?.state().mode === value, expected, { timeout, polling: 100 });
}

async function hit(page, selector, touch) {
  const loc = page.locator(selector).first();
  await loc.waitFor({ state: "visible", timeout });
  const r = await loc.boundingBox({ timeout });
  if (!r) throw new Error(`no pointer target for ${selector}`);
  if (touch) await page.touchscreen.tap(r.x + r.width / 2, r.y + r.height / 2);
  else await page.mouse.click(r.x + r.width / 2, r.y + r.height / 2);
}

function stored(page) {
  return page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith("veyrmarch.codex.")).map((key) => ({
    key, over: JSON.parse(localStorage.getItem(key)).survey?.over,
  })));
}

async function readMap(page) {
  await page.waitForFunction(() => !!document.querySelector(".vm-chart-pin.me"), null, { timeout, polling: 100 });
  return page.evaluate(() => {
    const cv = document.querySelector(".vm-chart-cv");
    const r = cv.getBoundingClientRect();
    const root = document.documentElement;
    return {
      w: r.width, h: r.height, label: cv.getAttribute("aria-label"),
      name: document.querySelector(".vm-chart-name").textContent,
      explored: Number.parseInt(document.querySelector(".vm-chart-progress").textContent, 10),
      lands: [...document.querySelectorAll(".vm-lands li")].map((l) => ({ id: l.dataset.zone, t: l.textContent, here: l.classList.contains("here"), unseen: l.classList.contains("unseen") })),
      key: [...document.querySelectorAll(".vm-chart-key span")].map((s) => s.textContent),
      pins: [...document.querySelectorAll(".vm-chart-pin")].map((b) => b.getAttribute("aria-label")),
      travel: [...document.querySelectorAll(".vm-craft button")].map((b) => b.disabled),
      noOverflow: root.scrollWidth <= innerWidth && root.scrollHeight <= innerHeight,
    };
  });
}

async function sample(page, map, x, z) {
  const point = chartPoint(bounds, x, z, map.w, map.h, 24);
  return page.locator(".vm-chart-cv").evaluate((cv, [x, y]) => {
    const rgb = cv.getContext("2d").getImageData(Math.round(x * cv.width / cv.clientWidth), Math.round(y * cv.height / cv.clientHeight), 1, 1);
    return [...rgb.data];
  }, point);
}

async function layout(page) {
  return page.evaluate(() => {
    const panel = document.querySelector(".vm-map-panel");
    const scroller = panel.querySelector(".vm-journal");
    const close = panel.querySelector(".vm-panel-head button");
    const within = (node, clip) => {
      const { left, right, top, bottom } = node.getBoundingClientRect();
      return left >= clip.left - 1 && right <= clip.right + 1 && top >= clip.top - 1 && bottom <= clip.bottom + 1;
    };
    const screen = { left: 0, top: 0, right: innerWidth, bottom: innerHeight };
    const fit = within(panel, screen) && within(close, panel.getBoundingClientRect());
    const horizontal = scroller.scrollWidth <= scroller.clientWidth + 1;
    const controls = [panel.querySelector(".vm-chart-key"), ...scroller.querySelectorAll(".vm-craft button")].map((el) => {
      el.scrollIntoView({ block: "nearest" });
      return within(el, scroller.getBoundingClientRect()) && within(el, screen);
    });
    scroller.scrollTop = 0;
    return fit && horizontal && controls.every(Boolean);
  });
}

// CI runs one profile per parallel job (Docs/testing/ci-speed.md); default is all three.
const only = arg("only", "");
const PROFILES = { desktop: [1280, 720, false], phone: [390, 844, true], "phone-wide": [844, 390, true] };
if (only && !PROFILES[only]) { console.error(`--only must be one of ${Object.keys(PROFILES).join(", ")} (got ${only})`); process.exit(1); }
for (const [width, height, touch] of (only ? [PROFILES[only]] : Object.values(PROFILES))) {
  const tag = `${width}x${height}`;
  const short = height === 390;
  const h = await open({ url, width, height, touch, seed: 11 });
  const { V, page } = h;
  const ok = (pass, message) => check(pass, `${tag}: ${message}`);
  try {
    await h.enter("Mapper");
    await V("renderMin", 12);
    await V("god", true);
    const coldPosition = await V("state");
    await page.keyboard.press("KeyM");
    const cold = await readMap(page);
    ok(coldPosition.x > 80 && cold.explored === 0 && !cold.pins.some((p) => /^(Person|Shop):/.test(p))
      && !/(Person|Shop):/.test(cold.label), "cold open at the Green Gate leaves the survey and undiscovered people/shops hidden");
    await page.keyboard.press("KeyM");
    await mode(page, "play");
    ok(true, "M toggles the map");
    // Record the banner as it appears: it lives only ~5.2s wall-clock, and on
    // slow SwiftShader frames a poll can miss it entirely even though it showed.
    await page.evaluate(() => {
      window.__coldBanner = "";
      const record = () => {
        const b = document.querySelector(".vm-banner small");
        if (b) window.__coldBanner = b.textContent;
      };
      record();
      new MutationObserver(record).observe(document.body, { childList: true, subtree: true, characterData: true });
    });
    await V("teleport", 1.5, -22, "over");
    await page.waitForFunction(
      () => window.__coldBanner === "You should have died on that bridge. You woke in Hearthfen instead.",
      null, { timeout, polling: 100 });
    await V("teleport", -38, -26, "over");
    await page.waitForFunction(() => !document.querySelector(".vm-prompt"), null, { timeout, polling: 100 });
    await hit(page, ".vm-minimap-button", touch);
    const initial = await readMap(page);
    ok(true, `${touch ? "tap" : "click"} on the minimap opens the map`);
    const [before] = await stored(page);
    const initialBits = decodeSurvey(before?.over);
    const uncharted = await sample(page, initial, -7, 78);
    ok(initial.explored > 0 && initial.explored < 100 && !pointRevealed(initialBits, bounds, coldPosition.x, coldPosition.z)
      && !pointRevealed(initialBits, bounds, -7, 78), `starts partially explored (${initial.explored}%) without recording the cold open or distant forest`);
    ok(initial.w > 200 && initial.h > 120 && uncharted[3] === 255, `a map is drawn (${Math.round(initial.w)}×${Math.round(initial.h)})`);
    ok(initial.name === "Hearthfen & the Giant Forest", "names the land the player is in");
    // the nine lands in their order, then the optional mine appended after them (as src/game/data/chart.test.ts)
    const NINE = ["over", "castle", "kingdom", "hunt", "kennel", "mire", "keep", "waste", "citadel"];
    ok(initial.lands.map((l) => l.id).join() === [...NINE, "mine", "burger"].join() && initial.lands[0].here && initial.lands.filter((l) => l.here).length === 1,
      `nine lands in order then the optional mine, the current one marked (${initial.lands.map((l) => l.id).join(", ")})`);
    ok(initial.lands.slice(1).every((l) => l.unseen && l.t === "Not yet reached"), "lands not visited are not named");
    ok(/Shrine found: Hearthfen bedroll/.test(initial.label) && !/Ruined shrine/.test(initial.label), "only the found shrine is on the chart");
    ok(/Way on: A way on/.test(initial.label) && !/Cookie|Kingdom/.test(initial.label), "ways on do not name unvisited lands");
    ok(initial.key.includes("You"), "legend identifies the player's marker");
    ok(initial.travel.length >= 6 && initial.travel.every(Boolean), "away from a shrine all travel controls are disabled");
    ok(initial.noOverflow && await layout(page), "no viewport overflow; close, legend and shrine controls fit (scrolling within the map)");
    await page.keyboard.press("Escape");
    await mode(page, "play");
    ok(true, "Escape closes the map");

    // Use the real walk input on the forest trail; waypoint placement keeps this a short test.
    for (const [x, z] of [[2, 14], [4, 43], [-3, 64]]) {
      await V("teleport", x, z, "over");
      await page.keyboard.press("KeyM");
      await mode(page, "map");
      await page.keyboard.press("KeyM");
      await mode(page, "play");
    }
    const [beforeWalk] = await stored(page);
    const trailCell = [-2, 96];
    ok(!pointRevealed(decodeSurvey(beforeWalk.over), bounds, ...trailCell), "the next trail cell is fogged before walking");
    await V("face", -0.27);
    await page.keyboard.down("KeyW");
    try {
      await page.waitForFunction(() => window.__veyr.state().z > 73, null, { timeout, polling: 100 });
    } finally { await page.keyboard.up("KeyW"); }
    await page.waitForFunction((previous) => JSON.parse(localStorage.getItem(previous.key)).survey?.over !== previous.over,
      beforeWalk, { timeout, polling: 100 });
    const [walked] = await stored(page);
    ok(pointRevealed(decodeSurvey(walked.over), bounds, ...trailCell), "walking reveals the next trail cell before the map is opened");
    await V("teleport", -7, 78, "over");
    await page.keyboard.press("KeyM");
    const explored = await readMap(page);
    const [after] = await stored(page);
    const charted = await sample(page, explored, -7, 78);
    ok(explored.explored > initial.explored && explored.explored < 100 && pointRevealed(decodeSurvey(after.over), bounds, -7, 78)
      && charted.slice(0, 3).some((n, i) => Math.abs(n - uncharted[i]) >= 8), `exploring paints the forest in (${initial.explored}% → ${explored.explored}%)`);
    ok(["me", "goal", "way", "npc", "shop", "shrine"].every((kind) => explored.key.includes({
      me: "You", goal: "Objective", way: "Way on", npc: "Person", shop: "Shop", shrine: "Shrine found",
    }[kind])) && explored.pins.includes("Shop: Corrin's Stall") && !/Person: Castellan Voss/.test(explored.label),
    "player, objective, portals, and discovered people and shop have pins; distant Voss is still hidden");
    const active = () => page.evaluate(() => ({ kind: document.activeElement.className, ring: getComputedStyle(document.activeElement).outlineStyle }));
    ok((await active()).kind === "vm-icon", "keyboard focus starts on Close");
    await page.keyboard.press("Tab");
    const focused = await active();
    ok(focused.kind === "vm-chart-pin me" && focused.ring === "solid"
      && (await page.locator(".vm-chart-inspect").innerText()).includes("Your position"), "Tab focuses and inspects the player pin with a visible ring, not the bag");
    await page.keyboard.press("Tab");
    ok((await active()).kind === "vm-chart-pin goal" && (await page.locator(".vm-chart-inspect b").textContent()) === "Objective", "Tab inspects the quest pin");
    for (const [kind, prefix] of [["way", "Way on"], ["npc", "Person"], ["shop", "Shop"]]) {
      await hit(page, `.vm-chart-pin.${kind}`, touch);
      ok((await page.locator(".vm-chart-inspect b").textContent()) === prefix
        && await page.locator(`.vm-chart-pin.${kind}[aria-pressed="true"]`).count() === 1, `${touch ? "tap" : "click"} inspects the ${prefix.toLowerCase()} pin`);
    }
    if (out) {
      const file = resolve(out, `map-${tag}.png`);
      await page.screenshot({ path: file, timeout: 30000, animations: "disabled" });
      ok(statSync(file).size > 0, `wrote ${file}`);
    }
    await page.keyboard.press("Escape");
    await mode(page, "play");
    if (short) {
      const cache = (await V("finds")).find((f) => f.id === "c_over_mill");
      await V("teleport", cache.at.x + 1.2, cache.at.z + 1.2, "over");
      await page.locator(".vm-prompt").waitFor({ timeout });
      // Exercise the actual overlap with an emulated safe-area inset.
      await page.evaluate(() => document.documentElement.style.setProperty("--sat", "24px"));
      const overlap = await page.evaluate(() => {
        const [prompt, radar, opener] = [".vm-prompt", ".vm-minimap-button", ".vm-map-opener"].map((s) => document.querySelector(s));
        const [p, r, o] = [prompt, radar, opener].map((el) => el.getBoundingClientRect());
        const hits = (x, y) => {
          return x.right > y.left && x.left < y.right && x.bottom > y.top && x.top < y.bottom;
        };
        const x = (Math.max(p.left, r.left) + Math.min(p.right, r.right)) / 2;
        const y = (Math.max(p.top, r.top) + Math.min(p.bottom, r.bottom)) / 2;
        return hits(p, r) && !hits(p, o) && prompt.contains(document.elementFromPoint(x, y))
          && getComputedStyle(radar).pointerEvents === "none";
      });
      ok(overlap, "interaction prompt overlaps and takes priority over the minimap, without covering the map opener");
      await hit(page, ".vm-map-opener", true);
      await mode(page, "map");
      ok(true, "tap on the separate map opener works with the overlapping prompt");
      await page.keyboard.press("Escape");
      await mode(page, "play");
    }

    const [preReload] = await stored(page);
    await h.enter("Mapper"); // A second navigation to the same URL reloads the saved character.
    await V("renderMin", 12);
    await page.keyboard.press("KeyM");
    const resumed = await readMap(page);
    const [reloaded] = await stored(page);
    const resumedBits = decodeSurvey(reloaded?.over);
    const keptSurvey = decodeSurvey(preReload.over).every((byte, i) => (resumedBits[i] & byte) === byte);
    ok(reloaded?.key === preReload.key && keptSurvey && resumed.explored >= explored.explored
      && pointRevealed(resumedBits, bounds, -7, 78), `the same character retains its survey after page reload (${resumed.explored}%)`);
    ok(h.errors.length === 0, `no page errors${h.errors.length ? ": " + h.errors.join("; ") : ""}`);
  } catch (error) {
    ok(false, error.stack ?? error.message);
  } finally { await h.browser.close(); }
}
console.log(failures ? `${failures} map checks failed` : "U-11 map checks passed at all three sizes");
process.exitCode = failures ? 1 : 0;
