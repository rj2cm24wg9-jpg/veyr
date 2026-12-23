// A homestead built right across the root door, and one across the Warband's gate: a wall from side to side whose only doorway
// stands where a foot of the arch did. You can always walk through your own doorway; the arch comes back when it is salvaged.
// Needs the dev server (it seeds a saved homestead).
//   npx vite --host 127.0.0.1 --port 5191 --strictPort &   node scripts/w10/arch-home.mjs --url http://127.0.0.1:5191/ --out <dir> [--profile mobile] [--tier high] [--only door|gate]
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { arg, open } from "../lib/harness.mjs";
import { GATE, GATE_S, POST, along } from "../../src/game/world/warband-line.ts";
import { DOOR, FOOT, WAKE_S, toShrine } from "../../src/game/world/warden-line.ts";

const out = arg("out", "/tmp/w10"), tier = arg("tier", "low"), mobile = arg("profile", "desktop") === "mobile";
mkdirSync(out, { recursive: true });
const h = await open({
  url: arg("url", "http://127.0.0.1:5191/"), width: mobile ? 390 : 1280, height: mobile ? 844 : 720, dpr: mobile ? 2 : 1, touch: mobile, quality: tier, serviceWorkers: "block",
  query: `?bench=1&tier=${tier}&seed=11&fixed=1&hold=1&batchSteps=1`,
});
const { page, V } = h, name = `arch-${mobile ? "mobile" : "desktop"}-${tier}`, only = arg("only", "");
const face = (a, b, pitch) => V("face", Math.atan2(b.x - a.x, b.z - a.z), pitch);

const GRID_Z = -1; // homestead.ts
const sites = {
  door: { at: DOOR, u: FOOT + 0.15, r: 0.75, from: toShrine(WAKE_S - 12) },
  gate: { at: GATE, u: POST, r: 0.32, from: along(GATE_S - 9) },
};
for (const s of Object.values(sites)) {
  s.foot = { x: s.at.x + Math.cos(s.at.yaw) * s.u, z: s.at.z - Math.sin(s.at.yaw) * s.u };
  // both paths run nearly east and west here, so the wall runs north and south, across them
  const i = Math.round(s.foot.x / 2), j = Math.floor((s.foot.z - GRID_Z) / 2), over = Math.sign(s.at.z - s.foot.z);
  const cell = (kind, n) => ({ kind, turn: 1, i, j: j + n, x: i * 2, z: GRID_Z + (j + n + 0.5) * 2 });
  s.doorway = cell("doorway", 0);
  s.pieces = [s.doorway, cell("wall", -over), ...[1, 2, 3, 4].map((n) => cell("wall", n * over))];
  s.inward = Math.sign(s.at.x - s.from.x);
}

const begin = async (first) => {
  if (first) await page.addInitScript(() => {
    document.addEventListener("DOMContentLoaded", () => { const s = document.createElement("style"); s.id = "lb"; s.textContent = "canvas.vm-canvas{width:12.5%!important;height:12.5%!important}"; document.head.append(s); });
    const t = setInterval(() => { if (window.__veyr) { window.__veyr.renderMin(1e6); clearInterval(t); } }, 30);
  });
  await h.enter("Homely");
  await page.evaluate(() => { document.getElementById("lb").remove(); window.dispatchEvent(new Event("resize")); });
  await V("god", true);
  await page.waitForTimeout(1500);
};
const look = async (site, shot) => {
  const p = site.from;
  for (let n = 0; n < 2; n++) { await V("setHour", 16.5); await V("teleport", p.x, p.z, "over"); await face(p, site.at, 0.1); if (!n) await V("step", 24); }
  await V("renderMin", 1); await V("step", 2); await V("teleport", p.x, p.z, "over"); await face(p, site.at, 0.1); await V("step", 1);
  await page.screenshot({ path: join(out, `${name}-${shot}.png`), timeout: 120000 });
  await V("renderMin", 1e6);
};
/** How far past the doorway's own line you get, walking straight at it. */
const through = async ({ doorway: d, inward }) => {
  await V("teleport", d.x - inward * 2.4, d.z, "over"); await V("step", 6);
  await page.keyboard.down("KeyW");
  let far = -9;
  for (let n = 0; n < 16 && far < 1.4; n++) { const s = await V("state"); if (Math.abs(s.z - d.z) < 0.6) far = Math.max(far, (s.x - d.x) * inward); await face(s, { x: d.x + inward * 4, z: d.z }, 0.1); await V("step", 4); }
  await page.keyboard.up("KeyW");
  return far;
};
/** How near to the middle of the arch's foot you can stand, walking straight at it. */
const solid = async ({ foot: f, inward, r }) => {
  await V("teleport", f.x - inward * 2, f.z, "over"); await V("step", 6);
  await page.keyboard.down("KeyW");
  let near = 9;
  for (let n = 0; n < 10; n++) { const s = await V("state"); near = Math.min(near, Math.hypot(s.x - f.x, s.z - f.z)); await face(s, f, 0.1); await V("step", 4); }
  await page.keyboard.up("KeyW");
  return near > r + 0.3;
};

try {
  const todo = Object.entries(sites).filter(([k]) => !only || k === only), all = todo.flatMap(([, s]) => s.pieces);
  await begin(true);
  for (const [k, s] of todo) { await look(s, k + "-1-before"); assert.ok(await solid(s), `the ${k}'s foot is solid where the doorway is to be`); }
  await V("homesteadReload", all);
  for (const [k, s] of todo) { await look(s, k + "-2-built"); const far = await through(s); assert.ok(far >= 1.4, `through the doorway at the ${k}: ${far}`); }
  await page.waitForTimeout(20000); // the solo save is written a little after the last change (smoke.mjs)
  await page.reload();
  await begin(false);
  for (const [k, s] of todo) { const far = await through(s); assert.ok(far >= 1.4, `and after a reload, at the ${k}: ${far}`); }
  await V("homesteadReload", []);
  for (const [k, s] of todo) { await look(s, k + "-3-salvaged"); assert.ok(await solid(s), `the ${k} stands again`); }
  assert.deepEqual(h.errors, []);
  console.log(name, "ok: through the doorway at", todo.map(([k]) => k).join(" and "), "before and after a reload, and the arch is back when it goes");
} finally {
  await h.browser.close();
}
