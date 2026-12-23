// Two players: the tool another player works with, how they swing it, and the light they carry where it is dark, seen at first sight
// and on every change. Rowan stands in the mine with a pick before Fen ever joins; then works a seam, a tree and a rock through the
// ordinary inputs, and night falls and lifts over both. What is drawn is read from Fen's own scene. Temporary local realm; no outside requests.
//   npm run mp:build && node scripts/remote-tools-mp-check.mjs [--part mine|field] [--shots <folder>] [--patience 25] [--port 8787]
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { launch, newPlayer, startStack, until } from "./mp/driver.mjs";
import { arg } from "./lib/harness.mjs";

const shots = arg("shots", "");
if (shots) mkdirSync(shots, { recursive: true });
const part = arg("part", "");
const patience = 1000 * Number(arg("patience", "25"));
const port = Number(arg("port", "8787"));
const fails = [];
const check = (ok, what, more) => {
  console.log(`${ok ? "ok  " : "FAIL"} ${what}${ok ? "" : " " + JSON.stringify(more)}`);
  if (!ok) fails.push(what);
};
const stack = await startStack({ realmPort: port, webPort: port - 4613 });
stack.url += (stack.url.includes("?") ? "&" : "?") + "bench=1";
const browser = await launch();
const open = browser.newContext.bind(browser);
browser.newContext = async (o) => {
  const ctx = await open(o);
  await ctx.addInitScript(() => {
    window.__scenes = [];
    window.__THREE_DEVTOOLS__ = new EventTarget();
    window.__THREE_DEVTOOLS__.addEventListener("observe", (e) => e.detail.isScene && window.__scenes.push(e.detail));
    /** The hero nearest (x, z) as drawn: the thing in the right hand, how high the hand is over the hips, and the lantern. */
    window.__worker = (x, z) => {
      let hand = null, best = 3;
      for (const scene of window.__scenes) scene.traverse((o) => {
        if (o.name !== "mixamorigRightHand") return;
        const e = o.matrixWorld.elements, d = Math.hypot(e[12] - x, e[14] - z);
        if (d < best) { best = d; hand = o; }
      });
      if (!hand) return null;
      let body = hand;
      while (body.parent && !body.getObjectByName("mixamorigHips")) body = body.parent;
      body.updateWorldMatrix(true, true); // the game itself does this only for frames it draws
      const seen = (o) => { for (; o; o = o.parent) if (!o.visible) return false; return true; };
      const y = (o) => o.matrixWorld.elements[13];
      // tools without a modelled shape are told apart by their outline
      const out = { held: "", lit: false, lantern: false, raised: y(hand) - y(body.getObjectByName("mixamorigHips")), draws: 0, tris: 0 };
      hand.traverse((m) => {
        if (!m.isMesh || !seen(m) || out.held) return;
        for (let o = m; o !== hand; o = o.parent) if (/^held:/.test(o.name)) out.held = o.name;
        if (!out.held) { m.geometry.computeBoundingBox(); out.held = "made:" + m.geometry.getAttribute("position").count; }
      });
      let top = body;
      while (top.parent && !top.getObjectByName("peer-lantern-pool") && !top.isScene) top = top.parent;
      const l = body.getObjectByName("peer-lantern") ?? null;
      const pool = top.isScene ? null : top.getObjectByName("peer-lantern-pool");
      if (l && seen(l)) { out.lit = l.children.some((c) => c.isSprite && c.material.opacity > 0.1) && !!pool && seen(pool); l.traverse((m) => { if (m.isMesh) out.lantern = true; }); }
      // the body skin hangs beside its bones, not on them
      const all = pool?.parent ?? body.parent ?? body;
      for (const root of [all]) root?.traverse((m) => {
        if (!(m.isMesh || m.isSprite) || !m.layers.mask || !seen(m)) return;
        out.draws++;
        out.tris += Math.round((m.geometry.index?.count ?? m.geometry.getAttribute("position").count) / 3);
      });
      return out;
    };
  });
  return ctx;
};
const session = { stack, browser, players: [], size: [844, 390], renderEvery: 12 };

