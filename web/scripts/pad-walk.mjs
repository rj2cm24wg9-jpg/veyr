// First launch to the world and back out with nothing but a controller: on every screen on the way, the D-pad can
// reach every control that is there, and B (or Menu) leaves the way the screen's own Back does. Simulated
// controller against a local realm, not a console.
//   npm run mp:build && PLAYWRIGHT=$(npm root -g)/playwright/index.mjs node scripts/pad-walk.mjs
import { open } from "./lib/harness.mjs";
import { startStack } from "./mp/driver.mjs";

const out = process.argv.includes("--shots") ? process.argv[process.argv.indexOf("--shots") + 1] : null;
const stack = await startStack({ realmPort: 8798, webPort: 4185 });
const h = await open({ url: stack.url, width: 1920, height: 1080, storage: { "veyrmarch.platform": "ask" } }); // the first-visit screen, not the harness's answer
const { page } = h;
await page.addInitScript(() => {
  localStorage.removeItem("veyrmarch.realm");
  window.__draw = false;
  for (const f of ["drawElements", "drawArrays", "drawElementsInstanced", "drawArraysInstanced"]) {
    const real = WebGL2RenderingContext.prototype[f];
    WebGL2RenderingContext.prototype[f] = function (...a) { if (window.__draw) return real.apply(this, a); };
  }
  window.__pad = { index: 0, connected: true, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) };
  navigator.getGamepads = () => [window.__pad];
});

let passed = 0, failed = 0;
const check = (name, ok, note) => {
  ok ? passed++ : failed++;
  console.log(`${ok ? "ok  " : "FAIL"} [${Math.round(process.uptime())}s] ${name}${note === undefined || ok ? "" : " " + JSON.stringify(note)}`);
};
const frames = (n) => page.evaluate((n) => new Promise((r) => { const f = () => (n-- > 0 ? requestAnimationFrame(f) : r()); f(); }), n);
const set = (b, on) => page.evaluate(([b, on]) => { window.__pad.buttons[b] = { pressed: on, value: on ? 1 : 0 }; }, [b, on]);
const press = async (b) => { await set(b, true); await frames(2); await set(b, false); await frames(3); };
const has = async (sel) => !!(await page.$(sel));
const appears = async (sel, gone = false) => {
  for (let i = 0; i < 80; i++) {
    if ((await has(sel)) !== gone) return true;
    await page.waitForTimeout(250);
  }
  return false;
};
const shot = async (name) => {
  if (!out) return;
  await page.evaluate(() => { window.__draw = true; });
  await frames(2);
  await page.screenshot({ path: `${out}/${name}.png` });
  await page.evaluate(() => { window.__draw = false; });
};

/** Numbers every control on the screen in front, and says which one the highlight is on. */
const look = (sel) => page.evaluate((sel) => {
  const STOPS = "button:not(:disabled), input:not(:disabled):not([type=file]), select:not(:disabled), summary, [role=button][tabindex='0']";
  const root = document.querySelector(sel);
  const seen = (el) => {
    if (el.tagName !== "SUMMARY" && el.closest("details:not([open])")) return false;
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== "hidden";
  };
  const all = [...(root?.querySelectorAll(STOPS) ?? [])].filter((el) => seen(el) && !(el.matches("[role=button]") && el.querySelector("button")));
  for (const el of all) el.dataset.walk ??= String((window.__walk = (window.__walk ?? 0) + 1));
  const at = document.querySelector("[data-pad-focus]");
  return {
    at: at?.dataset.walk ?? null,
    range: at?.type === "range",
    all: all.map((el) => [el.dataset.walk, (el.getAttribute("aria-label") || el.textContent || el.placeholder || el.tagName).trim().slice(0, 40)]),
  };
}, sel);

/** Tries every direction from everywhere the highlight can get to; returns the controls it never landed on. */
async function unreached(sel) {
  await frames(8);
  const edges = new Map(); // control -> direction -> where it went
  for (let step = 0; step < 900; step++) {
    const now = await look(sel);
    if (!now.at) return now.all.length ? now.all.map((x) => x[1]) : ["nothing on screen"];
    if (!edges.has(now.at)) edges.set(now.at, new Map());
    // a slider takes left and right as its value: leave it as it is
    const dirs = now.range ? [12, 13] : [12, 13, 14, 15];
    // the shortest known way to a control with a direction still untried
    const queue = [[now.at, []]], been = new Set([now.at]);
    let path = null;
    while (queue.length && !path) {
      const [node, way] = queue.shift();
      const e = edges.get(node);
      const untried = (node === now.at ? dirs : e?.get("dirs") ?? [12, 13, 14, 15]).find((d) => !e?.has(d));
      if (untried !== undefined) path = [...way, [node, untried]];
      else for (const [d, to] of e) if (d !== "dirs" && !been.has(to)) { been.add(to); queue.push([to, [...way, [node, d]]]); }
    }
    edges.get(now.at).set("dirs", dirs);
    if (!path) return now.all.filter(([id]) => !edges.has(id)).map((x) => x[1]);
    for (const [from, d] of path) {
      await press(d);
      let after = (await look(sel)).at;
      // a slow frame can drop a press: ask again before calling it an edge of the screen
      if (after === from) { await press(d); after = (await look(sel)).at; }
      edges.get(from).set(d, after ?? from);
    }
  }
  return ["gave up"];
}
const walk = async (name, sel) => {
  const left = await unreached(sel);
  check(`${name}: the D-pad reaches everything`, !left.length, left);
  await shot(name.replace(/\W+/g, "-"));
};
/** Moves the highlight to the first control whose label matches, by the D-pad alone. */
async function goTo(sel, re) {
  const seen = new Set();
  for (let i = 0; i < 200; i++) {
    const now = await look(sel);
    const label = now.all.find(([id]) => id === now.at)?.[1] ?? "";
    if (re.test(label)) return true;
    // down the screen first, then across, then wherever has not been
    const d = [13, 15, 14, 12].find((d) => !seen.has(`${now.at}:${d}`)) ?? [12, 13, 14, 15][i % 4];
    seen.add(`${now.at}:${d}`);
    await press(d);
  }
  return false;
}
const choose = async (sel, re, name) => {
  const found = await goTo(sel, re);
  if (!found) check(`${name ?? re}: can be highlighted`, false, (await look(sel)).all.map((x) => x[1]));
  else await press(0);
  await frames(6);
  return found;
};

