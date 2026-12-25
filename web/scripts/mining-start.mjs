// A new miner's first hour from an empty bag, by the game's own buttons: bare hands, what lies about, the first pick, a vein that
// shows in the grass, rock that is too hard, the better pick made of what was dug, that same rock broken, ground put back, and
// everything still there after a reload.
//   npx vite --host 127.0.0.1 --port 5192 --strictPort        (the dev server: it has the hook that lists the veins that show)
//   node scripts/mining-start.mjs [--url ...] [--out dir] [--touch] [--screenshots]
// Three things are not played: walking between places (`teleport`), wolves (`god`), and the fights or tasks that give the level
// the Copper Pick asks for (`soloXp`). Nothing is put in the bag.
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { arg, open } from "./lib/harness.mjs";

const out = arg("out", "mining-start"), touch = process.argv.includes("--touch"), pictures = process.argv.includes("--screenshots");
if (pictures) mkdirSync(out, { recursive: true });
const h = await open({ url: arg("url", "http://127.0.0.1:5192/"), width: touch ? 390 : 1280, height: touch ? 844 : 720, touch, seed: 41, serviceWorkers: "block",
  query: "?bench=1&weather=zone&tier=low", storage: { "veyrmarch.view": JSON.stringify({ first: false, bob: 0 }) } });
const { V, page } = h;
// software rendering is slow: draw rarely except when a frame is being looked at; and keep it noon, whatever the world's clock says
await page.addInitScript(() => {
  const t = setInterval(() => { if (!window.__veyr) return; window.__veyr.renderMin(60); clearInterval(t); }, 50);
  const raf = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = (f) => raf((now) => { window.__veyr?.setHour?.(13); f(now); });
  // when the device's save is begun and when it is down
  window.saves = [];
  const put = IDBObjectStore.prototype.put;
  IDBObjectStore.prototype.put = function (...a) {
    if (this.transaction.db.name === "veyrmarch-solo-snapshot") { const s = { from: performance.now(), down: false }; window.saves.push(s); this.transaction.addEventListener("complete", () => { s.down = true; }); }
    return put.apply(this, a);
  };
});