try {
  const b = await newPlayer(session, "Rowan");
  const give = async (...defs) => { for (const def of defs) await stack.dev("give", { char: b.char, def, n: 1, equip: true }); await b.V("refresh"); };
  await b.V("god", true);
  let a;
  const look = async () => { const at = await b.state(); return a.page.evaluate(([x, z]) => window.__worker(x, z), [at.x, at.z]); };
  const sees = async (what, want) => {
    let got;
    const r = await until(async () => { got = await look(); return !!got && want(got); }, { timeout: patience, every: 200 });
    check(r.ok, what, got);
    if (got) console.log(`     ${got.held || "empty hand"}, ${got.lit ? "lantern lit" : "no light"}; ${got.draws} draws, ${got.tris} triangles`);
    return got;
  };
  const face = async (side) => {
    const to = Math.atan2(-side[0], -side[1]);
    await a.V("face", to, 0.14, to);
  };
  const snap = async (name) => {
    if (!shots) return;
    await a.V("renderMin", 1);
    await a.frames(4);
    await a.page.screenshot({ path: join(shots, `${name}.png`) });
    await a.V("renderMin", 12);
  };
  /** Rowan does one job while Fen's every step is watched: what was in the hand, and how far the hand travelled. */
  const work = async (what, tool, prompt, rest, name) => {
    await until(async () => prompt.test(String(await b.V("prompt"))), { timeout: 20000, every: 150 });
    const at = await b.state();
    const watch = (drawn) => a.page.evaluate(([x, z, drawn]) => {
      const w = (window.__watch = { on: true, held: {}, low: 9, high: -9, pics: [] });
      const step = () => {
        if (!w.on) return;
        const g = window.__worker(x, z);
        if (g) {
          w.held[g.held] = (w.held[g.held] ?? 0) + 1;
          w.low = Math.min(w.low, g.raised);
          w.high = Math.max(w.high, g.raised);
          if (drawn && w.pics.length < 14) w.pics.push([g.raised, document.querySelector("canvas").toDataURL("image/jpeg", 0.9)]);
        }
        requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    }, [at.x, at.z, drawn]);
    const stop = () => a.page.evaluate(() => { window.__watch.on = false; return window.__watch; });
    await watch(false);
    await b.V("interact");
    await a.page.waitForTimeout(2600);
    const w = await stop();
    const swung = w.high - w.low;
    check(Object.keys(w.held).some((h) => tool.test(h)) && swung > 0.3, what, { ...w, pics: 0 });
    console.log(`     held ${Object.keys(w.held).map((h) => h || "nothing").join(", then ")}; the hand travels ${swung.toFixed(2)} m`);
    if (rest) await sees("and afterwards the sword is back", (g) => /sword/.test(g.held));
    if (!shots) return;
    await until(async () => (await b.V("state")).action === "none", { timeout: 9000, every: 60 });
    await a.V("renderMin", 1);
    await watch(true);
    await b.V("interact");
    await until(() => a.page.evaluate(() => window.__watch.pics.length >= 12), { timeout: 9000, every: 80 });
    const { pics } = await stop();
    await a.V("renderMin", 12);
    pics.filter((p) => p[1].length > 9000).forEach(([, p], i) => writeFileSync(join(shots, `${name}-${String(i).padStart(2, "0")}.jpg`), Buffer.from(p.split(",")[1], "base64")));
  };

  if (part !== "field") {
    await give("wpn_iron_pick");
    await b.V("loadZone", "mine");
    await b.teleport("mine", 4, 4);
    let seams = [];
    await until(async () => (seams = (await b.V("mining")).nodes ?? []).length > 0, { timeout: 20000, every: 300 });
    const seam = seams.find((n) => n.ore === "copper" && n.left > 0) ?? seams[0];
    await b.teleport("mine", seam.x - 17000 - 2.3, seam.z - 1.1);
    const yaw = Math.atan2(2.3, 1.1);
    await b.V("face", yaw, 0.1, yaw);
    a = await newPlayer(session, "Fen", { code: b.code });
    await a.V("god", true);
    await a.V("loadZone", "mine");
    const side = [-2.3, -1.2]; // behind, where both the hand and the belt show
    await a.teleport("mine", seam.x - 17000 - 2.3 + side[0], seam.z - 1.1 + side[1]);
    await a.page.keyboard.press("v");
    await face(side);
    await sees("first sight in the mine: pick in hand, lantern lit", (g) => !!g.held && g.lit && g.lantern);
    await snap("1-mine-first-sight");
    await work("the seam is struck with the pick, overhead", /./, /Mine|Split|Strike/i, false, "2-mine-swing");
  }
  if (part !== "mine") {
    await give("wpn_iron_sword");
    if (!a) { a = await newPlayer(session, "Fen", { code: b.code }); await a.V("god", true); await a.page.keyboard.press("v"); }
    await a.V("setHour", 12);
    const node = async (kind, id) => (await b.V("nodes", kind)).find((n) => n.id === id);
    const stand = async (n, side) => {
      await a.teleport("over", n.x + side[0], n.z + side[1]);
      await b.teleport("over", n.x - 1.5, n.z);
      await b.V("face", Math.PI / 2, 0.1, Math.PI / 2);
      await face([side[0] + 1.1, side[1]]);
    };
    await stand(await node("wood", "wood_1"), [-1.6, 3]);
    await sees("by day: a sword in hand and no light", (g) => /sword/.test(g.held) && !g.lit && !g.lantern);
    await work("a tree is felled with an axe", /axe|hatchet|made:/, /^Chop/, true, "3-chop");
    await give("wpn_stone_pick");
    await give("wpn_iron_sword");
    await stand(await node("copper", "copper_2"), [-1.6, 2.8]);
    await work("copper is broken with a pick", /made:/, /^(Mine|Gather)/, true, "4-copper");
    // the realm's clock would put the hour back within seconds
    const hold = (h) => a.page.evaluate((h) => { clearInterval(window.__hour); window.__hour = setInterval(() => window.__veyr.setHour(h), 30); }, h);
    await stand(await node("wood", "wood_1"), [-3.6, 1.6]);
    await hold(23);
    await sees("night falls: the lantern is lit", (g) => g.lit && g.lantern);
    if (shots) await a.frames(70); // dusk takes a moment
    await snap("5-night");
    await hold(12);
    await sees("morning: it is put out", (g) => !g.lit && !g.lantern);
  }
  const errors = [...a.errors, ...b.errors];
  check(!errors.length, "no page errors", errors.slice(0, 3));
} catch (e) {
  check(false, "exception", String(e?.stack ?? e));
} finally {
  await browser.close();
  stack.stop();
}
console.log(fails.length ? `\n${fails.length} FAILED` : "\nALL OK");
process.exit(fails.length ? 1 : 0);
