// Two players: your partner's name and tag must never sit behind the objective banner. The watcher turns and tilts their view
// so the nameplate passes it, with the partner standing, fighting, crafting, down and mining; where the banner is in
// the way the whole plate hangs just under it, and elsewhere it is left where it was.
//   npm run mp:build && node scripts/remote-banner-mp-check.mjs [--shots <folder>] [--port 8787] [--size 844x390]
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { launch, newPlayer, startStack, until } from "./mp/driver.mjs";
import { arg } from "./lib/harness.mjs";

const shots = arg("shots", "");
if (shots) mkdirSync(shots, { recursive: true });
const port = Number(arg("port", "8787"));
const size = arg("size", "844x390").split("x").map(Number);
const fails = [];
const check = (ok, what, more) => {
  console.log(`${ok ? "ok  " : "FAIL"} ${what}  ${JSON.stringify(more ?? "")}`);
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
    window.__ring = () => {
      const p = window.__veyr?.online()?.peers[0];
      let ring = null, count = 0;
      for (const scene of window.__scenes) scene.traverse((o) => { if (o.name === "peer-ring") { ring = o; count++; } });
      if (!p || !ring) return null;
      return { count, shown: ring.visible, off: Math.hypot(ring.position.x - p.x, ring.position.z - p.z), y: ring.position.y, yaw: ring.rotation.y,
        opacity: Math.round(ring.material.opacity * 100) / 100, scale: Math.round(ring.scale.x * 100) / 100, colour: ring.material.color.getHexString(), tris: ring.geometry.getAttribute("position").count / 3 };
    };
  });
  return ctx;
};
const session = { stack, browser, players: [], size, renderEvery: 12 };

