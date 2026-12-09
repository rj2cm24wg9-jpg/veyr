// BENCH-01 method validation (Docs/perf/README.md §3): a static scene of ten shadow-casting boxes and one
// shadow-casting light, drawn through the game's own frame path, must report exactly the counts below by pass.
//   node scripts/bench/validate.mjs [--url http://127.0.0.1:4173/] [--tiers low,medium,high] [--learn]
// Counts are HEADLESS evidence; they do not depend on the GPU.
import { arg, open } from "../lib/harness.mjs";

const BOX = 12; // triangles in a box
// a full-screen pass is one call of one triangle; bloom is its 13 full-screen steps (threshold, 5 x 2 blurs, composite, blend)
export const EXPECTED = {
  low: { main: [10, 10 * BOX], shadow: [0, 0], ui: [0, 0] },
  medium: { main: [10, 10 * BOX], shadow: [10, 10 * BOX], ui: [0, 0], "post:0:input": [1, 1], "post:2:bloom": [13, 13], "post:3:output": [1, 1], "post:4:grade": [1, 1],
    // Fire overlay (Asset Upgrade 2): its internal renders — composite fullscreen triangle, visible flame proxies, ember point clouds — run outside the composer passes, so the counter files them under "other". Low has no composer, so no overlay and no bucket.
    other: [8, 385] },
  // High adds ambient occlusion: 4 full-screen steps (occlusion, denoise, depth copy, blend); its scene normals come from the main pass
  high: { main: [10, 10 * BOX], shadow: [10, 10 * BOX], ui: [0, 0], "post:0:input": [1, 1], "post:1:gtao": [4, 4], "post:2:bloom": [13, 13], "post:3:output": [1, 1], "post:4:grade": [1, 1], other: [8, 385] },
};

// the tiers run side by side: software rendering takes minutes to load each one
const one = async (tier) => {
  const h = await open({ url: arg("url", "http://127.0.0.1:4173/"), quality: tier, seed: 1, query: `?bench=1&freeze=1&seed=1&tier=${tier}` });
  let ok = false;
  try {
    await h.enter("Validate");
    await h.V("arrive");
    await h.settle(30);
    const r = await h.V("validation");
    const got = Object.fromEntries(Object.entries(r.passes).map(([k, p]) => [k, [p.calls, p.tris]]));
    const want = EXPECTED[tier];
    ok = !!want && r.tier === tier && JSON.stringify(Object.entries(got).sort()) === JSON.stringify(Object.entries(want).sort());
    console.log(`${ok ? "ok  " : "FAIL"} ${tier}: ${JSON.stringify(got)}${ok ? "" : ` expected ${JSON.stringify(want)} (drawn at ${r.tier})`}`);
  } catch (e) { console.log(`FAIL ${tier}: ${e.message}`); }
  await h.browser.close();
  return ok || process.argv.includes("--learn");
};
const all = await Promise.all(arg("tiers", "low,medium,high").split(",").map(one));
process.exit(all.every(Boolean) ? 0 : 1);
