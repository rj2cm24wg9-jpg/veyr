// Renderer counts at the Hearthfen square, for the NPC artwork record (Docs/perf/npc-artwork-01.md).
//   node scripts/npc-counts.mjs --url http://127.0.0.1:4173/ --quality low
// Software WebGL: draw calls and triangles are valid, frame time is not (Docs/perf/README.md §1). Counts only.
import { arg, open } from "./lib/harness.mjs";

const url = arg("url", "http://127.0.0.1:4173/");
const quality = arg("quality", "low");
const h = await open({ url, width: 1280, height: 720, quality, seed: 7, query: "?bench=1&tier=" + quality });
try {
  await h.enter("Counts");
  await h.view("over", 1.5, -16, 3.3, 10);
  await h.page.waitForFunction(() => window.__veyr.bench?.().loading <= 0, null, { polling: 250 }).catch(() => {});
  await h.settle(30);
  const reads = [];
  for (let i = 0; i < 5; i++) { await h.settle(1); reads.push(await h.V("perf")); }
  const med = (k) => { const v = reads.map((r) => r[k]).sort((a, b) => a - b); return v[2]; };
  console.log(JSON.stringify({ quality, calls: med("calls"), tris: med("tris"), geos: med("geos"), tex: med("tex"), progs: med("progs"), errors: h.errors.length }));
} finally {
  await h.browser.close();
}
