// GX-A01: the fixed visual-quality (VQ) scenes. Captures them, builds a contact sheet, and builds before/after pairs.
//
//   node scripts/vq/vq.mjs capture [--url http://127.0.0.1:4173/] [--quality low] [--w 1280 --h 720] [--out DIR]
//                                  [--scenes VQ-over-1,boss,extra] [--scenes-file PATH] [--format jpg|png] [--hud] [--settle-max 240]
//                                  [--gpu --device "name of the machine"] [--cdp http://127.0.0.1:9222 --device "name of the phone"]
//                                  [--baseline]      store the run as the baseline for this tier/viewport/device
//                                  [--profile-ok]    with --cdp: allow the attached browser's own profile (its save is played on)
//   node scripts/vq/vq.mjs compare --after DIR [--before DIR] [--out DIR]     (before defaults to the stored baseline that matches)
//   node scripts/vq/vq.mjs sheet --dir DIR                                    (rebuild a run's contact sheet)
//   node scripts/vq/vq.mjs check                                              (validate vq-scenes.json)
//
// A run on a software renderer (SwiftShader, llvmpipe) is labelled HEADLESS: layout and shading evidence only, never
// performance evidence and never the approval image. A run on real hardware must name the device.
// See Docs/graphics/vq/README.md.
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { contactSheet, difference, imagePage, luminance, pair, pairSheet, shotsOf, validate } from "./lib.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, "../../..");
const BASELINES = join(ROOT, "Docs/graphics/vq/baseline");
const cmd = process.argv[2];
const arg = (k, d) => { const i = process.argv.indexOf("--" + k); return i > 0 ? process.argv[i + 1] : d; };
const flag = (k) => process.argv.includes("--" + k);
const read = (f) => JSON.parse(readFileSync(f, "utf8"));
const DEFAULT_SCENES_FILE = resolve(HERE, "vq-scenes.json");
const SCENES_FILE = resolve(arg("scenes-file", DEFAULT_SCENES_FILE));
const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const doc = read(SCENES_FILE);
const problems = validate(doc);
if (problems.length) { console.error("vq-scenes.json:\n  " + problems.join("\n  ")); process.exit(1); }

const baselineDir = (m) => join(BASELINES, `${m.tier}-${m.viewport.w}x${m.viewport.h}-${m.headless ? "headless" : slug(m.device)}`);
const caption = (m) => `${m.label} · tier ${m.tier} · ${m.viewport.w}×${m.viewport.h} @${m.viewport.dpr} · ${m.device} · commit ${m.commit} (game code last changed in ${m.gameCommit ?? "?"})${m.dirty ? " (uncommitted changes)" : ""} · ${m.capturedAt.slice(0, 10)}`;

async function sheet(dir) {
  const m = read(join(dir, "manifest.json"));
  const items = Object.entries(m.shots).filter(([, s]) => s.file).map(([name, s]) => ({ file: join(dir, s.file), caption: `${name} · ${s.title}${s.settled === false ? " · NOT SETTLED" : ""}` }));
  const ip = await imagePage();
  try { await contactSheet(ip.page, { title: "Veyrmarch VQ scenes", sub: caption(m), items, out: join(dir, "contact-sheet.jpg") }); } finally { await ip.close(); }
  console.log("contact sheet:", join(dir, "contact-sheet.jpg"));
}

