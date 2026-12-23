// Two players: each sees what the other holds, in the hand it is held in, sitting there exactly as it does for its owner, and
// the weapon put away on the back. Both ways round, through a tool, a swap, a bow and putting everything away.
// Read from the two scenes as drawn (three announces every Scene to its devtools), so it runs on any build. Temporary local
// realm; no outside requests.
//   npm run mp:build && node scripts/remote-held-mp-check.mjs [--watcher Fen|Rowan] [--part swap|first] [--bk] [--shots <folder>] [--patience 25] [--port 8787]
// --part first: Rowan is fully dressed before Fen ever joins, then swaps, sells what is on the back, sells what is in the hand,
// and reloads. --bk: the build has Docs/architecture/held/remote-back-game-ts.patch, so the back must be right in all of them.
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { launch, newPlayer, startStack, until } from "./mp/driver.mjs";
import { arg } from "./lib/harness.mjs";

const shots = arg("shots", "");
if (shots) mkdirSync(shots, { recursive: true });
const only = arg("watcher", ""); // one way round only, so that the two can run side by side
const part = arg("part", "");
const bk = process.argv.includes("--bk");
const patience = 1000 * Number(arg("patience", "25")); // seconds a sight is waited for
const port = Number(arg("port", "8787"));
/** Corrin's stall (data/shops.ts), where a weapon can be sold */
const SHOP = { id: "hf_corrin", zone: "over", x: 4.6, z: -4.2 };
const fails = [];
const check = (ok, what, more = "") => {
  console.log(`${ok ? "ok  " : "FAIL"} ${what}${ok ? "" : " " + more}`);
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
  });
  return ctx;
};
const session = { stack, browser, players: [], size: [844, 390], renderEvery: 12 };

/** What is drawn in the hands and on the back of the hero body standing nearest (x, z), measured from its visible bones. */
const look = (p, at) => p.page.evaluate(([x, z]) => {
  let body = null, best = 1;
  for (const scene of window.__scenes) scene.traverse((o) => {
    if (o.name !== "human-lod" || !o.parent?.getObjectByName("mixamorigRightHand")) return;
    const e = o.parent.matrixWorld.elements, d = Math.hypot(e[12] - x, e[14] - z);
    if (d < best) { best = d; body = o.parent; }
  });
  if (!body) return null;
  body.updateWorldMatrix(true, true);
  const seen = (o) => { for (; o && o !== body; o = o.parent) if (!o.visible) return false; return true; };
  const bone = { right: "mixamorigRightHand", left: "mixamorigLeftHand", back: "mixamorigSpine2" };
  const out = { right: null, left: null, back: null, draws: 0, tris: 0 };
  body.traverse((m) => {
    if (!m.isMesh || !m.layers.mask || !seen(m)) return;
    const g = m.geometry, n = Math.min(g.index?.count ?? g.getAttribute("position").count, g.drawRange.count) / 3;
    if (n) { out.draws++; out.tris += Math.round(n); }
  });
  body.traverse((m) => {
    if (!m.isMesh || m.isSkinnedMesh || !seen(m) || !m.geometry.getAttribute("position")) return;
    // the thing itself is what hangs directly on a place for things
    let thing = m, where = "";
    for (; thing.parent && thing !== body; thing = thing.parent) {
      const n = thing.parent.name;
      const grip = thing.parent.children.length && !thing.parent.isMesh && /handR$/.test(thing.parent.parent?.name ?? "") ? "right" : /handL$/.test(thing.parent.parent?.name ?? "") ? "left" : "";
      where = n === "stow:back" ? "back" : n === bone.right ? "right" : n === bone.left ? "left" : grip;
      if (where) break;
    }
    if (!where || out[where]) return;
    const rel = body.getObjectByName(bone[where]).matrixWorld.clone().invert().multiply(thing.matrixWorld);
    // metres, whatever units the skeleton is in
    const size = Math.cbrt(Math.abs(body.getObjectByName(bone[where]).matrixWorld.determinant()));
    const P = thing.position.clone(), Q = thing.quaternion.clone(), K = thing.scale.clone();
    rel.decompose(P, Q, K);
    out[where] = { name: thing.name, at: P.toArray().map((v) => v * size), turn: Q.toArray(), scale: K.x * size };
  });
  return out;
}, [at.x, at.z]);

const apart = (a, b) => ({
  cm: 100 * Math.hypot(...a.at.map((v, i) => v - b.at[i])),
  deg: (360 / Math.PI) * Math.acos(Math.min(1, Math.abs(a.turn.reduce((n, v, i) => n + v * b.turn[i], 0)))),
  size: Math.abs(a.scale / b.scale - 1),
});
const same = (a, b, cm = 1, deg = 1) => { const d = apart(a, b); return a.name === b.name && d.cm < cm && d.deg < deg && d.size < 0.01; };
/** things with a model of their own: the code-built stand-in shown while it loads does not count */
const MODELLED = /sword|bow/;

