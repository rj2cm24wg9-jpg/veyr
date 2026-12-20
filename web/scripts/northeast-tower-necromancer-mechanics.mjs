import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { arg, open, OX } from "./lib/harness.mjs";

const url = arg("url", "http://127.0.0.1:4173/");
assert.ok(["127.0.0.1", "localhost", "[::1]"].includes(new URL(url).hostname));
const out = arg("out", "");
assert.ok(out, "Pass --out with an evidence directory");
mkdirSync(out, { recursive: true });
const touch = process.argv.includes("--mobile");
const baseline = process.argv.includes("--baseline");
const label = `${baseline ? "baseline" : "branch"}-${touch ? "mobile" : "desktop"}`;
const h = await open({
  url, width: touch ? 844 : 1280, height: touch ? 390 : 720, touch,
  dpr: 0.65, seed: 23, serviceWorkers: "block", query: "?bench=1&fixed=1&hold=1&batchSteps=1",
});
const { ctx, page, V } = h;
const cdp = await ctx.newCDPSession(page);
const step = (n) => V("step", n);
const state = () => V("state");
const foe = async (key) => (await V("zoneMobs", "waste")).find((m) => m.key === key);
const count = (items, id) => items.reduce((n, stack) => {
  const [item, quantity] = stack.split(":");
  return n + (item === id ? Number(quantity) : 0);
}, 0);
const shot = async (name) => {
  await V("renderMin", 1);
  try {
    await step(2);
    const { data } = await cdp.send("Page.captureScreenshot", { format: "png", captureBeyondViewport: false, fromSurface: false });
    writeFileSync(join(out, `${label}-${name}.png`), Buffer.from(data, "base64"));
  } finally { await V("renderMin", 24); }
};

// Start the disposable solo save at the existing objective without writing kills, loot or flags.
await page.addInitScript(() => {
  const Worker = window.Worker;
  window.Worker = class extends Worker {
    constructor(url, options) {
      super(url, options);
      if (options?.name !== "veyrmarch-solo-db") return;
      window.__startTowerObjective = () => new Promise((resolve, reject) => {
        const id = -1;
        const receive = ({ data }) => {
          if (data.id !== id) return;
          this.removeEventListener("message", receive);
          if (data.ok) resolve(data.result.affectedRows);
          else reject(new Error(data.error.message));
        };
        this.addEventListener("message", receive);
        this.postMessage({
          id, op: "query",
          sql: `update vm_characters set quests = quests || $1::jsonb where id in
                (select character_id from vm_members where left_at is null)`,
          params: [JSON.stringify({
            ...Object.fromEntries(["q_bell", "q_cookie", "q_gate", "q_collar", "q_oath", "q_causeway", "q_keep"]
              .map((quest) => [quest, { s: 0, b: 0, done: true }])),
            q_wasteland: { s: 3, b: 0, done: false },
          })],
        });
      });
    }
  };
});
const objective = (text, sub = "") => page.waitForFunction(([text, sub]) => {
  const o = window.__veyr.objective();
  return o.text === text && o.sub.includes(sub);
}, [text, sub], { timeout: 30000 });

async function at(x, z, yaw, pitch = 0.52) {
  assert.equal((await V("ground", x, z)).blocked, false, `clear tower ground at ${x},${z}`);
  await V("face", yaw, pitch, yaw);
  await V("teleport", x, z, "waste");
}

async function place(key, distance = 6) {
  const { x, z } = await foe(key);
  const side = key === "wn3" ? -1 : 1;
  await at(x + side * distance, z, -side * Math.PI / 2);
}

const waitForTell = (key) => page.evaluate(async (key) => {
  const game = window.__veyr;
  for (let i = 0; i < 420; i += 2) {
    if (game.zoneMobs("waste").find((m) => m.key === key).st === "tell") return;
    await game.step(2);
  }
  throw new Error(`No tower tell: ${key}`);
}, key);