const t0 = Date.now(), size = touch ? "touch" : "desktop";
let shots = 0;
const said = async (what) => {
  console.log(`ok ${size}: ${what} (${Math.round((Date.now() - t0) / 1000)} s)`);
  if (!pictures) return;
  await V("renderMin", 1); await h.settle(3);
  await page.screenshot({ path: `${out}/${size}-${String(++shots).padStart(2, "0")}.png`, timeout: 90000 });
  await V("renderMin", 60);
};
const bag = async () => (await V("realmBag")).reduce((all, s) => { const [id, n] = s.split(":"); return { ...all, [id]: (all[id] ?? 0) + Number(n) }; }, {});
const has = async (id) => (await bag())[id] ?? 0;
const dug = () => V("dug");
const go = async (x, z) => { await V("teleport", x, z, "over"); await h.settle(6); };
const look = async (yaw, pitch) => { const eyes = (await dug()).snug; await V("face", yaw, eyes || pitch <= 0.55 ? pitch : (pitch + 0.92 * 0.55) / 1.92); await h.settle(3); };
const until = (f, arg, timeout = 60000) => page.waitForFunction(f, arg, { timeout }).then(() => true, () => false);
const click = (re) => page.evaluate((s) => { const r = new RegExp(s), b = [...document.querySelectorAll("button")].find((x) => !x.disabled && x.offsetParent !== null && r.test((x.getAttribute("aria-label") || x.textContent).trim())); b?.click(); return !!b; }, re.source);
/** Holds the dig button until a block gives way. */
const hold = async () => {
  if (!(await dug()).target) return false;
  const n = (await dug()).blocks.length;
  await V("press", "workDown");
  const ok = await until((n) => window.__veyr.dug().blocks.length !== n, n);
  await V("press", "workUp");
  await h.settle(3);
  return ok;
};
/** Turns the eye on a block and holds the button until it is gone. */
const dig = async (c) => {
  const s = await V("state"), d = [c[0] + 0.5 - s.x, c[1] + 0.5 - s.y - 1.62, c[2] + 0.5 - s.z];
  await look(Math.atan2(d[0], d[2]), -Math.atan2(d[1], Math.hypot(d[0], d[2])));
  return hold();
};
/** Straight down until something is too hard. Says what. */
const down = async (most) => {
  for (let n = 0; n <= most; n++) {
    await look(0, 1.5); await h.settle(6);
    const offer = await V("prompt");
    if (/needs /.test(offer)) return { n, offer };
    if (!(await hold())) assert.fail(`${n} down: ${offer}`);
  }
  assert.fail(`nothing too hard in ${most} blocks`);
};
/** Every run has a world of its own, with its own veins. Goes to a place about there where `what` is the first thing met straight down through `through`, the least deep first. */
const over = async (what, through, X, Z) => {
  const found = await page.evaluate(([what, through, X, Z]) => {
    const g = window.__veyr.groundIs, soft = new RegExp(`^(${through})$`), out = [];
    for (let x = X - 18; x < X + 18; x++) for (let z = Z - 18; z < Z + 18; z++) {
      let top = 24; while (!g(x, top, z) && top > -30) top--;
      let j = top; while (soft.test(g(x, j, z))) j--;
      if (top > j && g(x, j, z) === what) out.push([x + 0.5, z + 0.5, top - j]);
    }
    return out.sort((a, b) => a[2] - b[2] || Math.hypot(a[0] - X, a[1] - Z) - Math.hypot(b[0] - X, b[1] - Z));
  }, [what, through, Math.floor(X), Math.floor(Z)]);
  for (const [x, z] of found.slice(0, 20)) { await go(x, z); await look(0, 1.5); if (/^(Dig|Mine) /.test(await V("prompt"))) return [x, z]; }
  assert.fail(`${what} is the first thing down at ${found.length} places about ${X}, ${Z}, and none of the nearest may be dug: "${await V("prompt")}"`);
};
/** Gathers what lies about by hand until there are `n` in the bag. */
const gather = async (kind, id, n) => {
  for (const node of await V("nodes", kind)) {
    // from whichever side it can be reached
    for (const a of [0, 1, 2, 3].map((q) => q * Math.PI / 2)) {
      if ((await has(id)) >= n) return;
      await V("teleport", node.x + Math.cos(a) * 1.1, node.z + Math.sin(a) * 1.1, "over"); await V("face", Math.atan2(-Math.cos(a), -Math.sin(a)), 0.3); await h.settle(4);
      if (/^(Gather|Chop)/.test(await V("prompt"))) break;
    }
    for (let k = 0; k < node.left && (await has(id)) < n && /^(Gather|Chop)/.test(await V("prompt")); k++) {
      const had = await has(id);
      await V("press", "interact");
      for (let w = 0; w < 60 && (await has(id)) === had; w++) await h.settle(3);
      await h.settle(4);
    }
    if (process.argv.includes("--trace")) console.log(node.id, node.left, await V("prompt"), JSON.stringify(await bag()));
  }
  assert.ok((await has(id)) >= n, `${n} ${id} by hand: ${JSON.stringify(await bag())}`);
};
/** Makes something at a bench or forge, by its button in the crafting list. */
const make = async (name, id, x, z, yaw) => {
  // the button speaks to a villager who is nearer than the bench: stand to one side of them, or let them pass
  for (let w = 0; w < 40; w++) {
    await go(x + [0, 0.6, -0.6][w % 3], z); await V("face", yaw, 0.3); await h.settle(6);
    if (!/^Talk/.test(await V("prompt"))) break;
    await h.settle(20);
  }
  await V("press", "interact");
  const button = `^Craft ${name}`;
  assert.ok(await until((s) => [...document.querySelectorAll("button")].some((b) => new RegExp(s).test(b.getAttribute("aria-label") ?? "")), button), `${name} is in the list: "${await V("prompt")}", ${(await V("state")).mode}`);
  // the world believes nobody crosses the land faster than a runner, so it takes as long as the walk before it lets the bench be used
  for (let w = 0; w < 120 && !(await has(id)); w++) { if (w % 8 === 0) await click(new RegExp(button)); await page.waitForTimeout(500); }
  assert.equal(await has(id), 1, `${name}: ${JSON.stringify(await bag())}`);
  for (let w = 0; w < 20 && (await V("state")).mode !== "play"; w++) { await V("press", "close"); await h.settle(4); }
};

