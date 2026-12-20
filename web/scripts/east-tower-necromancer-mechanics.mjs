import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { arg, open, OX } from "./lib/harness.mjs";

const out = arg("out", "");
assert.ok(out, "Pass --out with an evidence directory");
mkdirSync(out, { recursive: true });
const touch = process.argv.includes("--mobile");
const baseline = process.argv.includes("--baseline");
const label = `${baseline ? "baseline" : "branch"}-${touch ? "mobile" : "desktop"}`;
const h = await open({
  url: arg("url", "http://127.0.0.1:4173/"), width: touch ? 844 : 1280, height: touch ? 390 : 720,
  dpr: Number(arg("dpr", "1")), seed: 23, touch, serviceWorkers: "block", query: "?bench=1&fixed=1&hold=1&batchSteps=1",
});
const { ctx, page, V } = h;
const cdp = await ctx.newCDPSession(page);
const step = (n) => V("step", n);
const state = () => V("state");
const foe = async (key) => (await V("zoneMobs", "waste")).find((m) => m.key === key);
const count = (s, id) => s.items.reduce((n, stack) => {
  const [item, quantity] = stack.split(":");
  return n + (item === id ? Number(quantity) : 0);
}, 0);
const shot = async (name) => {
  let timer;
  try {
    const { data } = await Promise.race([
      cdp.send("Page.captureScreenshot", { format: "png", captureBeyondViewport: false, fromSurface: false }),
      new Promise((_, reject) => { timer = setTimeout(() => reject(new Error(`Screenshot timed out: ${name}`)), 30000); }),
    ]);
    writeFileSync(join(out, `${label}-${name}.png`), Buffer.from(data, "base64"));
  } finally { clearTimeout(timer); }
};

