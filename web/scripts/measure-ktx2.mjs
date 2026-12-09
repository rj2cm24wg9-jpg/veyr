// GX-B02: model texture memory and load time with veyrmarch.ff.ktx2 off and on, at one quality tier, plus the fallback
// when the transcoder cannot be fetched. Everything this prints is HEADLESS (software-rendered Chromium): the compressed
// format is whatever SwiftShader offers and the times are not device times.
//   npm run build && npm run preview &   then   node scripts/measure-ktx2.mjs [--url http://127.0.0.1:4173/] [--quality low] [--runs 3] [--out file.json]
import { writeFileSync } from "node:fs";
import { arg, open } from "./lib/harness.mjs";

const url = arg("url", "http://127.0.0.1:4173/"), quality = arg("quality", "low"), runs = +arg("runs", 3);

async function run(flag, { blockTranscoder = false } = {}) {
  const h = await open({ url, width: 960, height: 540, quality, storage: flag ? { "veyrmarch.ff.ktx2": "1" } : {}, seed: 7 });
  try {
    if (blockTranscoder) await h.ctx.route(/\/basis\//, (r) => r.abort());
    const t0 = Date.now();
    await h.enter("Ktx");
    const toPlay = Date.now() - t0;
    // the castle: skeletons, which draw with their atlas as loaded; the player's own atlas is repainted on a canvas in both modes
    await h.V("loadZone", "castle");
    await h.V("teleport", 1200, 0, "castle");
    await h.page.waitForTimeout(8000);
    await h.settle(6);
    const s = await h.V("sceneTextures");
    const fetched = await h.page.evaluate(() => performance.getEntriesByType("resource").filter((e) => /\.(glb|ktx2)$|basis_transcoder/.test(e.name))
      .map((e) => ({ file: new URL(e.name).pathname, host: new URL(e.name).host === location.host ? "same" : new URL(e.name).host, bytes: e.encodedBodySize, ms: Math.round(e.duration) })));
    return { flag, blockTranscoder, toPlayMs: toPlay, scene: s, rendererTextures: (await h.V("perf")).tex, fetched,
      errors: h.errors.filter((e) => !blockTranscoder || !/basis|KTX2|ERR_FAILED|Failed to load resource/i.test(e)) };
  } finally { await h.browser.close(); }
}

const mb = (b) => (b / 1048576).toFixed(2);
const out = { label: "HEADLESS", quality, renderer: "Chromium headless, ANGLE on SwiftShader (software)", note: "bytes are computed from texture data for textures on scene materials that the renderer has uploaded; not read from a GPU", runs: [] };
for (let i = 0; i < runs; i++) for (const flag of [false, true]) {
  const r = await run(flag);
  out.runs.push(r);
  console.log(`HEADLESS ${quality} ktx2=${flag ? "on " : "off"} run ${i + 1}: scene textures ${mb(r.scene.bytes)} MB in ${r.scene.count}, of which compressed ${r.scene.compressed} (${r.scene.compressedSizes.join(",")} px, ${mb(r.scene.compressedBytes)} MB); repainted 1k atlases ${r.scene.canvas1k}; to play ${r.toPlayMs} ms; renderer textures ${r.rendererTextures}; ktx2 loaded ${r.scene.ktx2.loaded.length} failed ${r.scene.ktx2.failed.length}; errors ${r.errors.length}`);
}
const fb = await run(true, { blockTranscoder: true });
out.fallback = fb;
console.log(`HEADLESS fallback (transcoder blocked): ktx2 failed ${fb.scene.ktx2.failed.length}, loaded ${fb.scene.ktx2.loaded.length}; scene textures ${mb(fb.scene.bytes)} MB, compressed ${fb.scene.compressed}; repainted 1k atlases ${fb.scene.canvas1k}`);
if (arg("out", "")) writeFileSync(arg("out", ""), JSON.stringify(out, null, 2) + "\n");
const on = out.runs.filter((r) => r.flag), off = out.runs.filter((r) => !r.flag);
const bad = [];
if (off.some((r) => r.scene.ktx2.enabled || r.scene.compressed || r.fetched.some((f) => /ktx2|basis/.test(f.file)))) bad.push("flag off still used KTX2");
if (on.some((r) => !r.scene.ktx2.loaded.length || r.scene.ktx2.failed.length || !r.scene.compressed)) bad.push("flag on did not draw with KTX2");
if (on.some((r) => r.scene.canvas1k !== off[0].scene.canvas1k) || !off[0].scene.canvas1k) bad.push("the player's repainted atlas differs between flag off and on");
if (!fb.scene.ktx2.failed.length || fb.scene.compressed || fb.scene.canvas1k !== off[0].scene.canvas1k || fb.scene.bytes !== off[0].scene.bytes) bad.push("no clean fallback to the embedded image");
if ([...out.runs, fb].some((r) => r.fetched.some((f) => f.host !== "same"))) bad.push("a texture or transcoder request went to another host");
if (out.runs.some((r) => r.errors.length)) bad.push("page errors: " + out.runs.flatMap((r) => r.errors).slice(0, 3).join(" | "));
if (bad.length) { console.error("FAIL " + bad.join("; ")); process.exit(1); }