try {
  await h.enter("Novice");
  await V("god", true);
  assert.ok(!Object.keys(await bag()).some((id) => /pick|mat_/.test(id)), "a new character has nothing to dig with: " + JSON.stringify(await bag()));

  await over("stone", "soil|sand|clay|gravel", -70, 26);
  const soft = await down(12);
  assert.match(soft.offer, /needs a Stone Pick/, "rock names the pick it wants");
  assert.ok(soft.n >= 1 && Object.keys(await bag()).some((id) => /mat_(soil|sand|clay|gravel)/.test(id)), JSON.stringify(await bag()));
  await said(`bare hands, ${soft.n} down: "${soft.offer}"`);
  await V("press", "climbOut"); await h.settle(20);

  await gather("flint", "mat_flint", 3); await gather("wood", "mat_wood", 4); await gather("fibre", "mat_fibre", 1);
  await make("Stone Pick", "wpn_stone_pick", 6.6, 12, 0);
  await said("a Stone Pick out of flint, wood and fibre");

  // a vein that shows in the grass, the nearest first
  const shows = await page.evaluate(() => { const all = new Map(); for (let x = -100; x < 60; x += 8) for (let z = -60; z < 200; z += 8) for (const s of window.__veyr.signs(x, z)) all.set(String(s.at), s); return [...all.values()].filter((s) => s.ore === "copper"); });
  shows.sort((a, b) => Math.hypot(a.at[0] - 6, a.at[2] - 12) - Math.hypot(b.at[0] - 6, b.at[2] - 12));
  assert.ok(shows.length, "copper shows somewhere in the grass");
  const near = async () => { const s = await V("state"); return page.evaluate(([x, y, z]) => { const g = window.__veyr.groundIs; let best = null, bd = 3.1; for (let a = -4; a <= 4; a++) for (let b = -4; b <= 3; b++) for (let c = -4; c <= 4; c++) { const p = [Math.floor(x) + a, Math.floor(y) + b, Math.floor(z) + c]; if (g(...p) !== "copper") continue; const d = Math.hypot(p[0] + 0.5 - x, p[1] + 0.5 - y - 1.6, p[2] + 0.5 - z); if (d < bd) { bd = d; best = p; } } return best; }, [s.x, s.y, s.z]); };
  let hole = null, tried = 0;
  for (const { at: [i, , l] } of shows.slice(0, 6)) {
    if ((await has("mat_copper")) >= 4) break;
    if (!tried++) {
      // from whichever side no tree or stone is in the way
      let says = "";
      for (const a of [0, 1, 2, 3].map((q) => q * Math.PI / 2)) {
        await go(i + 0.5 + Math.cos(a) * 1.7, l + 0.5 + Math.sin(a) * 1.7); await page.keyboard.press("Digit1"); await look(Math.atan2(-Math.cos(a), -Math.sin(a)), 1.2);
        if (/loose copper here/.test(says = await V("prompt"))) break;
      }
      assert.match(says, /loose copper here/, "the ground says what shows in it");
      await said(`"${says}"`);
    }
    await go(i + 0.5, l + 0.5);
    const had = await has("mat_copper");
    // down onto it, then along it
    for (let n = 0; n < 14 && (await has("mat_copper")) < 4; n++) {
      const next = await near();
      if (next ? !(await dig(next)) : (await has("mat_copper")) > had || (await look(0, 1.5), !(await hold()))) break;
    }
    hole = [i + 0.5, l + 0.5];
  }
  const copper = await has("mat_copper");
  assert.ok(copper >= 4, `${copper} copper from ${tried} veins`);
  await said(`${copper} copper dug with it, from ${tried} vein${tried > 1 ? "s" : ""}`);

  // deeper there is rock it cannot break, until it has been made into a better one
  hole = await over("granite", "soil|sand|clay|gravel|stone", ...hole);
  const hard = await down(24);
  assert.match(hard.offer, /needs a Copper Pick/);
  await said(`further down: "${hard.offer}"`);
  await V("press", "climbOut"); await h.settle(20);
  assert.equal(await V("soloXp", 2), true);
  await make("Copper Pick", "wpn_copper_pick", 10, 3.6, 0);
  await said("a Copper Pick out of what was dug");
  await go(...hole); await page.keyboard.press("Digit1"); await look(0, 1.5);
  assert.match(await V("prompt"), /^Mine /, "that same rock can be mined now");
  assert.ok(await hold());
  await said("and the rock that was too hard gives way to it");
  await V("press", "climbOut"); await h.settle(20);

  // and ground goes back
  await go(-70, 32);
  const before = (await dug()).blocks.length, had = await bag();
  await look(0, 0.75); await V("press", "putBack");
  assert.ok(await until((n) => window.__veyr.dug().blocks.length > n, before)); await V("press", "putBackUp"); await h.settle(20);
  const now = await bag(), spent = Object.entries(had).filter(([id, n]) => (now[id] ?? 0) < n);
  assert.deepEqual(spent.map(([id, n]) => n - (now[id] ?? 0)), [(await dug()).blocks.length - before], "each block put back is paid with one of its kind: " + JSON.stringify(spent));
  await said("ground put back on the grass");

  const kept = (await dug()).blocks.map(String).sort(), goods = await bag();
  // the save is written a second and a half after the last change: whoever reloads sooner loses it, ground and goods together
  await V("soloPlace");
  assert.ok(await until((t) => window.saves.some((s) => s.down && s.from > t + 1400), await page.evaluate(() => performance.now())), "the save is written");
  await h.enter("Novice");
  assert.ok(await until((n) => window.__veyr.dug().blocks.length === n, kept.length));
  assert.deepEqual((await dug()).blocks.map(String).sort(), kept, "every changed block is as it was left");
  assert.deepEqual(await bag(), goods, "and so is the bag");
  assert.deepEqual(h.errors, []);
  await said(`reload: ${kept.length} changed blocks and the bag as they were; page errors: none`);
  console.log(JSON.stringify(goods));
} finally {
  if (h.errors.length) console.error("browser errors:", h.errors.slice(0, 5));
  await h.browser.close();
}