// Fixture only: put the fresh local character at the existing tower objective.
// No kill count, death, loot or gate is written by the fixture.
await page.addInitScript(() => {
  const NativeWorker = window.Worker;
  window.Worker = class extends NativeWorker {
    constructor(url, options) {
      super(url, options);
      if (options?.name !== "veyrmarch-solo-db") return;
      window.__placeAtTowerObjective = () => new Promise((resolve, reject) => {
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
const waitForObjective = (text, sub = "") => page.waitForFunction(([text, sub]) => {
  const o = window.__veyr.objective();
  return o.text === text && o.sub.includes(sub);
}, [text, sub], { timeout: 30000 });
const place = async (key) => {
  const m = await foe(key);
  const x = m.x + (key === "wn1" ? -6 : 6);
  assert.equal((await V("ground", x, m.z)).blocked, false, "clear tower approach");
  await V("teleport", x, m.z, "waste");
  const yaw = Math.sign(m.x - x) * Math.PI / 2;
  await V("face", yaw, 0.38, yaw);
};
const moveAcross = async (distance) => {
  const { x, z } = await state();
  assert.equal((await V("ground", x, z + distance)).blocked, false, "clear sidestep ground");
  await V("teleport", x, z + distance, "waste");
};
const waitForTell = (key) => page.evaluate(async (key) => {
  const game = window.__veyr;
  for (let i = 0; i < 420; i += 2) {
    if (game.zoneMobs("waste").find((m) => m.key === key).st === "tell") return;
    await game.step(2);
  }
  throw new Error(`No tower tell: ${key}`);
}, key);
const touchAt = async (name) => {
  const box = await page.getByRole("button", { name, exact: true }).boundingBox();
  assert.ok(box, `touch ${name} is visible`);
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: box.x + box.width / 2, y: box.y + box.height / 2 }] });
};
const release = () => cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
const guard = async (frames) => {
  if (touch) await touchAt("Block");
  else await page.keyboard.down("KeyF");
  try { await step(frames); }
  finally {
    if (touch) await release();
    else await page.keyboard.up("KeyF");
  }
};
const pyre = async () => {
  await place("wn1");
  await waitForTell("wn1");
  await step(59);
  assert.equal((await foe("wn1")).st, "tell", "pyre warns longer than Soulfire and has locked its target");
};
const half = async (key) => {
  await place(key);
  assert.ok((await V("hitMob", "necromancer", 131)).dealt > 0);
  const hp = (await foe(key)).hp;
  assert.ok(hp > 0 && hp <= 130, `${key} below half HP: ${hp}`);
};
const soulfire = async (key, name) => {
  await waitForTell(key);
  await step(31);
  assert.equal((await foe(key)).st, "tell");
  if (name) await shot(name);
  const hp = (await state()).hp;
  await moveAcross(4.25);
  await step(30);
  assert.notEqual((await foe(key)).st, "tell", `${key} retains its short Soulfire tell`);
  assert.equal((await state()).hp, hp, "sidestep avoids locked Soulfire");
  await step(76);
};

try {
  console.log(`${label}: entering solo`);
  await h.enter("East Tower");
  console.log(`${label}: loading Wasteland and setting the local quest fixture`);
  await page.evaluate(() => {
    window.__veyr.loadZone("waste").then((ok) => { window.__towerZoneLoaded = ok; });
  });
  await page.waitForFunction(() => window.__towerZoneLoaded === true);
  await V("setHour", 11);
  assert.deepEqual(await foe("wn1"), { key: "wn1", k: "necromancer", x: OX.waste + 96, z: -70, hp: 260, alive: true, st: "idle" });
  await place("wn1");
  assert.equal(await page.evaluate(() => window.__placeAtTowerObjective()), 1);
  await V("refresh");
  await waitForObjective("Silence the towers", "0/2");
  await V("camDistance", 8);
  await soulfire("wn1", "opening-soulfire");
  await half("wn1");
  if (baseline) {
    await soulfire("wn1", "half-hp-warning");
  } else {
    await pyre();
    await shot("half-hp-warning");
    const edgeHp = (await state()).hp;
    await moveAcross(4.25);
    await step(120);
    assert.equal((await state()).hp, edgeHp, "sidestepping the locked Pyre circle avoids damage");

    await pyre();
    const blockHp = (await state()).hp;
    await guard(34);
    const blocked = blockHp - (await state()).hp;
    assert.ok(blocked > 0 && blocked < 36, `early block reduces 36 raw damage, got ${blocked}`);
    await shot("guard");
    await step(104);

    await pyre();
    await step(19);
    assert.equal((await foe("wn1")).st, "tell");
    const parryHp = (await state()).hp;
    await guard(16);
    assert.equal((await foe("wn1")).st, "stagger", "timed guard parries Pyre");
    assert.equal((await state()).hp, parryHp);
    await shot("parry");
    await step(28);

    await pyre();
    await step(20);
    assert.equal((await foe("wn1")).st, "tell");
    const dodgeHp = (await state()).hp;
    if (touch) {
      await touchAt("Dodge");
      await release();
    } else await page.keyboard.press("Space");
    await step(16);
    assert.equal((await state()).action, "dodge");
    assert.equal((await state()).hp, dodgeHp, "timed dodge avoids Pyre");
    await shot("dodge");
    console.log(`${label}: sidestep took 0, block took ${blocked}, parry and dodge took 0`);
    // Let the clean dodge's slow motion expire before timing the control cast.
    await step(30);
  }

  await place("wn1");
  const before = await state();
  assert.equal(await V("soloPlace"), true);
  assert.equal((await V("hitMob", "necromancer", 1000)).alive, false);
  assert.equal((await foe("wn1")).alive, false);
  await waitForObjective("Silence the towers", "1/2");
  const after = await state();
  const delta = (id) => count(after, id) - count(before, id);
  assert.equal(delta("coin_crown"), 60);
  assert.equal(delta("mat_grave_dust"), 3);
  const draught = delta("cons_greater_draught");
  const ember = delta("mat_ember_shard");
  assert.ok([0, 1].includes(draught) && [0, 1].includes(ember));
  await shot("loot-and-credit");

  await half("wn2");
  await soulfire("wn2", "control-wn2-soulfire");
  await place("wn2");
  assert.equal(await V("soloPlace"), true);
  assert.equal((await V("hitMob", "necromancer", 1000)).alive, false);
  assert.equal((await foe("wn2")).alive, false);
  await waitForObjective("Open the bone gate");
  assert.equal((await foe("wgc")).alive, true);
  assert.match((await V("travel", "waste_citadel")).shut, /while the Grave Confessor/);
  assert.deepEqual(h.errors, []);
  console.log(`PASS ${label}: wn1 +60 Crowns, +3 Grave Dust, draught +${draught}, ember +${ember}; 1/2 credit, wn2 retained Soulfire; 2/2 advanced to still-shut Bone Gate`);
} catch (error) {
  await shot("failure").catch(() => {});
  throw error;
} finally {
  await h.browser.close();
}
