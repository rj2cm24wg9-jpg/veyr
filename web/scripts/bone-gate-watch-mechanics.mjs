import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { arg, open, OX } from "./lib/harness.mjs";

const url = arg("url", "http://127.0.0.1:4173/");
assert.ok(["127.0.0.1", "localhost", "[::1]"].includes(new URL(url).hostname), "use a local build");
const out = arg("out", "");
assert.ok(out, "Pass --out with an evidence directory");
mkdirSync(out, { recursive: true });
const touch = process.argv.includes("--mobile");
const baseline = process.argv.includes("--baseline");
const label = `${baseline ? "baseline" : "branch"}-${touch ? "mobile" : "desktop"}`;
const { browser, ctx, page, V, enter, errors } = await open({
  url, width: touch ? 844 : 1280, height: touch ? 390 : 720, touch,
  dpr: Number(arg("dpr", "0.55")), seed: 29, serviceWorkers: "block",
  query: "?bench=1&fixed=1&hold=1&batchSteps=1",
});
const cdp = await ctx.newCDPSession(page);
const step = (n) => page.evaluate(async (n) => {
  const v = window.__veyr;
  let timeout;
  try {
    await Promise.race([
      v.step(n),
      new Promise((_, reject) => { timeout = setTimeout(() => reject(new Error(
        `step(${n}) timed out in ${v.state().mode} at HP ${v.state().hp}`,
      )), 30000); }),
    ]);
  } finally { clearTimeout(timeout); }
}, n);
const state = () => V("state");
const foe = async (key) => (await V("zoneMobs", "waste")).find((m) => m.key === key);
const gateIsShut = async () => {
  assert.match((await V("travel", "waste_citadel")).shut, /while the Grave Confessor/);
  await V("press", "close");
  assert.equal((await state()).mode, "play");
};
const count = (items, id) => items.reduce((n, stack) => {
  const [item, quantity] = stack.split(":");
  return n + (item === id ? Number(quantity) : 0);
}, 0);
async function shot(name) {
  let timer;
  try {
    const { data } = await Promise.race([
      cdp.send("Page.captureScreenshot", { format: "png", captureBeyondViewport: false, fromSurface: false }),
      new Promise((_, reject) => { timer = setTimeout(() => reject(new Error(`Screenshot timed out: ${name}`)), 30000); }),
    ]);
    writeFileSync(join(out, `${label}-${name}.png`), Buffer.from(data, "base64"));
  } finally { clearTimeout(timer); }
}

// Seed only quest acceptance/progression in a fresh browser-local save. No kills, loot, or flags.
await page.addInitScript(() => {
  const NativeWorker = window.Worker;
  window.Worker = class extends NativeWorker {
    constructor(url, options) {
      super(url, options);
      if (options?.name !== "veyrmarch-solo-db") return;
      window.__watchQuestFixture = () => new Promise((resolve, reject) => {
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
            ...Object.fromEntries(["q_bell", "q_cookie", "q_gate", "q_collar", "q_oath", "q_causeway", "q_keep", "q_wasteland"]
              .map((quest) => [quest, { s: 0, b: 0, done: true }])),
            q_bone_gate_watch: { s: 1, b: 0, done: false },
          })],
        });
      });
    }
  };
});

const objective = (text, progress = "") => page.waitForFunction(([text, progress]) => {
  const o = window.__veyr.objective();
  return o.text === text && o.sub.includes(progress);
}, [text, progress], { timeout: 45000 });

const near = async (key, distance = 3.5) => {
  const m = await foe(key);
  const z = m.z - distance;
  assert.equal((await V("ground", m.x, z)).blocked, false, `${key}: clear approach`);
  await V("teleport", m.x, z, "waste");
  await V("face", 0, 0.48, 0);
};

async function waitTell(key) {
  for (let frame = 0; frame < 510; frame += 3) {
    const mobs = await V("zoneMobs", "waste");
    if (mobs.find((m) => m.key === key).st === "tell") {
      const other = mobs.find((m) => m.key === (key === "wk1" ? "wk2" : "wk1"));
      if (other.st === "tell" || other.st === "active") throw new Error("Both watch knights committed at once");
      return;
    }
    await step(3);
  }
  assert.fail(`No tell: ${key}; ${JSON.stringify(await foe(key))}`);
}

async function startTell(key) {
  await near(key, 3.55);
  await waitTell(key);
}

async function watchLine(key) {
  // Sweep remains eligible, and a cast chosen before the alert is not replaced mid-tell.
  for (let i = 0; i < 4; i++) {
    if ((await foe(key)).st === "tell" || (await foe(key)).st === "active") await step(110);
    await startTell(key);
    await step(64);
    if ((await foe(key)).st === "tell") return;
    await step(85);
  }
  assert.fail(`${key}: no long Watch Line tell`);
}

