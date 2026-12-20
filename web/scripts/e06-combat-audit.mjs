import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { arg, open, OX } from "./lib/harness.mjs";

const touch = process.argv.includes("--mobile");
const platform = touch ? "mobile" : "desktop";
const out = arg("out", "");
if (out) mkdirSync(out, { recursive: true });
const h = await open({
  url: arg("url", "http://127.0.0.1:4173/"),
  width: touch ? 844 : 1280, height: touch ? 390 : 720, touch, seed: 39,
  query: "?bench=1&tier=low&fixed=1&hold=1&batchSteps=1&weather=zone",
});
const { page, V } = h;
const sword = "wpn_copper_sword";
const spear = "wpn_iron_spear";
const stamina = async () => Number(await page.getByRole("meter", { name: "ST", exact: true }).getAttribute("aria-valuenow"));
let mobKey;
const mob = async () => (await V("zoneMobs", "mine")).find((m) => m.key === mobKey);
const parries = async () => (await V("progress")).marks.find((m) => m.id === "hand").have;

async function position(distance) {
  const target = await mob();
  await V("teleport", target.x, target.z - distance, "mine");
  await V("face", 0, 0.08);
}

async function opponent() {
  if (mobKey) {
    await V("hitMob", "goblin", 1000);
    assert.equal((await mob()).alive, false);
  }
  await V("teleport", OX.mine, 5, "mine");
  mobKey = `bench-${await V("spawnTest", "goblin", 1) - 1}`;
}

async function tap(target) {
  const { x, y, width, height } = await target.boundingBox({ timeout: 15000 });
  if (touch) await page.touchscreen.tap(x + width / 2, y + height / 2);
  else await page.mouse.click(x + width / 2, y + height / 2);
}

async function guard(late) {
  await opponent();
  // Start outside attack range so the goblin turns toward us during its approach.
  await position(4);
  await V("heal");
  const initial = await parries();
  const hp = (await V("state")).hp;
  let tell;
  for (let i = 0; i < 120; i++) {
    const enemy = await mob();
    if (enemy.st === "tell") {
      tell = (await V("state")).time;
      break;
    }
    await V("step", 1);
  }
  assert.notEqual(tell, undefined, "goblin entered a real attack windup");
  // Raise guard before the active state: a held frame can already resolve contact once active.
  if (late) await V("step", 21);
  const enemy = await mob();
  assert.equal(enemy.st, "tell");
  await V("aim", enemy.x, enemy.z);
  const blockAt = (await V("state")).time;
  await V("press", "blockDown");
  try {
    for (let i = 0; i < 60; i++) {
      await V("step", 1);
      const after = await V("state");
      const parried = await parries() > initial;
      if (parried || after.hp < hp) {
        const result = { delay: Number((after.time - blockAt).toFixed(3)), parried, hpLost: hp - after.hp };
        assert.equal(parried, late, JSON.stringify(result));
        if (late) assert.equal(result.hpLost, 0);
        else assert.ok(result.hpLost > 0 && result.hpLost < 7, "early guard mitigated the goblin's hit");
        return result;
      }
    }
    assert.fail(`no goblin impact in the ${late ? "late" : "early"} guard trial: ${JSON.stringify(await mob())}`);
  } finally {
    await V("press", "blockUp");
  }
}

async function light() {
  await V("heal");
  await V("step", 8);
  const before = await stamina();
  if (touch) await tap(page.getByRole("button", { name: "Attack", exact: true }));
  else {
    await V("press", "attackDown");
    await V("press", "attackUp");
  }
  assert.equal((await V("state")).action, "light1");
  await V("step", 8);
  const cost = before - await stamina();
  return cost;
}

try {
  await page.addInitScript(() => {
    const timer = setInterval(() => {
      if (!window.__veyr) return;
      window.__veyr.renderMin(1000000);
      if (window.__veyr.state().mode === "play") {
        void window.__veyr.step(30);
        clearInterval(timer);
      }
    }, 50);
  });
  await h.enter("E06 Auditor");
  await V("give", sword, 1);
  await V("loadZone", "mine");
  await V("teleport", OX.mine, 5, "mine");
  for (const foe of (await V("zoneMobs", "mine")).filter((m) => m.alive)) {
    await V("hitMob", foe.k, 1000);
  }
  assert.deepEqual((await V("zoneMobs", "mine")).filter((m) => m.alive), [], "isolated arena before adding the audit opponent");
  await V("setHour", 13);
  for (const [two, first] of [[false, false], [false, true], [true, false], [true, true]]) {
    const view = first ? "first-person" : "third-person";
    if ((await V("perspective")).first !== first) await tap(page.getByRole("button", { name: "First-person view" }));
    const weapon = two ? spear : sword;
    if (two && !first) await V("give", spear, 1);
    await tap(page.getByRole("button", { name: two ? /^Iron Spear \(slot/ : /^Copper Sword \(slot/ }));
    await V("step", 8);
    const camera = await V("perspective");
    assert.equal(camera.atEye, first);
    assert.equal(camera.weapon, weapon);
    assert.equal((await V("state")).items.some((i) => i.startsWith(sword + ":")), true);
    assert.equal((await V("state")).items.some((i) => i.startsWith(spear + ":")), two);

    await opponent();
    await position(6);
    const hp = (await mob()).hp;
    assert.equal(await light(), 15);
    assert.equal((await V("perspective")).weapon, weapon, "weapon persisted through the swing");
    await V("step", 68);
    assert.equal((await mob()).hp, hp, "out-of-reach swing");

    const heldBlock = await guard(false);
    const timedParry = await guard(true);

    await opponent();
    await position(two ? 3.1 : 2.3);
    const hits = (await V("combatLog")).length;
    assert.equal(await light(), 15);
    await V("step", 18);
    assert.ok((await V("combatLog")).slice(hits).some((hit) => hit.dealt > 0), "in-reach swing");
    if (out) {
      await V("renderMin", 1);
      await V("step", 1);
      await page.screenshot({ path: `${out}/${platform}-${two ? "two" : "one"}-${view}.png`, timeout: 30000 });
      await V("renderMin", 1000000);
    }
    console.log(JSON.stringify({ platform, view, weapon, carriedWeapons: two ? 2 : 1, stamina: 15, missStart: 6, hitStart: two ? 3.1 : 2.3, heldBlock, timedParry }));
    await position(6);
    await V("step", 68);
  }
  assert.deepEqual(h.errors, []);
  console.log(`ok ${platform}: both views, reach, stamina and parry; browser errors: []`);
} finally {
  await h.browser.close();
}
