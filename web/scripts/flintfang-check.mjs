import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { arg, open, OX, tap } from "./lib/harness.mjs";

const out = arg("out", "flintfang-evidence");
const variant = arg("variant", "elite");
assert.ok(["main", "off", "elite"].includes(variant));
const mobile = process.argv.includes("--mobile");
const screenshots = process.argv.includes("--screenshots");
const name = `${variant}-${mobile ? "mobile" : "desktop"}`;
const url = arg("url", "http://127.0.0.1:4173/");
mkdirSync(out, { recursive: true });

const h = await open({
  url, width: mobile ? 390 : 1280, height: mobile ? 844 : 720, touch: mobile, seed: 41,
  query: "?bench=1&fixed=1&hold=1&batchSteps=1&weather=clear&tier=low" + (variant === "elite" ? "&flintfang=1" : ""),
  storage: { "veyrmarch.view": '{"first":true,"bob":0}' }, serviceWorkers: "block",
});
const { page, V } = h;
const cdp = await h.ctx.newCDPSession(page);
const wolf = async () => (await V("zoneMobs", "hunt")).find((m) => m.key === "hw1");
const step = (n, draw = false) => page.evaluate(async ([frames, draw]) => {
  const v = window.__veyr;
  v.renderMin(draw ? 1 : 1000000);
  v.setHour(10);
  await v.step(frames);
}, [n, draw]);
const shot = async (id) => {
  if (!screenshots) return;
  const { data } = await cdp.send("Page.captureScreenshot", { format: "png", fromSurface: false });
  writeFileSync(`${out}/${name}-${id}.png`, Buffer.from(data, "base64"));
};
const until = async (predicate, label, limit = 80) => {
  for (let i = 0; i < limit; i++) {
    if (await predicate()) return;
    await step(3);
  }
  assert.fail(label + ": " + JSON.stringify({ wolf: await wolf(), player: await V("state") }));
};
const place = (x, z) => V("teleport", x, z, "hunt");
const input = (label, down, up) => mobile
  ? page.getByRole("button", { name: label, exact: true }).dispatchEvent(up ? "pointerup" : "pointerdown", { pointerType: "touch" })
  : V("press", down);

try {
  await page.addInitScript(() => {
    const timer = setInterval(() => {
      if (!window.__veyr) return;
      window.__veyr.renderMin(1000000);
      if (window.__veyr.state().mode === "play") {
        void window.__veyr.step(15);
        clearInterval(timer);
      }
    }, 50);
  });
  await page.goto(url);
  await tap(page, /^Single Player/);
  await tap(page, "Load from file");
  await page.locator('input[accept=".veyrsave"]').setInputFiles(fileURLToPath(
    new URL("../server/fixtures/e2e/solo/04-after-q_gate.veyrsave", import.meta.url),
  ));
  await Promise.all([
    page.waitForEvent("framenavigated", { predicate: (f) => f === page.mainFrame(), timeout: 120000 }),
    tap(page, "Replace my save"),
  ]);
  await h.enter("Flintfang Survey");
  assert.ok(await V("loadZone", "hunt"));
  const m = await wolf();
  assert.equal(m.hp, variant === "elite" ? 140 : 80);
  assert.equal((await V("zoneMobs", "hunt")).find((foe) => foe.key === "hw2").hp, 80);
  console.log(`${name}: ${m.hp} HP at ${m.x}, ${m.z}; next Blackwolf stays at 80 HP`);

  await place(OX.hunt - 40, -28);
  await V("face", 0, 0.06);
  assert.equal(await V("soloPlace"), true);
  await page.waitForFunction(() => window.__veyr.bench().loading <= 0, null, { timeout: 120000 });
  await step(18);
  const counts = [];
  for (let n = 0; n < 5; n++) {
    await step(1, true);
    const frame = await V("benchFrame");
    assert.equal(frame.tier, "low");
    counts.push(Object.values(frame.passes).reduce(([c, t], pass) => [c + pass.calls, t + pass.tris], [0, 0]));
  }
  const median = (k) => counts.map((c) => c[k]).sort((a, b) => a - b)[2];
  assert.ok(median(0) > 0 && median(1) > 0);
  console.log(`HEADLESS Low ${name}: ${median(0)} draws / ${median(1)} tris`);
  if (variant === "elite") await shot("approach");

  if (variant === "elite") {
    await V("wield", "wpn_iron_sword");
    await V("heal");
    const hp = (await V("state")).hp;
    await place(m.x, m.z - 4);
    assert.equal(await V("soloPlace"), true);
    await V("aim", m.x, m.z);
    await until(async () => (await wolf()).st === "tell", "elite windup");
    await step(49);
    assert.equal((await wolf()).st, "tell", "long pounce windup");
    await step(1, true);
    await shot("tell");
    await input("Dodge", "dodge");
    assert.equal((await V("state")).action, "dodge");
    await until(async () => (await wolf()).st === "recover", "pounce recovery", 22);
    assert.equal((await V("state")).hp, hp, "dodge preserves HP");
    const before = (await V("progress")).xp;
    for (let n = 0; n < 14 && (await wolf()).alive; n++) {
      const t = await wolf();
      await place(t.x, t.z - 1.55);
      await V("aim", t.x, t.z);
      await input("Attack", "attackDown");
      await input("Attack", "attackUp", true);
      await step(42);
      if (n === 0) assert.ok((await wolf()).hp < t.hp, "the recovery strike connects");
    }
    assert.equal((await wolf()).alive, false, "normal attacks defeat Flintfang");
    await page.waitForFunction((xp) => window.__veyr.progress().xp > xp, before);
    await step(1, true);
    console.log(`${name}: pounce tell, dodge, recovery punish, defeat; existing kill reward paid XP`);
    await shot("victory");
  }
  console.log("browser errors:", JSON.stringify(h.errors));
  assert.deepEqual(h.errors, []);
} finally {
  await h.browser.close();
}