const touchDown = async (name) => {
  const box = await page.getByRole("button", { name, exact: true }).boundingBox();
  assert.ok(box, `touch ${name} is visible`);
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: box.x + box.width / 2, y: box.y + box.height / 2 }] });
};
const release = () => cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
async function guard(frames) {
  if (touch) await touchDown("Block"); else await page.keyboard.down("KeyF");
  try { await step(frames); }
  finally { if (touch) await release(); else await page.keyboard.up("KeyF"); }
}

async function soulfire(key, capture) {
  await place(key);
  await waitForTell(key);
  await step(31);
  assert.equal((await foe(key)).st, "tell");
  if (capture) await shot(capture);
  const { x, z, hp } = await state();
  await at(x, z - 4.25, 0);
  await step(30);
  assert.notEqual((await foe(key)).st, "tell", `${key} retained its short Soulfire warning`);
  assert.equal((await state()).hp, hp, "left the locked Soulfire circle");
  await step(76);
}

async function half(key) {
  await place(key);
  assert.ok((await V("hitMob", "necromancer", 130)).dealt > 0);
  const hp = (await foe(key)).hp;
  assert.equal(hp, 130, `${key} at exactly half HP`);
  await step(18);
}

async function curtain() {
  await place("wn3");
  const start = await page.evaluate(async () => {
    const game = window.__veyr;
    const current = () => game.zoneMobs("waste").find((m) => m.key === "wn3").st;
    const before = current();
    if (before === "tell") throw new Error("Can't time Pall Curtain: tell is already in progress");
    for (let i = 0; i < 420; i++) {
      await game.step(1);
      if (current() === "tell") return { before, time: game.state().time };
    }
    throw new Error("No fresh Pall Curtain tell");
  });
  await step(59);
  assert.equal((await foe("wn3")).st, "tell", "Curtain warns longer than Soulfire and has locked its facing");
  return start;
}

async function finishWarning(start) {
  const duration = await page.evaluate(async (time) => {
    const game = window.__veyr;
    const current = () => game.zoneMobs("waste").find((m) => m.key === "wn3").st;
    for (let i = 0; i < 30 && current() === "tell"; i++) await game.step(1);
    if (current() !== "active") throw new Error(`Expected Curtain to enter active from its tell, saw ${current()}`);
    return game.state().time - time;
  }, start.time);
  assert.ok(duration >= 1.4 - 1e-9 && duration <= 1.4 + 1 / 60 + 1e-9, `full 1.4s warning, got ${duration.toFixed(4)}s`);
  return duration;
}

async function defenses() {
  const first = await curtain();
  const { x, z, hp } = await state();
  const caster = await foe("wn3");
  await V("camDistance", 8);
  const oldYaw = Math.atan2(x - caster.x, z - caster.z);
  const movedYaw = Math.atan2(x + 1.5 - caster.x, z - 4.2 - caster.z);
  const turn = Math.abs(Math.atan2(Math.sin(movedYaw - oldYaw), Math.cos(movedYaw - oldYaw)));
  const radius = Math.hypot(x + 1.5 - caster.x, z - 4.2 - caster.z);
  assert.ok(turn > 0.55 && turn < 1.6 && radius > 5.05 && radius < 6.95, "late move would be in the band if the caster turned to follow");
  await at(x + 1.5, z - 4.2, 0.82, 0.72);
  await step(9);
  assert.equal((await foe("wn3")).st, "tell", "captured the locked warning");
  await shot("pall-curtain-pulled-back");
  const duration = await finishWarning(first);
  await step(30);
  assert.equal((await state()).hp, hp, "beyond the end of the locked band takes no damage");

  await curtain();
  await guard(36);
  const blocked = hp - (await state()).hp;
  assert.ok(blocked > 0 && blocked < 36, `block reduces 36 damage, got ${blocked}`);
  await step(110);

  await curtain();
  await step(19);
  const parryHp = (await state()).hp;
  await guard(16);
  assert.equal((await foe("wn3")).st, "stagger", "timed block parries Pall Curtain");
  assert.equal((await state()).hp, parryHp);
  const postParry = await curtain();
  assert.equal(postParry.before, "stagger", "watched the next windup from the parry stagger");
  await step(21);
  assert.equal((await foe("wn3")).st, "tell", "post-parry cast is still telegraphing before the dodge");
  const dodgeHp = (await state()).hp;
  if (touch) { await touchDown("Dodge"); await release(); } else await page.keyboard.press("Space");
  const postParryDuration = await finishWarning(postParry);
  await step(12);
  assert.equal((await state()).action, "dodge");
  assert.equal((await state()).hp, dodgeHp);
  assert.notEqual((await foe("wn3")).st, "tell", "attack resolved during the dodge");
  for (let i = 0; i < 24 && (await state()).action === "dodge"; i++) await step(3);
  assert.equal((await state()).action, "none", "dodge finished before moving to the next test");
  console.log(`${label}: initial and post-parry warnings ${duration.toFixed(4)}s and ${postParryDuration.toFixed(4)}s; facing locked; past the end, parry and dodge took 0; block took ${blocked}`);
}