// ------------------------------------------------------------------ capture
async function capture() {
  if (flag("baseline") && SCENES_FILE !== DEFAULT_SCENES_FILE && !/^[^-]/.test(arg("out") ?? "")) {
    throw new Error("--baseline with --scenes-file needs --out DIR: the stored baseline is the standard vq-scenes.json set");
  }
  const url = arg("url", "http://127.0.0.1:4173/");
  const tier = arg("quality", "low");
  const format = arg("format", "jpg");
  const want = arg("scenes", "regional,character,extra,boss").split(",");
  const scenes = doc.scenes.filter((s) => want.includes(s.id) || want.includes(s.set));
  if (!scenes.length) throw new Error("no scene matches --scenes " + want.join(","));
  // a stored baseline is always the whole set: a part run would drop the other images' references
  if (flag("baseline") && scenes.length !== doc.scenes.length) throw new Error("--baseline captures every scene: drop --scenes, or use --out DIR for a part run");
  const settleMax = +arg("settle-max", 240) * 1000;
  if (arg("cdp")) process.env.VQ_CDP = arg("cdp");
  if (flag("profile-ok")) process.env.VQ_PROFILE_OK = "1";
  process.env.PLAYWRIGHT ||= join(HERE, "pw-shim.mjs");
  const { open, OX } = await import("../lib/harness.mjs");

  const h = await open({ url, width: +arg("w", 1280), height: +arg("h", 720), quality: tier, gpu: flag("gpu") || !!arg("cdp") });
  const { page, V, ctx } = h;
  // Math.random as a stream that each scene restarts, so a scene looks the same whether it is captured alone or in a full run
  await ctx.addInitScript(() => {
    let a = 1;
    window.__vqSeed = (s) => { a = s >>> 0; };
    // __veyr.setHour alone does not hold: the game clock runs on, and every 5 s the heartbeat pulls the hour back to the
    // server's clock. Re-apply the scene's hour before every frame so the light can settle on it.
    window.__vqHour = null;
    const raf = window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame = (cb) => raf((ts) => { if (window.__vqHour !== null) window.__veyr?.setHour(window.__vqHour); cb(ts); });
    Math.random = () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  });
  const manifest = { label: "", headless: true, device: "", renderer: "", userAgent: "", tier, viewport: {}, url, commit: "", gameCommit: "", dirty: false, capturedAt: new Date().toISOString(),
    scenesSha256: createHash("sha256").update(readFileSync(SCENES_FILE)).digest("hex"), settle: "lighting, fog, exposure and loaded geometry/texture counts unchanged over 3 readings 6 frames apart, with the hour re-applied before every frame", shots: {}, errors: [] };
  try { manifest.commit = execFileSync("git", ["rev-parse", "--short", "HEAD"], { cwd: ROOT }).toString().trim(); manifest.gameCommit = execFileSync("git", ["log", "-1", "--format=%h", "--", "web/src", "web/public", "web/index.html"], { cwd: ROOT }).toString().trim(); manifest.dirty = !!execFileSync("git", ["status", "--porcelain", "--", "web/src", "web/public", "web/index.html"], { cwd: ROOT }).toString().trim(); } catch { manifest.commit = "unknown"; }
  let out = "", final = "";
  const t0 = Date.now();
  const log = (...a) => console.log(String(((Date.now() - t0) / 1000) | 0).padStart(5) + "s", ...a);
  try {
    await h.enter("Vq");
    const info = await page.evaluate(() => {
      const gl = document.createElement("canvas").getContext("webgl2");
      const ext = gl?.getExtension("WEBGL_debug_renderer_info");
      return { renderer: gl ? String(gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER)) : "no WebGL2", ua: navigator.userAgent, w: innerWidth, h: innerHeight, dpr: devicePixelRatio, tier: localStorage.getItem("veyrmarch.quality") };
    });
    manifest.renderer = info.renderer; manifest.userAgent = info.ua; manifest.viewport = { w: info.w, h: info.h, dpr: info.dpr };
    manifest.headless = /swiftshader|llvmpipe|software|no WebGL2/i.test(info.renderer);
    if (info.tier !== tier) throw new Error(`the game is at tier ${info.tier}, not ${tier} (an attached browser keeps its own settings: set the tier in the game's settings first)`);
    if (!manifest.headless && !arg("device")) throw new Error(`real GPU found (${info.renderer}): name the machine or phone with --device "..."`);
    manifest.device = manifest.headless ? "software renderer, no GPU" : arg("device");
    manifest.label = manifest.headless ? "HEADLESS (software renderer: layout and shading only, never performance, never the approval image)" : "REAL DEVICE";
    // a baseline is captured beside the stored one and only replaces it when every image succeeded
    if (flag("baseline")) { final = resolve(arg("out", baselineDir(manifest))); rmSync(final + ".incoming", { recursive: true, force: true }); }
    out = final ? final + ".incoming" : resolve(arg("out", join(process.cwd(), "vq-out", `${tier}-${info.w}x${info.h}`)));
    mkdirSync(out, { recursive: true });
    log(manifest.label, "|", info.renderer, "|", out);

    await V("god", true);
    if (!flag("hud")) {
      // hide everything but the game canvas (the HUD, and the small canvases the HUD draws: compass, minimap)
      await page.evaluate(() => [...document.querySelectorAll("canvas")].sort((a, b) => b.width * b.height - a.width * a.height)[0].setAttribute("data-vq", ""));
      await page.addStyleTag({ content: "body *:not([data-vq]):not(:has([data-vq])){visibility:hidden!important}" });
    }
    await page.waitForTimeout(5000); // the game places the player once more shortly after entering
    const hasWeather = await page.evaluate(() => typeof window.__veyr.setWeather === "function");
    const hasCloseCam = await page.evaluate(() => typeof window.__veyr.camDistance === "function");
    const gameTime = async () => (await V("state")).time;
    const untilTime = (t) => page.waitForFunction((t) => window.__veyr.state().time >= t, t);

    /** Holds the hour and waits until the light, fog, exposure and loaded assets stop changing. */
    const settle = async (s, at) => {
      const end = Date.now() + settleMax;
      const f0 = (await V("state")).frameN;
      let prev = null, same = 0, cur = null, why = [];
      const near = (a, b, tol) => Math.abs(a - b) <= tol * Math.max(1e-6, Math.abs(a), Math.abs(b));
      const rgb = (hex) => [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16));
      while (same < 3 && Date.now() < end) {
        await h.settle(6);
        const [l, p] = [await V("lights"), await V("perf")];
        cur = { l, p };
        why = !prev ? ["first reading"] : [l.intro !== 0 && "boss intro camera", !near(l.sun, prev.l.sun, 0.01) && "sun", !near(l.hemi, prev.l.hemi, 0.01) && "sky light", !near(l.exp, prev.l.exp, 0.01) && "exposure",
          !near(l.fog, prev.l.fog, 0.02) && "fog density", !rgb(l.fogC).every((c, i) => Math.abs(c - rgb(prev.l.fogC)[i]) <= 2) && "fog colour", p.geos !== prev.p.geos && "geometry count", p.tex !== prev.p.tex && "texture count"].filter(Boolean);
        if (at) {
          // something moved the player (a late spawn placement, a knock-back): put the camera back
          const st = await V("state");
          if (Math.hypot(st.x - at.x, st.z - at.z) > 0.05) { await V("teleport", at.x, at.z, s.zone); await V("face", s.yaw, s.pitch ?? 0.3, at.body); why.push("player was moved"); }
        }
        same = why.length ? 0 : same + 1;
        prev = cur;
      }
      return { settled: same >= 3, ...(same >= 3 ? {} : { unsettled: why }), settleFrames: (await V("state")).frameN - f0, lights: cur?.l, perf: cur?.p };
    };
    const shoot = async (name, s, extra) => {
      // the game lowers Medium/High by itself when the frame rate stays under 24: such an image is not the tier it claims
      const now = await page.evaluate(() => localStorage.getItem("veyrmarch.quality"));
      if (now !== tier) throw new Error(`the game lowered the tier from ${tier} to ${now} during the run: this machine cannot hold ${tier}`);
      const file = `${name}.${format}`;
      const vp = manifest.viewport;
      const crop = s.dist !== undefined && hasCloseCam ? s.closeClip : s.clip;
      const clip = crop ? { x: Math.round(crop[0] * vp.w), y: Math.round(crop[1] * vp.h), width: Math.round(crop[2] * vp.w), height: Math.round(crop[3] * vp.h) } : undefined;
      await page.screenshot({ path: join(out, file), timeout: 300000, clip, ...(format === "png" ? {} : { type: "jpeg", quality: 90 }) });
      const st = await V("state");
      manifest.shots[name] = { scene: s.id, set: s.set, title: s.title, file, zone: s.zone, hour: s.hour, weather: s.weather, weatherApplied: s.weather === "zone" || hasWeather, seed: s.seed, at: { x: +st.x.toFixed(2), z: +st.z.toFixed(2) }, ...(s.dist !== undefined ? { closeCam: hasCloseCam, dist: s.dist } : {}), ...extra };
      log("shot", name, extra.settled === false ? "NOT SETTLED: " + extra.unsettled : "", JSON.stringify(extra.perf ?? {}), JSON.stringify(manifest.shots[name].at));
    };

    for (const s of scenes) {
      const names = shotsOf(s).map((x) => x.name);
      try {
        await page.evaluate(([n, hr]) => { window.__vqSeed(n); window.__vqHour = hr; }, [s.seed, s.hour]);
        await V("seed", s.seed);
        if (hasWeather) await V("setWeather", s.weather);
        if (hasCloseCam && s.dist !== undefined) await V("camDistance", s.dist);
        const pitch = s.pitch ?? 0.3;
        if (s.kind === "view") {
          await h.view(s.zone, s.x, s.z, s.yaw, s.hour);
          await V("face", s.yaw, pitch);
          await shoot(names[0], s, await settle(s, { x: OX[s.zone] + s.x, z: s.z }));
        } else if (s.kind === "player") {
          await h.view(s.zone, s.x, s.z, s.yaw, s.hour);
          for (const { frame, name } of shotsOf(s)) {
            await V("face", s.yaw, pitch, frame.body ?? s.yaw);
            await shoot(name, s, await settle(s, { x: OX[s.zone] + s.x, z: s.z, body: frame.body ?? s.yaw }));
          }
        } else if (s.kind === "npc") {
          await V("setHour", s.hour);
          await V("loadZone", s.zone);
          // Wait until the NPC stands still (two readings a second of game time apart), place the camera, settle, and take
          // the image only if the NPC is still there: it walks a route, so it can leave while the light settles.
          const still = async () => {
            for (let i = 0; i < 90; i++) {
              const a = await V("npc", s.npc);
              if (!a) throw new Error("no npc " + s.npc);
              await V("teleport", a.x + 6, a.z, s.zone); // near enough that the NPC is simulated
              await untilTime((await gameTime()) + 1);
              const b = await V("npc", s.npc);
              if (Math.hypot(a.x - b.x, a.z - b.z) < 0.01) return b;
            }
            throw new Error(`${s.npc} never stood still`);
          };
          let done = false;
          for (let tries = 1; tries <= 8 && !done; tries++) {
            const n = await still();
            // the NPC ends up ahead of the player and to the right of the frame, turned towards the player (and so towards the camera)
            const at = { x: n.x - Math.sin(s.yaw) * s.gap + Math.cos(s.yaw) * s.side, z: n.z - Math.cos(s.yaw) * s.gap - Math.sin(s.yaw) * s.side };
            await V("teleport", at.x, at.z, s.zone);
            await V("face", s.yaw, pitch);
            const r = await settle(s, at);
            const now = await V("npc", s.npc);
            const moved = Math.hypot(now.x - n.x, now.z - n.z) > 0.05;
            if (moved && tries < 8) continue;
            if (moved) { r.settled = false; r.unsettled = [...(r.unsettled ?? []), `${s.npc} walked off`]; }
            await shoot(names[0], s, { ...r, tries, npcAt: { x: +(n.x - OX[s.zone]).toFixed(2), z: +n.z.toFixed(2) } });
            done = true;
          }
        } else if (s.kind === "boss") {
          // settle just outside the arena, then step in: that wakes the boss
          await h.view(s.zone, s.x, s.z - 3, s.yaw, s.hour);
          await V("face", s.yaw, pitch);
          const pre = await settle(s, { x: OX[s.zone] + s.x, z: s.z - 3 });
          await V("teleport", OX[s.zone] + s.x, s.z, s.zone);
          await V("face", s.yaw, pitch);
          await page.waitForFunction((b) => window.__veyr.bossState(b)?.st === "intro", s.boss, { timeout: 180000 });
          const start = await gameTime();
          let ended = null;
          for (const { frame, name } of shotsOf(s)) {
            if (frame.after === "intro-start") await untilTime(start + frame.t);
            else {
              if (ended === null) { await page.waitForFunction((b) => window.__veyr.bossState(b)?.st !== "intro" && window.__veyr.lights().intro === 0, s.boss); ended = await gameTime(); }
              await untilTime(ended + frame.t);
            }
            await shoot(name, s, { settled: pre.settled, settleFrames: pre.settleFrames, lights: await V("lights"), perf: await V("perf"), boss: await V("bossState", s.boss), after: frame.after, t: frame.t });
          }
        }
      } catch (e) {
        log("FAILED", s.id, String(e).slice(0, 300));
        for (const n of names) manifest.shots[n] ??= { scene: s.id, set: s.set, title: s.title, error: String(e).slice(0, 300) };
      } finally {
        if (hasCloseCam) await V("camDistance", null).catch(() => {});
      }
    }
  } catch (e) {
    manifest.errors.push("vq: " + String(e).slice(0, 400));
    console.error(e);
  } finally {
    manifest.errors.push(...h.errors.slice(0, 30));
    await h.browser.close().catch(() => {});
  }
  if (!out) process.exit(1);

  // brightness of every image, and the dusk/night check against the same camera by day
  const ip = await imagePage();
  try {
    for (const s of Object.values(manifest.shots)) if (s.file) s.lum = await luminance(ip.page, join(out, s.file));
  } finally { await ip.close(); }
  const day = manifest.shots["VQ-over-1"]?.lum;
  if (day) {
    manifest.nightCheck = { camera: "VQ-over-1 (Hearthfen square)", dayLum: day, rule: "night reads as night when its mean luminance is under 35% of the same camera by day" };
    for (const k of ["VQ-x-dusk", "VQ-x-night"]) if (manifest.shots[k]?.lum !== undefined) manifest.nightCheck[k] = { lum: manifest.shots[k].lum, ofDay: +(manifest.shots[k].lum / day).toFixed(2) };
    const n = manifest.nightCheck["VQ-x-night"];
    if (n) manifest.nightCheck.nightReadsAsNight = n.ofDay < 0.35;
  }
  writeFileSync(join(out, "manifest.json"), JSON.stringify(manifest, null, 1) + "\n");
  await sheet(out);
  const shots = Object.values(manifest.shots);
  const failed = shots.filter((s) => s.error).length;
  console.log(`${manifest.label}\n${shots.length - failed}/${shots.length} images, ${failed} failed, ${shots.filter((s) => s.settled === false).length} not settled; night check: ${JSON.stringify(manifest.nightCheck ?? null)}`);
  const bad = failed || manifest.errors.some((e) => e.startsWith("vq:"));
  if (final && bad) console.log(`baseline NOT replaced: the failed run is in ${out}`);
  else if (final) { rmSync(final, { recursive: true, force: true }); renameSync(out, final); console.log(`baseline stored: ${final}`); }
  process.exit(bad ? 1 : 0);
}

