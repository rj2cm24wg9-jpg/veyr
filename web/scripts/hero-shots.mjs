// The playable character from fixed viewpoints in the real game: third person, first person and as another player sees it.
//   node scripts/hero-shots.mjs --url http://127.0.0.1:4173/ --out /tmp/hero [--quality medium] [--only idle,run]
// Prints draw calls and triangles per view (counts, not frame rate). Used for before/after pictures of character work.
import { mkdirSync, writeFileSync } from "node:fs";
import { arg, open } from "./lib/harness.mjs";

const out = arg("out", "/tmp/hero"), quality = arg("quality", "medium"), only = arg("only", "")?.split(",").filter(Boolean);
const spot = arg("at", "6,14").split(",").map(Number), hour = Number(arg("hour", "16.5"));
mkdirSync(out, { recursive: true });
const h = await open({ url: arg("url", "http://127.0.0.1:4173/"), width: Number(arg("w", "720")), height: Number(arg("h", "720")), dpr: Number(arg("dpr", "1")), touch: arg("touch", "") === "1", quality, storage: { "veyrmarch.perfhud": "1" } });
const { page, V, settle } = h;
const IRON = ["head", "chest", "hands", "legs", "feet"].map((s) => `arm_iron_${s}`);
const LOOK = { skin: 1, hair: 0, hairColor: 1, coat: 0, body: 1, beard: 0 };
const counts = {}, t0 = Date.now();
const wants = (n) => !only.length || only.some((o) => n.startsWith(o));
const shot = async (name, frames = 6) => {
  await settle(frames);
  await page.screenshot({ path: `${out}/${name}.png` });
  counts[name] = await V("perfSample");
  console.log(((Date.now() - t0) / 1000).toFixed(0) + "s", name, JSON.stringify(counts[name]).slice(0, 260));
};
/** camera at `yaw`, the body turned `turn` from facing away */
const cam = async (turn, dist = 2.6, pitch = 0.12) => { await V("face", 0.6, pitch, 0.6 + turn); await V("camDistance", dist); };
const FRONT = Math.PI, QUARTER = Math.PI - 0.7, SIDE = Math.PI / 2, BACK = 0;
const key = (k, on) => page.keyboard[on ? "down" : "up"](k);
try {
  const fill = page.fill.bind(page); // a name box that closes as it is being filled must not hold the run for the harness's ten minutes
  page.fill = (at, text) => fill(at, text, { timeout: 5000 });
  await h.enter("Orin");
  console.log(((Date.now() - t0) / 1000).toFixed(0) + "s in the world");
  await page.addStyleTag({ content: ".vm-root > *:not(canvas){visibility:hidden!important}" });
  await V("god", true); await V("setWeather", "zone"); await V("setHour", hour);
  await V("teleport", spot[0], spot[1], "over"); await settle(20);
  const still = async (tag) => {
    for (const [n, a] of [["front", FRONT], ["quarter", QUARTER], ["side", SIDE], ["back", BACK]]) if (wants(`${tag}-${n}`)) { await cam(a); await shot(`${tag}-${n}`); }
  };
  const move = async (tag) => {
    if (wants(`${tag}-walk`)) { await cam(0, 3); await key("w", true); await shot(`${tag}-walk`, 14); await key("w", false); await settle(10); }
    if (wants(`${tag}-run`)) {
      await cam(0, 3); await key("Shift", true); await key("w", true);
      for (let i = 0; i < 3; i++) await shot(`${tag}-run${i}`, i ? 3 : 14);
      await key("w", false); await key("Shift", false); await V("teleport", spot[0], spot[1], "over"); await settle(10);
    }
  };
  const fight = async (tag) => {
    if (wants(`${tag}-attack`)) for (let i = 0; i < 3; i++) { await cam(QUARTER, 3); await V("swing", false); await shot(`${tag}-attack${i}`, 1 + i); await settle(14); }
    if (wants(`${tag}-block`)) { await cam(QUARTER); await key("f", true); await shot(`${tag}-block`, 8); await key("f", false); await settle(4); }
  };
  await still("bare");
  // another player, standing 2 m in front of us and facing back
  if (wants("remote")) {
    const acts = [["remote-bare", "-----", "wpn_iron_sword", "none"], ["remote-iron", "iiiii", "wpn_iron_sword", "none"], ["remote-attack", "iiiii", "wpn_iron_sword", "light1"], ["remote-bow", "lllll", "wpn_hunting_bow", "none"]];
    for (let i = 0; i < acts.length; i++) {
      const [n, ar, w, a] = acts[i];
      if (!wants(n)) continue;
      const x = spot[0] - 5 * i, z = spot[1] - 1.5 * i; // apart, so one ghost never stands in another's picture
      await V("teleport", x, z, "over"); await V("face", 0.6, 0.12, 0.6);
      await V("ghost", LOOK, ar, w, a); await settle(20);
      await V("camDistance", 1.2); await V("face", 0.6 + 0.9, 0.1, 0.6);
      await page.keyboard.press("v"); await V("face", 0.6, 0.12, 0.6); await shot(n, 16); await page.keyboard.press("v"); await settle(6);
    }
  }
  await V("wield", "wpn_iron_sword"); await V("wield", "arm_oak_shield"); await settle(10);
  await still("armed"); await move("armed"); await fight("armed");
  if (wants("first")) {
    await V("face", 0.6, 0.05); await V("camDistance", null);
    await page.keyboard.press("v"); await shot("first-sword", 14); await page.keyboard.press("v"); await settle(10);
  }
  for (const id of IRON) await V("wield", id);
  await settle(14);
  await still("iron"); await move("iron"); await fight("iron");
  if (wants("first")) { await page.keyboard.press("v"); await shot("first-iron", 14); await page.keyboard.press("v"); await settle(10); }
  if (wants("bow")) { await V("wield", "wpn_hunting_bow"); await settle(12); await cam(QUARTER); await shot("bow-quarter"); await cam(BACK); await shot("bow-back"); }
  console.log("errors", h.errors.length, h.errors.slice(0, 4).join(" | "));
} finally { writeFileSync(`${out}/counts.json`, JSON.stringify(counts, null, 1)); await h.browser.close(); }