async function claim(key, text, sub) {
  await place(key, 1.2);
  const before = (await state()).items;
  assert.equal(await V("soloPlace"), true);
  assert.equal((await V("hitMob", "necromancer", 1000)).alive, false);
  assert.equal((await foe(key)).alive, false);
  await objective(text, sub);
  const after = (await state()).items;
  const delta = (id) => count(after, id) - count(before, id);
  assert.equal(delta("coin_crown"), 60);
  assert.equal(delta("mat_grave_dust"), 3);
  const draught = delta("cons_greater_draught");
  const ember = delta("mat_ember_shard");
  assert.ok([0, 1].includes(draught) && [0, 1].includes(ember));
  return `${key} +60 Crowns, +3 Grave Dust, Draught +${draught}, Ember +${ember}`;
}

try {
  console.log(`${label}: entering solo`);
  const entering = h.enter("Northeast Tower");
  entering.catch(() => {});
  await page.locator(".vm-title").waitFor({ timeout: 120000 });
  await V("renderMin", 24);
  await entering;
  console.log(`${label}: entered solo; loading Wasteland`);
  assert.equal(await V("loadZone", "waste"), true);
  await V("setHour", 11);
  for (const [key, x, z] of [["wn1", 96, -70], ["wn2", -96, 70], ["wn3", 92, 96]]) {
    assert.deepEqual(await foe(key), { key, k: "necromancer", x: OX.waste + x, z, hp: 260, alive: true, st: "idle" });
  }
  await place("wn3");
  assert.equal(await page.evaluate(() => window.__startTowerObjective()), 1);
  await V("refresh");
  await objective("Silence the towers", "0/2");
  console.log(`${label}: real tower spawns and 0/2 objective loaded`);
  await V("camDistance", 8);
  await soulfire("wn3", "opening-soulfire");
  await half("wn3");
  if (baseline) await soulfire("wn3", "half-hp-warning");
  else await defenses();

  const first = await claim("wn3", "Silence the towers", "1/2");
  await step(3);
  await shot("wn3-loot-and-credit");
  await half("wn2");
  await soulfire("wn2");
  const second = await claim("wn2", "Open the bone gate");
  assert.equal((await foe("wn1")).alive, true);
  assert.equal((await foe("wgc")).alive, true);
  assert.match((await V("travel", "waste_citadel")).shut, /while the Grave Confessor/);
  assert.deepEqual(h.errors, []);
  console.log(`PASS ${label}: ${first}; ${second}; towers 0/2 → 1/2 → 2/2 with wn1 alive; Bone Gate still shut`);
} catch (error) {
  await shot("failure").catch(() => {});
  throw error;
} finally {
  await h.browser.close();
}