// ------------------------------------------------------------------ compare
async function compare() {
  const after = resolve(arg("after", ""));
  if (!arg("after") || !existsSync(join(after, "manifest.json"))) throw new Error("--after DIR must hold a manifest.json written by `vq.mjs capture`");
  const ma = read(join(after, "manifest.json"));
  const before = resolve(arg("before", baselineDir(ma)));
  if (!existsSync(join(before, "manifest.json"))) throw new Error(`no baseline at ${before}: capture one with --baseline, or pass --before DIR`);
  const mb = read(join(before, "manifest.json"));
  const out = resolve(arg("out", join(after, "compare")));
  mkdirSync(join(out, "pairs"), { recursive: true });
  const warn = [];
  if (mb.tier !== ma.tier) warn.push(`tier differs: ${mb.tier} before, ${ma.tier} after`);
  if (mb.viewport.w !== ma.viewport.w || mb.viewport.h !== ma.viewport.h || mb.viewport.dpr !== ma.viewport.dpr) warn.push("viewport or pixel ratio differs");
  if (mb.device !== ma.device || mb.renderer !== ma.renderer) warn.push(`device differs: "${mb.device}" before, "${ma.device}" after`);
  if (mb.scenesSha256 !== ma.scenesSha256) warn.push("vq-scenes.json changed between the two runs: cameras may not match");
  const rows = [];
  const ip = await imagePage();
  try {
    for (const [name, a] of Object.entries(ma.shots)) {
      const b = mb.shots[name];
      if (!a.file || !b?.file) { rows.push({ name, title: a.title, missing: !b?.file ? "before" : "after" }); continue; }
      const [fb, fa] = [join(before, b.file), join(after, a.file)];
      const d = await difference(ip.page, fb, fa);
      await pair(ip.page, { title: `${name} · ${a.title}`, sub: `before: ${caption(mb)}  |  after: ${caption(ma)}`, before: fb, after: fa, out: join(out, "pairs", `${name}.jpg`) });
      rows.push({ name, title: a.title, ...d, callsBefore: b.perf?.calls, callsAfter: a.perf?.calls, trisBefore: b.perf?.tris, trisAfter: a.perf?.tris, before: fb, after: fa });
      console.log(name, JSON.stringify(d));
    }
    await pairSheet(ip.page, { title: "Veyrmarch VQ: before (left) and after (right)", sub: `before: ${caption(mb)}  |  after: ${caption(ma)}`,
      items: rows.filter((r) => r.before).map((r) => ({ before: r.before, after: r.after, caption: `${r.name} · ${r.title} · mean diff ${r.meanAbsDiff ?? "n/a"} · ${r.changedPct ?? "n/a"}% of pixels changed` })), out: join(out, "pairs-sheet.jpg") });
  } finally { await ip.close(); }
  const rel = (f) => relative(out, f).replaceAll("\\", "/");
  const md = [`# VQ before/after`, "", `- Before: ${caption(mb)} (\`${relative(ROOT, before)}\`)`, `- After: ${caption(ma)}`,
    ...(ma.headless || mb.headless ? ["- **HEADLESS captures: for layout diffing only. They are never the approval image and say nothing about performance.**"] : []),
    ...warn.map((w) => `- **Warning:** ${w}`), "",
    "The numbers flag which scenes moved; they do not judge them. The owner marks each scene *better*, *same* or *worse* with a note (`GRAPHICS_PERFORMANCE_AND_QUALITY_TIERS.md` §6.3).", "",
    "| Scene | Title | Mean diff (0–255) | Pixels changed | Luminance before → after | Draw calls before → after | Triangles before → after | Owner mark | Note |", "| --- | --- | --- | --- | --- | --- | --- | --- | --- |",
    ...rows.map((r) => r.missing ? `| ${r.name} | ${r.title} | missing in ${r.missing} | | | | | | |` : !r.sameSize ? `| [${r.name}](pairs/${r.name}.jpg) | ${r.title} | sizes differ | | | | | | |`
      : `| [${r.name}](pairs/${r.name}.jpg) | ${r.title} | ${r.meanAbsDiff} | ${r.changedPct}% | ${r.lumBefore} → ${r.lumAfter} | ${r.callsBefore ?? "?"} → ${r.callsAfter ?? "?"} | ${r.trisBefore ?? "?"} → ${r.trisAfter ?? "?"} | | |`), ""].join("\n");
  writeFileSync(join(out, "compare.md"), md);
  writeFileSync(join(out, "compare.json"), JSON.stringify({ before: { dir: relative(ROOT, before), caption: caption(mb) }, after: { caption: caption(ma) }, warnings: warn, scenes: rows.map(({ before: b, after: a, ...r }) => ({ ...r, ...(b ? { beforeFile: rel(b), afterFile: rel(a) } : {}) })) }, null, 1) + "\n");
  console.log(`${rows.length} scenes compared -> ${out}${warn.length ? "\nWARNINGS:\n  " + warn.join("\n  ") : ""}`);
}

try {
  if (cmd === "capture") await capture();
  else if (cmd === "compare") await compare();
  else if (cmd === "sheet") await sheet(resolve(arg("dir", ".")));
  else if (cmd === "check") console.log(`vq-scenes.json ok: ${doc.scenes.filter((s) => s.set !== "extra").length} scenes (+${doc.scenes.filter((s) => s.set === "extra").length} extra), ${doc.scenes.flatMap(shotsOf).length} images`);
  else { console.error("usage: node scripts/vq/vq.mjs capture|compare|sheet|check  (see the header of this file)"); process.exit(2); }
} catch (e) {
  console.error(String(e?.message ?? e));
  process.exit(1);
}