try {
  const b = await newPlayer(session, "Rowan");
  await b.V("god", true);
  const a = await newPlayer(session, "Fen", { code: b.code });
  await a.V("god", true);
  await a.V("setHour", 12);
  await a.page.keyboard.press("v");
  const tree = (await b.V("nodes", "wood")).find((n) => n.id === "wood_1");
  await a.teleport("over", tree.x - 1.6, tree.z + 3.4);
  await b.teleport("over", tree.x - 1.5, tree.z);
  let yaw = Math.atan2(0.1, -3.4);
  let who = "Rowan";
  const read = () => a.page.evaluate((who) => {
    const plate = [...document.querySelectorAll(".vm-plate")].find((p) => p.firstChild.textContent.includes(who)), tag = plate?.querySelector(".vm-doing"), banner = document.querySelector(".vm-objective");
    if (!plate || !banner || plate.style.display === "none") return null;
    // a place name takes the banner's spot for a few seconds on arriving, and there is nothing to keep clear of then
    if (!banner.checkVisibility({ visibilityProperty: true })) return { away: true };
    const box = (n) => { const r = n.getBoundingClientRect(); return { l: r.left, r: r.right, t: r.top, b: r.bottom, h: r.height }; };
    const o = box(banner), name = box(plate.firstChild), tagged = tag.style.display !== "none", t = tagged ? box(tag) : null;
    const meet = (p) => !!p && p.l < o.r && p.r > o.l && p.t < o.b - 0.5 && p.b > o.t + 0.5;
    const top = tagged ? t.t : name.t;
    // printed over a townsperson's name label (play/npc-plates.ts)
    const mine = [name, t].filter(Boolean);
    const onLabel = [...document.querySelectorAll(".vm-npc")].filter((e) => Number(e.style.opacity) > 0.3)
      .flatMap((e) => [...e.querySelectorAll("b, i")].map((w) => ({ w: w.textContent, ...box(w) })))
      .filter((l) => mine.some((m) => m.l < l.r - 1 && m.r > l.l + 1 && m.t < l.b - 1 && m.b > l.t + 1)).map((l) => l.w);
    const labels = [...document.querySelectorAll(".vm-npc")].filter((e) => Number(e.style.opacity) > 0.6)
      .map((e) => ({ name: e.querySelector("b").textContent, ...box(e) })).filter((l) => l.r > 0 && l.l < innerWidth);
    // how near the plate is to the nearest label, sideways: under 0 they share a column, so one had to move
    const beside = Math.min(1e9, ...labels.map((l) => Math.max(l.l - box(plate).r, box(plate).l - l.r)));
    // how far in behind a HUD panel a plate has been moved (a plate left where its owner stands does not count)
    const under = [...document.querySelectorAll(".vm-vitals, .vm-party, .vm-compass, .vm-tracker")].map(box)
      .some((h) => mine.some((m) => m.l < h.r - 1 && m.r > h.l + 1 && m.t < h.b - 1 && m.b > h.t + 1));
    return { under, onLabel, shown: labels.map((l) => l.name), beside: Math.round(beside), tagged, solid: tagged && Number(tag.style.opacity) > 0.9, text: tagged ? tag.textContent : "", nameHidden: meet(name), tagHidden: meet(t), order: !tagged || t.b <= name.t + 0.5,
      held: Math.abs(top - (o.b + 2)) <= 1.5, top: Math.round(top), banner: [Math.round(o.t), Math.round(o.b)] };
  }, who);
  /** the views where the banner is in the way and where it is clear, read while the partner's tag says `word` */
  const under = async (word, renew, before) => {
    const held = [], free = [];
    let missed = 0;
    let turn2 = false;
    for (const turn of [0, -0.65, 0.65]) {
      if (turn2) break;
      // a tall screen needs a steeper look to lift the plate to the banner
      for (let pitch = -0.6; pitch <= 0.65 && (held.length < 2 || free.length < 2 || (word === "Trading" && pitch <= 0.3)); pitch += 0.022) {
        if (before) await before();
        await a.V("face", yaw + turn, pitch, yaw + turn);
        let got = null;
        await until(async () => { await a.frames(2); got = await read(); return !got || (got.text === word && (!word || got.solid)); }, { timeout: 8000, every: 120 }); // (a banner put away has no text)
        if (got?.text !== word || (word && !got.solid)) {
          // a seam or a supply can run out under them: start the job again elsewhere
          if (++missed % 3 === 0 && renew) await renew();
          if (missed >= 12) { turn2 = true; break; }
          continue;
        }
        const seen = { turn, pitch: Math.round(pitch * 1000) / 1000, ...got };
        (got.held ? held : free).push(seen);
      }
    }
    // the picture, after the readings: at a view where the plate was held, on a fresh seam when the job uses one up
    if (shots && held.length) {
      if (before) await before();
      if (renew) await renew();
      const { turn, pitch } = held[0];
      await a.V("face", yaw + turn, pitch, yaw + turn);
      await a.V("renderMin", 1);
      await a.frames(3);
      const on = await until(async () => { const g = await read(); return !!g && !g.away && (!word || (g.text === word && g.solid)); }, { timeout: 30000, every: 60 });
      check(on.ok, `${word || "standing"}: it is on show in the picture`, await read());
      await a.page.screenshot({ path: join(shots, `${word.toLowerCase().replace(/ /g, "-") || "standing"}.png`) });
      await a.V("renderMin", 12);
    }
    const all = [...held, ...free];
    const what = word || "standing";
    check(held.length >= 2 && free.length >= 1, `${what}: read both at the banner and clear of it`, { held: held.length, free: free.length, highest: Math.min(...all.map((s) => s.top)), banner: all[0]?.banner });
    const hid = all.filter((s) => s.nameHidden || s.tagHidden);
    check(all.length > 0 && !hid.length, `${what}: neither word nor name is behind the banner`, { hidden: hid.length, first: hid[0] });
    check(all.every((s) => s.order), `${what}: the word stays above the name`, all.find((s) => !s.order));
    const over = all.filter((s) => s.onLabel.length);
    check(!over.length, `${what}: nothing is printed over anyone's name label`, { views: over.length, of: all.length, first: over[0] });
    if (word === "Trading") {
      const near = all.filter((s) => s.shown.includes("Corrin") && s.beside < 0);
      check(near.length > 0, "Trading: some of those views have Corrin's label in the plate's own column", { views: near.length, of: all.length });
      const hidden = near.filter((s) => s.under);
      console.log("     beside Corrin's label and under a HUD panel:", hidden.length, "of", near.length);
      if (shots && near.length) {
        // the most level look straight ahead, so both labels sit mid-picture
        const { turn, pitch } = [...near].sort((x, y) => Math.abs(x.turn) - Math.abs(y.turn) || Math.abs(x.pitch - 0.08) - Math.abs(y.pitch - 0.08))[0];
        await a.V("face", yaw + turn, pitch, yaw + turn);
        await a.V("renderMin", 1);
        await a.frames(3);
        await until(async () => { const g = await read(); return !!g?.solid && g.shown.includes("Corrin"); }, { timeout: 20000, every: 80 });
        await a.page.screenshot({ path: join(shots, "trading-label.png") });
        await a.V("renderMin", 12);
      }
    }
  };
  /** keeps the partner at something while their tag is read */
  const whileDoing = async (word, step, every = 500, renew, before) => {
    let going = true;
    const loop = (async () => { while (going) { await step(); await a.page.waitForTimeout(every); } })();
    try { await under(word, renew, before); } finally { going = false; await loop; }
  };
  await until(async () => { const g = await read(); return !!g && !g.away; }, { timeout: 30000, every: 200 });
  await under("");
  // each swing steps them forward: put them back so they do not walk out of the watcher's view
  const spot = () => b.teleport("over", tree.x - 1.5, tree.z);

  await whileDoing("Fighting", () => b.page.keyboard.press("j"), 500, undefined, spot);
  await spot();

  // stone knives: unlike bandages (four is the most anyone carries) there is room for a backpack of them
  await stack.dev("give", { char: b.char, def: "mat_flint", n: 40 });
  await stack.dev("give", { char: b.char, def: "mat_wood", n: 20 });
  await b.V("refresh");
  await b.page.keyboard.press("i");
  await b.page.locator(".vm-tabs").getByRole("button", { name: /^Craft/ }).evaluate((e) => e.click());
  await whileDoing("Crafting", () => b.page.evaluate(() => document.querySelector('button[aria-label^="Craft Stone Knife"]:not([disabled])')?.click()), 2200);
  await b.page.keyboard.press("Escape");

  // trading: Rowan at Corrin's stall with the counter open, Fen behind them
  const toStall = async (who2) => {
    await who2.teleport("over", 4.6, -2.6);
    await who2.V("face", Math.PI, 0.1, Math.PI);
    const openButton = who2.page.locator('button[aria-label^="Trade with"]');
    const opened = await until(async () => {
      if ((await who2.V("state")).mode === "shop") return true;
      if (await openButton.count()) await openButton.first().evaluate((e) => e.click());
      else {
        if ((await who2.V("state")).mode !== "talk") await who2.V("interact");
        // the button can be slow to draw: another press before it would shut the conversation again
        await openButton.first().waitFor({ state: "attached", timeout: 5000 }).catch(() => who2.V("interact"));
      }
      await who2.page.waitForTimeout(400);
      return (await who2.V("state")).mode === "shop";
    }, { timeout: 30000, every: 200 });
    check(opened.ok, `${who2 === b ? "Rowan" : "Wren"} has Corrin's counter open`, await who2.V("prompt"));
  };
  const word = async () => (await read())?.text ?? null;
  const becomes = async (want, what) => {
    const r = await until(async () => (await word()) === want, { timeout: 15000, every: 150 });
    check(r.ok, what, await word());
  };
  const shut = () => b.page.keyboard.press("Escape");
  await a.V("loadZone", "over");
  await a.teleport("over", 4.6, 0.8);
  yaw = Math.PI;
  await a.V("face", yaw, 0.1, yaw);
  await toStall(b);
  await a.V("face", yaw, 0.1, yaw);
  await under("Trading");
  await shut();
  await a.V("face", yaw, 0.1, yaw);
  await becomes("", "the word goes when the counter is shut");
  await toStall(b);
  await becomes("Trading", "and comes back when it is opened again");
  await shut();
  await becomes("", "shut again");
  // nobody can be struck at an open counter, but they can while talking over Corrin's barter offers
  const talking = await until(async () => {
    if ((await word()) === "Trading") return true;
    await b.V("interact");
    await a.page.waitForTimeout(900);
    return (await word()) === "Trading";
  }, { timeout: 30000, every: 200 });
  check(talking.ok && (await b.V("state")).mode === "talk", "talking over barter offers reads Trading", await b.V("state").then((s) => s.mode));
  await b.V("god", false);
  await until(async () => { if ((await b.net()).dead) return true; await b.V("takeBlow", 9999, "test"); return (await b.net()).dead; }, { timeout: 12000, every: 250 });
  await becomes("Needs help", "falling over the offers reads Needs help, not Trading");
  await under("Needs help");

  // mining needs the mine: a second partner spot, with the watcher behind them as above
  const c = await newPlayer(session, "Wren", { code: b.code });
  await c.V("god", true);
  await stack.dev("give", { char: c.char, def: "wpn_iron_pick", n: 1, equip: true });
  await c.V("refresh");
  await b.page.close();
  await c.V("loadZone", "mine");
  await c.teleport("mine", 4, 4);
  let seams = [];
  await until(async () => (seams = (await c.V("mining")).nodes ?? []).length > 0, { timeout: 20000, every: 300 });
  const used = new Set();
  /** a seam not yet worked, with Wren at it and Fen behind them */
  const atSeam = async () => {
    const live = (await c.V("mining")).nodes.filter((n) => n.left > 0 && !used.has(n.id));
    const seam = live.find((n) => n.ore === "copper") ?? live[0];
    if (!seam) return;
    used.add(seam.id);
    await c.teleport("mine", seam.x - 17000 - 2.3, seam.z - 1.1);
    const to = Math.atan2(2.3, 1.1);
    await c.V("face", to, 0.1, to);
    await a.teleport("mine", seam.x - 17000 - 4.6, seam.z - 2.3);
  };
  await a.V("loadZone", "mine");
  await atSeam();
  who = "Wren";
  yaw = Math.atan2(2.3, 1.2);
  await until(async () => { const g = await read(); return !!g && !g.away; }, { timeout: 30000, every: 200 });
  await whileDoing("Mining", () => c.V("interact"), 500, atSeam);
  // leaving: Wren trades, then quits the realm with the counter still open
  await c.V("loadZone", "over");
  await a.V("loadZone", "over");
  await a.teleport("over", 4.6, 0.8);
  yaw = Math.PI;
  await a.V("face", yaw, 0.1, yaw);
  await toStall(c);
  await becomes("Trading", "Wren reads Trading at the counter");
  await c.page.close();
  const left = await until(async () => (await read()) === null, { timeout: 45000, every: 300 });
  check(left.ok, "the word and the nameplate go when they leave", await read());
  const errors = session.players.flatMap((p) => p.errors);
  check(!errors.length, "no page errors", errors.slice(0, 3));
} catch (e) {
  check(false, "exception", String(e?.stack ?? e));
} finally {
  await browser.close();
  stack.stop();
}
console.log(fails.length ? `\n${fails.length} FAILED` : "\nALL OK");
process.exit(fails.length ? 1 : 0);
