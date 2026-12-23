// Bram's bell slam in his own glade on Low: the ring follows, then lies still; stand in it and it strikes, walk out past the gap from its
// middle at the second stroke and it does not. Shoots each part, with the draws as it does.
// --counts: only the draws, from set places all round the glade.
//   npx vite preview --host 127.0.0.1 --port 5191 --strictPort &   node scripts/bram-toll.mjs --url http://127.0.0.1:5191/ --out <dir> [--profile mobile]
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { arg, open } from "./lib/harness.mjs";

const out = arg("out", "/tmp/bram-toll"), mobile = arg("profile", "desktop") === "mobile", name = mobile ? "mobile" : "desktop";
mkdirSync(out, { recursive: true });
const h = await open({
  url: arg("url", "http://127.0.0.1:5191/"), width: mobile ? 390 : 1280, height: mobile ? 844 : 720, dpr: mobile ? 2 : 1, touch: mobile, serviceWorkers: "block",
  query: `?bench=1&tier=${arg("tier", "low")}&seed=11&fixed=1&hold=1&batchSteps=1`,
});
const { page, V } = h, boss = () => V("bossState", "bram"), me = () => V("state");
await page.addInitScript(() => { const t = setInterval(() => { if (window.__veyr) { window.__veyr.renderMin(1e6); clearInterval(t); } }, 30); });
const shot = async (s) => {
  await V("renderMin", 1); await V("step", 1); await V("renderMin", 1e6);
  await page.screenshot({ path: join(out, `${name}-${s}.png`), timeout: 120000 });
  const i = await V("perf");
  console.log(name, s, JSON.stringify({ calls: i.calls, tris: i.tris }));
};
const look = async (away, pitch = 0.42) => { const b = await boss(), p = await me(); await V("face", Math.atan2(b.x - p.x, b.z - p.z) + (away ? Math.PI : 0), pitch); };
/** plays on until he winds up for the slam, kept at the range he leaps from */
const slam = async () => {
  for (let i = 0; i < 400; i++) {
    const b = await boss();
    if (b.st === "leaptell") return;
    if (b.st === "stalk") { const s = b.x > 40 ? -1 : 1; await V("teleport", b.x + s * 6, 117, "over"); await look(); }
    await V("step", 3);
  }
  throw new Error("he never leapt: " + JSON.stringify([await boss(), (await me()).hp]));
};
const until = async (st, max = 120) => { for (let i = 0; i < max; i++) { if ((await boss()).st === st) return; await V("step", 1); } throw new Error(`no ${st}`); };

try {
  await h.enter("Bell Check");
  await V("setHour", 13); await V("setWeather", "clear");
  await V("teleport", 40, 111, "over"); await V("step", 10);
  assert.ok(await V("rematch", "bram"));
  await V("step", 240); // his body and his bell load as he wakes
  await page.waitForTimeout(1500);
  await V("god", true);
  const b = await boss();
  await V("strike", "bram", Math.ceil(b.hp * 0.51));
  if (process.argv.includes("--counts")) {
    // the same places and headings each time, across the glade from its rim and its middle: the heaviest first, and what is in it
    const seen = [];
    for (const [x, z] of [[46, 117], [34, 117], [40, 107], [40, 121]]) for (let k = 0; k < 8; k++) {
      const yaw = (k * Math.PI) / 4;
      await V("teleport", x, z, "over"); await V("face", yaw, 0.42); await V("step", 4);
      await V("teleport", x, z, "over"); await V("face", yaw, 0.42); await V("renderMin", 1); await V("step", 1); await V("renderMin", 1e6);
      seen.push({ x, z, k, ...(await V("attribution", 45)) });
    }
    seen.sort((a, b) => b.tris - a.tris);
    for (const s of seen.slice(0, 10)) console.log(name, s.x, s.z, s.k, `${s.calls}/${s.tris}`);
    writeFileSync(join(out, `${name}-counts.json`), JSON.stringify(seen));
    process.exit(0);
  }
  await slam();
  await look(); await V("step", 20); await shot("1-following");
  await V("step", 26); await look(); await shot("2-fixed");
  await until("leap"); await V("step", 10); await shot("3-in-the-air");
  await until("slam"); await shot("4-lands");
  if (process.argv.includes("--look")) process.exit(0);
  for (const go of [false, true]) {
    await V("god", true); await slam(); await V("heal"); await V("god", false);
    await V("step", 38); // a breath after the second stroke
    const p0 = await me(), way = []; let hp = p0.hp, took = 0;
    // out toward the open glade, on the real key, from the very middle; what the goblin or the roots do is not the slam's
    if (go) { await V("face", Math.atan2(40 - p0.x, 108 - p0.z), 0.42); await page.keyboard.down("KeyW"); }
    for (let i = 0; i < 90 && (await boss()).st !== "slam"; i++) {
      hp = (await me()).hp; await V("step", 1);
      const p = await me(); if (i % 10 === 0) way.push(+Math.hypot(p.x - p0.x, p.z - p0.z).toFixed(2));
    }
    if (go) await page.keyboard.up("KeyW");
    const p1 = await me(); await V("god", true); took = Math.round(hp - p1.hp);
    console.log(name, go ? "walks out" : "stays", JSON.stringify({ took, moved: +Math.hypot(p1.x - p0.x, p1.z - p0.z).toFixed(2), way }));
    if (go) assert.equal(took, 0, "past the gap: unhurt"); else assert.ok(took > 20, "in the ring: struck");
    if (go) await shot("5-walked-out");
    await V("step", 60);
  }
  assert.deepEqual(h.errors, []);
} finally {
  await h.browser.close();
}