try {
  const b = await newPlayer(session, "Rowan");
  const hold = async (p, ...defs) => { for (const def of defs) await stack.dev("give", { char: p.char, def, n: 1, equip: true }); await p.V("refresh"); };
  const PIECES = ["head", "chest", "hands", "legs", "feet"].map((s) => "arm_steel_" + s);
  if (part === "first") {
    await b.V("god", true);
    await b.teleport("over", -41, 32);
    await hold(b, "wpn_hunting_bow", "arm_oak_shield", ...PIECES, "wpn_iron_sword");
  }
  const a = await newPlayer(session, "Fen", { code: b.code });
  for (const p of [a, b]) {
    await p.V("god", true);
    await p.V("setHour", 12);
    if (await p.V("perspective").then((v) => v.first)) await p.page.keyboard.press("v");
  }
  // side by side, each turned to the other
  await b.teleport("over", -41, 32);
  await a.teleport("over", -40, 30.2);
  /** The watcher looks at the other from their own eyes; the other faces them, or shows their back. */
  const pose = async (watcher, who, away) => {
    const [A, B] = [await watcher.state(), await who.state()];
    const to = Math.atan2(B.x - A.x, B.z - A.z);
    await watcher.V("face", to, 0.12, to);
    await who.V("face", to + (away ? 0.5 : Math.PI - 0.35), 0.12, to + (away ? 0.5 : Math.PI - 0.35));
  };
  if (part !== "swap") {
    // the wearer's own body is the reference for the clothes, plates, shield and hand; the back is what their own game stowed
    const KEYS = ["code", "skin", "cloth", "plates", "on", "weapon", "hand", "held", "shields"];
    const sees = async (what, want, name, away) => {
      let self, peer, own, drawn;
      const r = await until(async () => {
        [self, peer] = await Promise.all([b.V("gear").then((g) => g.self), a.V("gear").then((g) => g.peers.Rowan)]);
        const at = await b.state();
        [own, drawn] = await Promise.all([look(b, at), look(a, at)]);
        if (!self || !peer || !own || !drawn || !KEYS.every((k) => self[k] === peer[k]) || !want(peer)) return false;
        for (const h of ["right", "left"]) if (!!own[h] !== !!drawn[h] || (own[h] && !same(own[h], drawn[h]))) return false;
        // the same thing at the same slant, lying clear of the cuirass: its place is fixed here, since the wearer's own is taken
        // from whatever pose their body was in when the armour went on
        if (bk) return own.back?.name === drawn.back?.name && (!own.back || (apart(own.back, drawn.back).deg < 4 && apart({ ...drawn.back, at: OVER_PLATE }, drawn.back).cm < 3));
        return true;
      }, { timeout: patience, every: 250 });
      check(r.ok, `${what}${bk ? "" : ` (back: ${drawn?.back?.name || "nothing"}; Rowan's own: ${own?.back?.name || "nothing"})`}`, JSON.stringify({ self, peer, own, drawn }));
      if (drawn) console.log(`     back: ${drawn.back?.name || "nothing"}; ${drawn.draws} draws, ${drawn.tris} triangles`);
      if (!shots || !name) return;
      await pose(a, b, away);
      await a.page.keyboard.press("v");
      await a.V("renderMin", 1);
      await a.frames(4);
      await a.page.screenshot({ path: join(shots, `${name}.png`) });
      await a.V("renderMin", 12);
      await a.page.keyboard.press("v");
    };
    const OVER_PLATE = [-0.184, 0.24, -0.324];
    const steel = (s) => s.plates && /Head/.test(s.on) && /Spine/.test(s.on) && /Foot/.test(s.on) && s.shields === 1;
    // nothing can be thrown down while trading is off in the realm, so a weapon leaves them over a counter
    const drop = async (def) => {
      const at = await b.state();
      for (const it of (await b.character()).items.filter((i) => i.def === def)) {
        await stack.dev("place", { char: b.char, x: SHOP.x, z: SHOP.z, zone: SHOP.zone });
        await b.rpc("vm_sell", { p_shop: SHOP.id, p_uid: it.uid, p_n: 1 });
      }
      await stack.dev("place", { char: b.char, x: at.x, z: at.z, zone: at.zone });
      await b.V("refresh");
    };
    await sees("first sight: full steel, shield and sword", (s) => steel(s) && s.hand === "right" && s.weapon === "wpn_iron_sword", "f1-first-sight", false);
    if (shots) await sees("the same from behind", steel, "f2-first-sight-back", true);
    await hold(b, "wpn_hunting_bow");
    await sees("swapped to the bow, steel and shield still on", (s) => steel(s) && s.hand === "left", "f3-swap", true);
    await drop("wpn_iron_sword");
    await sees("the sword sold from the back", (s) => steel(s) && s.hand === "left", "f4-sold-back", true);
    await drop("wpn_hunting_bow");
    await sees("the bow sold from the hand", (s) => steel(s) && s.weapon === "wpn_fists" && !s.hand, "f5-sold-hand", true);
    await hold(b, "wpn_iron_axe", "wpn_iron_sword");
    await b.closeTab();
    await b.reopen();
    await sees("after Rowan reloads: steel, shield, sword", (s) => steel(s) && s.weapon === "wpn_iron_sword");
  }
  if (part !== "first") for (const p of [a, b]) for (const def of ["wpn_iron_pick", "wpn_hunting_bow", "wpn_iron_sword"]) await stack.dev("give", { char: p.char, def, n: 1, equip: def === "wpn_iron_sword" });
  for (const p of [a, b]) await p.V("refresh");

  /** `who` takes `def` in hand; `watcher` must see it in `hand`, sitting as it does for `who`, and `back` on the back. */
  const step = async (watcher, who, def, hand, back, what, name, away = false) => {
    await stack.dev("give", { char: who.char, def, n: 1, equip: true });
    await who.V("refresh");
    let own, peer;
    const r = await until(async () => {
      const at = await who.state();
      [own, peer] = await Promise.all([look(who, at), look(watcher, at)]);
      if (!own || !peer) return false;
      for (const h of ["right", "left"]) {
        if (h !== hand) { if (peer[h] || own[h]) return false; } else if (!own[h] || !peer[h] || (MODELLED.test(def) && !/^held:/.test(own[h].name)) || !same(own[h], peer[h])) return false;
      }
      if (back === null) return !peer.back;
      return !!peer.back && back.test(peer.back.name) && (!own.back || own.back.name !== peer.back.name || same(own.back, peer.back, 3, 4)); // the owner's is hung in mid-breath, so not to the millimetre
    }, { timeout: patience, every: 250 });
    const d = r.ok && hand ? apart(own[hand], peer[hand]) : null;
    check(r.ok, `${watcher.name} sees ${who.name} ${what}`, JSON.stringify({ own, peer }));
    if (d) console.log(`     ${peer[hand].name || def}: ${d.cm.toFixed(2)} cm and ${d.deg.toFixed(2)} degrees from how ${who.name} holds it${peer.back ? `; ${peer.back.name} on the back${own.back?.name === peer.back.name ? `, ${apart(own.back, peer.back).cm.toFixed(1)} cm off` : ""}` : ""}`);
    if (peer) console.log(`     the whole of ${who.name}, as ${watcher.name} draws them: ${peer.draws} draws, ${peer.tris} triangles`);
    if (shots && name) {
      await pose(watcher, who, away);
      await watcher.page.keyboard.press("v");
      await watcher.V("renderMin", 1);
      await watcher.frames(4);
      await watcher.page.screenshot({ path: join(shots, `${name}-${watcher.name}-sees-${who.name}.png`) });
      await watcher.page.keyboard.press("v");
      await watcher.V("renderMin", 12);
    }
  };
  if (part !== "first") for (const [watcher, who] of [[a, b], [b, a]].filter(([w]) => !only || w.name === only)) {
    await step(watcher, who, "wpn_iron_sword", "right", null, "with a sword in the right hand", "1-sword");
    await step(watcher, who, "wpn_iron_pick", "right", /sword/, "swap to a pick, the sword on the back", "2-pick", true);
    await step(watcher, who, "wpn_iron_sword", "right", /pick/, "take the sword again, the pick on the back");
    await step(watcher, who, "wpn_hunting_bow", "left", /sword/, "swap to a bow in the left hand, the sword on the back", "3-bow");
    await step(watcher, who, "wpn_fists", null, /^stowed:/, "put everything away: empty hands, a weapon on the back", "4-stowed", true);
    await step(watcher, who, "wpn_iron_sword", "right", /^stowed:/, "draw the sword again");
  }
  const errors = [...a.errors, ...b.errors];
  check(!errors.length, "no page errors", errors.slice(0, 3).join(" | "));
} catch (e) {
  check(false, "exception", String(e?.stack ?? e));
} finally {
  await browser.close();
  stack.stop();
}
console.log(fails.length ? `\n${fails.length} FAILED` : "\nALL OK");
process.exit(fails.length ? 1 : 0);
