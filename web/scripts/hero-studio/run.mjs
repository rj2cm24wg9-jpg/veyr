// Contact sheets of the playable character from the hero studio page (dev only).
//   node scripts/hero-studio/run.mjs --out /tmp/studio [--sheet stand,move,...]   starts its own Vite dev server on --port (4175)
import { mkdirSync } from "node:fs";
import { createServer } from "vite";
import { arg } from "../lib/harness.mjs";

const Q = 0.6, SW = "wpn_iron_sword", OAK = "arm_oak_shield";
export const SHEETS = {
  stand: [{ yaw: 0 }, { yaw: Q }, { yaw: Math.PI / 2 }, { yaw: Math.PI }, { yaw: Math.PI + Q }, { yaw: 0.35, dist: 1.5, aim: 1.52 }],
  armed: [{ w: SW, yaw: Q }, { w: SW, sh: OAK, yaw: Q }, { w: SW, sh: OAK, yaw: -Q }, { w: SW, sh: OAK, yaw: Math.PI }, { w: SW, yaw: -1.1, dist: 1.4, aim: 0.95 }, { w: "wpn_hunting_bow", yaw: Q }],
  move: [{ move: 1, phase: 0, yaw: 1.2 }, { move: 1, phase: 1.6, yaw: 1.2 }, { move: 1.45, phase: 0, yaw: 1.2, w: SW }, { move: 1.45, phase: 1.6, yaw: 1.2, w: SW }, { move: 1.45, phase: 3.1, yaw: 2.6, w: SW }, { move: 1.45, phase: 4.7, yaw: 0.3, w: SW }],
  fight: [{ w: SW, action: "light1", at: 0.25 }, { w: SW, action: "light1", at: 0.5 }, { w: SW, action: "heavy", at: 0.5 }, { w: SW, sh: OAK, block: true }, { w: "wpn_hunting_bow", action: "light1", at: 0.3 }, { action: "dead", at: 2 }],
  armour: [{ ar: "lllll", w: SW }, { ar: "iiiii", w: SW }, { ar: "sssss", w: SW }, { ar: "hhhhh", w: SW }, { ar: "bbbbb", w: SW }, { ar: "iiiii", w: SW, yaw: Math.PI + Q }],
  part: [{ ar: "-i---", w: SW }, { ar: "i----", yaw: 0.35, dist: 1.5, aim: 1.52 }, { ar: "s----", yaw: 0.35, dist: 1.5, aim: 1.52 }, { ar: "---ii" }, { ar: "iiiii", move: 1.45, phase: 1.6, yaw: 1.2, w: SW }, { ar: "sssss", w: SW, action: "light1", at: 0.5 }],
  remote: [{ who: "remote", w: SW }, { who: "remote", ar: "iiiii", w: SW, sh: OAK }, { who: "remote", ar: "sssss", w: SW, move: 1.45, yaw: 1.2 }, { who: "remote", w: SW, action: "light1", at: 0.5 }, { who: "remote", ar: "lllll", w: SW, sh: OAK, block: true }, { who: "remote", w: "wpn_hunting_bow" }],
  eye: [{ who: "eye", w: SW }, { who: "eye", w: SW, sh: OAK }, { who: "eye", ar: "iiiii", w: SW, sh: OAK, block: true }, { who: "eye", ar: "sssss", w: SW, action: "light1", at: 0.45 }, { who: "eye", w: "wpn_hunting_bow" }, { who: "eye" }],
  low: [{ ar: "hhhhh", yaw: 0.35, dist: 1.5, aim: 1.52 }, { ar: "bbbbb", yaw: 0.35, dist: 1.5, aim: 1.52 }, { low: true, ar: "iiiii", w: SW, yaw: Q }, { low: true, ar: "bbbbb", w: SW, yaw: Q }, { seat: 0.2, yaw: Q }, { seat: 0.2, yaw: 1.4, ar: "iiiii", w: SW }],
  walk: [0, 1, 2, 3, 4, 5].map((k) => ({ move: 0.35, phase: k * 1.047, yaw: 1.4 })),
  run: [0, 1, 2, 3, 4, 5].map((k) => ({ move: 1, phase: k * 1.047, yaw: 1.4 })),
  sprint: [0, 1, 2, 3, 4, 5].map((k) => ({ move: 2.2, phase: k * 1.047, yaw: 1.4 })),
  close: [{ w: SW, yaw: -1.1, dist: 1.1, aim: 0.9, side: -0.3 }, { w: SW, yaw: 0.3, dist: 1.1, aim: 0.9, side: -0.3 }, { w: "wpn_hunting_bow", yaw: 1.2, dist: 1.3, aim: 0.9, side: 0.3 }, { yaw: Math.PI - 0.3, dist: 1.8, aim: 1.4 }, { yaw: Math.PI / 2, dist: 1.8, aim: 1.4 }, { w: SW, sh: OAK, yaw: 1.2 }],
  looks: [0, 1, 2, 3, 4, 5].map((c) => ({ look: { coat: c, skin: c % 5, body: c % 3 }, yaw: 0.4 })),
};
const out = arg("out", "/tmp/studio"), only = arg("sheet", Object.keys(SHEETS).join(",")).split(",");
mkdirSync(out, { recursive: true });
const server = await createServer({ server: { host: "127.0.0.1", port: Number(arg("port", "4175")), strictPort: true, hmr: false }, logLevel: "error" });
await server.listen();
const { chromium } = await import(process.env.PLAYWRIGHT || "playwright");
const browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
try {
  await Promise.all(only.map(async (name) => {
    const p = await browser.newPage({ viewport: { width: 420, height: 600 } });
    p.on("pageerror", (e) => console.log(name, "page error", e.message));
    p.on("console", (m) => m.type() === "error" && console.log(name, m.text().slice(0, 200)));
    await p.goto(`http://127.0.0.1:${arg("port", "4175")}/scripts/hero-studio/index.html`);
    await p.waitForFunction(() => window.ready, null, { timeout: 90000 });
    const imgs = [], notes = [];
    for (const s of SHEETS[name]) {
      const [n, url] = await p.evaluate(async (c) => [await window.shoot(c), document.getElementById("c").toDataURL("image/png")], s);
      imgs.push(url); notes.push(n ? `${n.calls}/${n.tris}@${(n.sole * 100).toFixed(1)}cm` : "-");
    }
    await p.setViewportSize({ width: 1260, height: 1200 });
    await p.setContent(`<body style="margin:0;font-size:0;width:1260px">${imgs.map((u) => `<img src="${u}" width=420 height=600>`).join("")}`);
    await p.waitForFunction(() => [...document.images].every((i) => i.complete));
    await p.screenshot({ path: `${out}/${name}.png` });
    console.log(name, "calls/tris", notes.join("  "));
    await p.close();
  }));
} finally { await browser.close(); await server.close(); }