try {
  await page.goto(stack.url);
  await appears(".vm-platform");
  await press(10); // the controller shows itself
  await walk("first launch", ".vm-platform");
  await choose(".vm-platform", /^Play on Xbox/);
  await walk("which Xbox", ".vm-platform");
  await press(1); await frames(6);
  check("which Xbox: B goes back a step", await has(".vm-plat-art"));
  await choose(".vm-platform", /^Play on Xbox/);
  await choose(".vm-platform", /Series X/i);
  check("choosing a console reaches the menu", (await appears(".vm-platform", true)) && (await has(".vm-title")));

  await walk("main menu", ".vm-title");
  await choose(".vm-title", /^Settings/);
  await choose(".vm-panel-screen", /^Controller buttons/);
  await walk("settings", ".vm-panel-screen");
  await press(1); await frames(6);
  check("settings: B returns to the menu", await has(".vm-title .vm-menu"));

  await choose(".vm-title", /^Play/);
  await appears(".vm-select");
  await frames(10);
  const landed = await page.evaluate(() => document.querySelector("[data-pad-focus]")?.textContent?.trim());
  check("no characters yet: the highlight is on New Character", landed === "New Character", landed);
  await walk("no characters yet", ".vm-creator");
  await press(1); await frames(6);
  check("characters: B returns to the menu", await has(".vm-title .vm-menu"));
  await choose(".vm-title", /^Play/);
  await appears(".vm-select");

  for (const name of ["ab", "cd"]) {
    await choose(".vm-creator", /^New Character/);
    await appears("#vm-creator-name");
    if (name === "ab") {
      await walk("creator", ".vm-creator");
      await press(1); await appears(".vm-select");
      check("creator: B returns to the characters", await has(".vm-select"));
      await choose(".vm-creator", /^New Character/);
      await appears("#vm-creator-name");
    }
    await choose(".vm-creator", /^Name your character/);
    for (const k of name) await choose(".vm-osk", new RegExp(`^${k}$`, "i"));
    await press(9); await frames(8);
    await choose(".vm-creator:not(.vm-osk)", /^Wake in|^Create/);
    await appears(".vm-select .vm-card");
  }
  await walk("two characters", ".vm-creator");
  const chosen = () => page.evaluate(() => document.querySelector(".vm-card.sel b")?.textContent?.toLowerCase());
  const previews = [];
  for (const name of ["ab", "cd", "ab"]) {
    const found = await goTo(".vm-creator", new RegExp(`^Delete ${name}$`, "i"));
    await frames(4);
    previews.push([found, await chosen()]);
  }
  check("characters: moving to a card shows that character", previews.map(String).join(" ") === "true,ab true,cd true,ab", previews);
  await shot("hero-before-turn");
  await page.evaluate(() => { window.__pad.axes[2] = 1; }); await frames(25); await page.evaluate(() => { window.__pad.axes[2] = 0; });
  await shot("hero-after-turn");
  await choose(".vm-creator", /^Play$/);
  await appears(".vm-online");
  await walk("worlds", ".vm-panel-screen");
  await choose(".vm-panel-screen", /^Join World/);
  await walk("join world", ".vm-panel-screen");
  await press(1); await frames(6);
  check("join world: B returns to the worlds", await has(".vm-online .vm-cards"));
  await choose(".vm-panel-screen", /^Create World/);
  await walk("new world", ".vm-panel-screen");
  await choose(".vm-panel-screen", /^Create$/);
  await appears(".vm-bigcode");
  await walk("world code", ".vm-panel-screen");
  await choose(".vm-panel-screen", /^Enter World/);
  const inPlay = await appears(".vm-mbtn.primary", true) && await appears(".vm-online", true) && await appears(".vm-loading-art", true);
  check("the world is entered", inPlay);
  await page.waitForTimeout(1500);
  if (await has(".vm-hint-overlay")) await press(0);
  await appears(".vm-hint-overlay", true);
  await shot("play");

  await press(9); await frames(8);
  check("Menu pauses", await has("[aria-label=Paused]"));
  await walk("pause", ".vm-panel-screen");
  await press(1); await frames(8);
  check("pause: B resumes", !(await has("[aria-label=Paused]")));
  await press(8); await frames(10);
  check("View opens the bag", await has(".vm-panel.bag"));
  await walk("bag", ".vm-panel-screen");
  await press(1); await frames(8);
  check("bag: B closes it", !(await has(".vm-panel.bag")));

  await press(9); await frames(8);
  await choose(".vm-panel-screen", /^Leave world/);
  check("leaving the world reaches the menus", (await appears(".vm-select")) || (await has(".vm-title")));
  await frames(20);
  await press(1); await frames(8);
  check("B from there returns to the main menu", await appears(".vm-title .vm-menu"));
} catch (e) {
  check("the walk finished", false, e.message);
}
check("no page errors", !h.errors.length, h.errors.slice(0, 3));
console.log(`${passed}/${passed + failed} (simulated controller, not a console)`);
await h.browser.close();
await stack.stop?.();
await stack.close?.();
process.exit(failed ? 1 : 0);