const touchDown = async (name) => {
  const box = await page.getByRole("button", { name, exact: true }).boundingBox();
  assert.ok(box, `touch ${name} is visible`);
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: box.x + box.width / 2, y: box.y + box.height / 2 }] });
};
const touchUp = () => cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
async function guard(frames) {
  if (touch) await touchDown("Block"); else await page.keyboard.down("KeyF");
  try { await step(frames); }
  finally { if (touch) await touchUp(); else await page.keyboard.up("KeyF"); }
}

async function claim(key) {
  await near(key, 1.5);
  const before = (await state()).items;
  assert.equal(await V("soloPlace"), true);
  assert.equal((await V("hitMob", "undead_knight", 2000)).alive, false);
  assert.equal((await foe(key)).alive, false);
  await objective(key === "wk1" ? "Relieve two undead knights" : "Look into the Citadel's entry hall", key === "wk1" ? "1/2" : "");
  const after = (await state()).items;
  const delta = (id) => count(after, id) - count(before, id);
  assert.equal(delta("coin_crown"), 50);
  const grave = delta("mat_grave_iron");
  const black = delta("mat_black_iron");
  assert.ok([0, 1].includes(grave) && [0, 1].includes(black));
  await shot(`${key}-loot-and-credit`);
  return `${key} +50 Crowns, grave iron +${grave}, black iron +${black}`;
}

try {
  console.log(`${label}: entering solo`);
  await enter("Watch Witness");
  await page.evaluate(() => {
    window.__veyr.loadZone("waste").then((ok) => { window.__watchZoneLoaded = ok; });
  });
  await page.waitForFunction(() => window.__watchZoneLoaded === true);
  await V("setHour", 11);
  for (const [key, x] of [["wk1", -6], ["wk2", 6]]) {
    assert.deepEqual(await foe(key), { key, k: "undead_knight", x: OX.waste + x, z: 118, hp: 380, alive: true, st: "idle" });
  }
  await near("wk1");
  await V("camDistance", 8);
  assert.equal(await page.evaluate(() => window.__watchQuestFixture()), 1);
  await V("refresh");
  await objective("Relieve two undead knights", "0/2");
  await gateIsShut();
  console.log(`${label}: real sentries and 0/2 quest loaded`);

  await startTell("wk1");
  await step(30);
  assert.equal((await foe("wk1")).st, "tell", "opening cleave");
  await shot("opening-cleave");
  await V("god", true);
  await step(130);
  await near("wk1", 1.5);
  assert.ok((await V("hitMob", "undead_knight", 320)).dealt > 0);
  assert.ok((await foe("wk1")).hp > 0 && (await foe("wk1")).hp <= 190);
  assert.equal((await foe("wk2")).hp, 380);
  if (baseline) {
    await startTell("wk2");
    await step(30);
    await shot("full-health-partner-warning");
    await step(34);
    assert.notEqual((await foe("wk2")).st, "tell", "main still uses the short cleave");
  } else {
    await watchLine("wk2");
    assert.equal((await foe("wk2")).hp, 380, "wounding wk1 unlocks the long tell for full-health wk2");
    assert.ok((await foe("wk1")).alive, "both sentries are alive during the paired phase");
    await shot("paired-line");
  }
  await step(130);
  const first = await claim("wk1");
  await gateIsShut();
  if (!baseline) {
    await watchLine("wk2");
    await step(4);
    await V("god", false);
    await V("heal");
    const { x, z, hp } = await state();
    assert.equal((await foe("wk2")).st, "tell", "the surviving sentry stays on alert");
    await V("teleport", x + 2.3, z, "waste");
    await step(34);
    assert.equal((await state()).hp, hp, "step clear of the locked line");
    await V("god", true);
    await step(120);
    await watchLine("wk2");
    await V("god", false);
    const blockHp = (await state()).hp;
    await guard(35);
    const blocked = blockHp - (await state()).hp;
    assert.ok(blocked > 0 && blocked < 42, `block reduces 42 raw damage, got ${blocked}`);
    await V("god", true);
    await step(120);
    await watchLine("wk2");
    await step(13);
    await V("god", false);
    const parryHp = (await state()).hp;
    await guard(20);
    assert.equal((await foe("wk2")).st, "stagger");
    assert.equal((await state()).hp, parryHp);
    await shot("parry");
    await V("god", true);
    await step(120);
    await watchLine("wk2");
    await step(15);
    await V("god", false);
    const dodgeHp = (await state()).hp;
    if (touch) { await touchDown("Dodge"); await touchUp(); } else await page.keyboard.press("Space");
    await step(17);
    assert.equal((await state()).action, "dodge");
    assert.equal((await state()).hp, dodgeHp);
    await shot("dodge");
    console.log(`${label}: sidestep, parry and dodge took 0; block took ${blocked}`);
  }
  const second = await claim("wk2");
  assert.equal((await foe("wgc")).alive, true);
  await gateIsShut();
  assert.deepEqual(errors, []);
  console.log(`PASS ${label}: ${first}; ${second}; 0/2 → 1/2 → Citadel entry objective; Bone Gate still shut`);
} catch (error) {
  await shot("failure").catch(() => {});
  throw error;
} finally {
  await browser.close();
}
