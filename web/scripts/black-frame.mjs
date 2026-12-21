// Detect black or transparent WebGL frames at each graphics tier and device scale factor.
//   node scripts/black-frame.mjs [--url http://127.0.0.1:4173/] [--out dir] [--samples 10] [--profiles desktop-dpr1,desktop-dpr2,phone-landscape-dpr2] [--passes low:1,low:2] [--sample-range 1-5]
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { arg, open } from "./lib/harness.mjs";

const started = Date.now();
const url = arg("url", "http://127.0.0.1:4173/");
const out = arg("out", "");
const samples = Number(arg("samples", "10"));
const PROFILE_MAP = {
  "desktop-dpr1": { width: 1280, height: 720, dpr: 1, touch: false },
  "desktop-dpr2": { width: 1280, height: 720, dpr: 2, touch: false },
  "phone-landscape-dpr2": { width: 844, height: 390, dpr: 2, touch: true, insets: [0, 47, 21, 47] },
};
const allProfiles = Object.keys(PROFILE_MAP);
const profiles = arg("profiles", allProfiles.join(",")).split(",").map((name) => name.trim()).filter(Boolean);
const allPasses = [
  { tier: "low", pass: 1 },
  { tier: "medium", pass: 1 },
  { tier: "high", pass: 1 },
  { tier: "low", pass: 2 },
  { tier: "medium", pass: 2 },
  { tier: "high", pass: 2 },
];
// CI splits profile x tier across parallel jobs (see Docs/testing/ci-speed.md);
// default stays the full 6 passes so a bare local run keeps full coverage.
const passArg = arg("passes", "");
const passes = passArg
  ? passArg.split(",").map((s) => { const [tier, pass] = s.trim().split(":"); return { tier, pass: Number(pass) }; })
  : allPasses;
let failures = 0;
let checks = 0;
let selfTestDone = false;
const badFrameFiles = [];
const check = (ok, message) => {
  checks++;
  console.log(`${ok ? "ok   " : "FAIL "}${message}`);
  if (!ok) failures++;
};

if (!Number.isInteger(samples) || samples < 1) {
  console.error(`--samples must be a positive integer (got ${arg("samples", "10")})`);
  process.exit(1);
}
if (!profiles.length || profiles.some((name) => !PROFILE_MAP[name])) {
  console.error(`--profiles must be a comma list of ${allProfiles.join(", ")} (got ${arg("profiles", allProfiles.join(","))})`);
  process.exit(1);
}
if (!passes.length || passes.some(({ tier, pass }) => !allPasses.some((p) => p.tier === tier && p.pass === pass))) {
  console.error(`--passes must be a comma list of tier:pass from ${allPasses.map((p) => `${p.tier}:${p.pass}`).join(", ")} (got ${passArg})`);
  process.exit(1);
}
// CI splits the slowest passes into parallel half jobs (see
// Docs/testing/ci-speed.md slice 5): measured 21 Dec dispatch 50862567971,
// one desktop-dpr2 high frame takes ~11 min under SwiftShader, so a whole
// 10-sample pass projects ~110 min. --sample-range a-b judges only samples
// a..b (1-indexed) of each pass; the halves together judge the same 10
// frames at the same views. Default is the full range.
const rangeArg = arg("sample-range", "");
const rangeMatch = /^(\d+)-(\d+)$/.exec(rangeArg.trim());
const sampleRange = rangeArg
  ? (rangeMatch ? { from: Number(rangeMatch[1]), to: Number(rangeMatch[2]) } : null)
  : { from: 1, to: samples };
if (!sampleRange || sampleRange.from < 1 || sampleRange.to > samples || sampleRange.from > sampleRange.to) {
  console.error(`--sample-range must be a-b with 1 <= a <= b <= ${samples} (got ${rangeArg})`);
  process.exit(1);
}
const judgedFrames = sampleRange.to - sampleRange.from + 1;
if (out) mkdirSync(out, { recursive: true });

// 180s, not 30s: measured 21 Dec dispatch run 50853164851, the first
// low->medium/high switch on dpr2/phone profiles took >30s to mark the
// Graphics button active under SwiftShader and failed both passes without
// sampling a frame. Same assertion, longer wait for the UI to catch up.
async function waitFor(page, predicate, value, label, timeout = 180000) {
  try {
    return await page.waitForFunction(predicate, value, { timeout, polling: 100 });
  } catch (error) {
    throw new Error(`${label}: ${error.message}`);
  }
}

async function detectorSelfTest(page) {
  return page.evaluate(() => {
    const size = 32;
    const analyze = (image) => {
      let dark = 0, clear = 0;
      const data = image.data, n = data.length / 4;
      for (let i = 0; i < data.length; i += 4) {
        if (Math.max(data[i], data[i + 1], data[i + 2]) <= 8) dark++;
        if (data[i + 3] < 250) clear++;
      }
      const darkRatio = dark / n, clearRatio = clear / n;
      return { black: darkRatio >= 0.98, transparent: clearRatio >= 0.02, darkRatio, clearRatio };
    };
    const canvas = () => {
      const el = document.createElement("canvas");
      el.width = size;
      el.height = size;
      return [el, el.getContext("2d", { willReadFrequently: true })];
    };
    const [blackCanvas, blackCtx] = canvas();
    blackCtx.fillStyle = "rgb(0, 0, 0)";
    blackCtx.fillRect(0, 0, size, size);
    const black = analyze(blackCtx.getImageData(0, 0, size, size));

    const [clearCanvas, clearCtx] = canvas();
    const clearPixels = clearCtx.createImageData(size, size);
    for (let i = 0; i < clearPixels.data.length; i += 4) {
      clearPixels.data[i] = 128;
      clearPixels.data[i + 1] = 128;
      clearPixels.data[i + 2] = 128;
      clearPixels.data[i + 3] = 0;
    }
    clearCtx.putImageData(clearPixels, 0, 0);
    const transparent = analyze(clearCtx.getImageData(0, 0, size, size));

    const [noiseCanvas, noiseCtx] = canvas();
    const noisePixels = noiseCtx.createImageData(size, size);
    for (let i = 0; i < noisePixels.data.length; i += 4) {
      noisePixels.data[i] = 48 + Math.floor(Math.random() * 160);
      noisePixels.data[i + 1] = 48 + Math.floor(Math.random() * 160);
      noisePixels.data[i + 2] = 48 + Math.floor(Math.random() * 160);
      noisePixels.data[i + 3] = 255;
    }
    noiseCtx.putImageData(noisePixels, 0, 0);
    const noise = analyze(noiseCtx.getImageData(0, 0, size, size));
    const passed = black.black && !black.transparent
      && transparent.transparent
      && !noise.black && !noise.transparent;
    const kind = (value) => value.transparent ? "TRANSPARENT" : value.black ? "BLACK" : "neither";
    return { passed, black: kind(black), transparent: kind(transparent), noise: kind(noise) };
  });
}

async function selectTier(h, tier) {
  const { page, V } = h;
  const menuOpened = await page.evaluate(() => {
    const button = document.querySelector('button[aria-label="Menu"]');
    if (!button) return false;
    button.click();
    return true;
  });
  if (!menuOpened) throw new Error("in-game Menu button is missing");
  await waitFor(page, () => {
    const graphics = [...document.querySelectorAll(".vm-field")]
      .find((field) => field.querySelector("label")?.textContent.trim() === "Graphics");
    const rect = graphics?.getBoundingClientRect();
    return window.__veyr?.state?.().mode === "pause" && !!rect?.width && !!rect?.height;
  }, null, "Settings UI did not open");
  const selected = await page.evaluate((name) => {
    const graphics = [...document.querySelectorAll(".vm-field")]
      .find((field) => field.querySelector("label")?.textContent.trim() === "Graphics");
    const button = [...(graphics?.querySelectorAll("button") ?? [])]
      .find((candidate) => candidate.textContent.trim().toLowerCase() === name);
    if (!button) return false;
    button.click();
    return true;
  }, tier);
  if (!selected) throw new Error(`Graphics ${tier} button is missing`);
  await waitFor(page, (name) => {
    const graphics = [...document.querySelectorAll(".vm-field")]
      .find((field) => field.querySelector("label")?.textContent.trim() === "Graphics");
    return [...(graphics?.querySelectorAll("button") ?? [])]
      .some((button) => button.textContent.trim().toLowerCase() === name && button.classList.contains("on"));
  }, tier, `Graphics ${tier} button did not activate`);
  const buttonOn = await page.evaluate((name) => {
    const graphics = [...document.querySelectorAll(".vm-field")]
      .find((field) => field.querySelector("label")?.textContent.trim() === "Graphics");
    return [...(graphics?.querySelectorAll("button") ?? [])]
      .some((button) => button.textContent.trim().toLowerCase() === name && button.classList.contains("on"));
  }, tier);
  const resumed = await page.evaluate(() => {
    const button = [...document.querySelectorAll("button")]
      .find((candidate) => candidate.textContent.trim() === "Resume"
        && !!candidate.getBoundingClientRect().width && !!candidate.getBoundingClientRect().height);
    if (!button) return false;
    button.click();
    return true;
  });
  if (!resumed) throw new Error("Resume button is missing");
  await waitFor(page, () => window.__veyr?.state?.().mode === "play", null, "game did not return to play");
  const mode = (await V("state")).mode;
  return { buttonOn, mode };
}

async function waitForSampleFrame(h) {
  const frameN = Number((await h.V("state")).frameN);
  const before = Date.now();
  await waitFor(h.page, (frame) => Number(window.__veyr?.state?.().frameN) >= frame + 1,
    frameN, "next game frame did not arrive");
  const remaining = 400 - (Date.now() - before);
  if (remaining > 0) await h.page.waitForTimeout(remaining);
}

async function readFrame(page) {
  return page.evaluate((width) => {
    const source = document.querySelector(".vm-canvas")
      ?? [...document.querySelectorAll("canvas")].find((canvas) => canvas.width > 0 && canvas.height > 0);
    if (!source || !source.width || !source.height) throw new Error("WebGL canvas is missing or has zero size");
    const height = Math.max(1, Math.round(source.height * width / source.width));
    const sample = document.createElement("canvas");
    sample.width = width;
    sample.height = height;
    const context = sample.getContext("2d", { willReadFrequently: true });
    if (!context) throw new Error("2D sample canvas context is unavailable");
    context.clearRect(0, 0, width, height);
    context.drawImage(source, 0, 0, width, height);
    const image = context.getImageData(0, 0, width, height);
    let dark = 0, clear = 0;
    const data = image.data, n = data.length / 4;
    for (let i = 0; i < data.length; i += 4) {
      if (Math.max(data[i], data[i + 1], data[i + 2]) <= 8) dark++;
      if (data[i + 3] < 250) clear++;
    }
    const darkRatio = dark / n, clearRatio = clear / n;
    const black = darkRatio >= 0.98;
    const transparent = clearRatio >= 0.02;
    return {
      black, transparent, darkRatio, clearRatio,
      dataURL: black || transparent ? sample.toDataURL("image/png") : null,
    };
  }, 160);
}

async function runProfile(name) {
  const profile = PROFILE_MAP[name];
  let h;
  let nextPass = 0;
  let profileError = null;
  try {
    h = await open({
      url, width: profile.width, height: profile.height, dpr: profile.dpr, touch: profile.touch,
      query: "?bench=1&tier=low",
    });
    h.page.setDefaultTimeout(600000);
    await h.ctx.addInitScript(() => {
      const original = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (type, options, ...rest) {
        const attrs = type === "webgl" || type === "webgl2"
          ? { ...(options ?? {}), preserveDrawingBuffer: true }
          : options;
        return original.call(this, type, attrs, ...rest);
      };
      window.__ctxLost = 0;
      document.addEventListener("webglcontextlost", () => { window.__ctxLost++; }, true);
    });
    if (profile.insets) {
      await h.ctx.addInitScript(([top, right, bottom, left]) => {
        const css = `:root{--sat:${top}px!important;--sar:${right}px!important;--sab:${bottom}px!important;--sal:${left}px!important}`;
        const add = () => document.head.appendChild(Object.assign(document.createElement("style"), { textContent: css }));
        document.head ? add() : document.addEventListener("DOMContentLoaded", add);
      }, profile.insets);
    }
    await h.enter("BlackFrame");
    await h.V("setHour", 12);
    if (!selfTestDone) {
      const test = await detectorSelfTest(h.page);
      check(test.passed, `detector self-test: all-black=${test.black}, alpha-0=${test.transparent}, mid-grey-noise=${test.noise}`);
      selfTestDone = true;
    }
    const spawnState = await h.V("state");
    const spawnCamera = await h.V("lock");
    const spawn = {
      x: spawnState.x,
      z: spawnState.z,
      zone: spawnState.zone,
      camYaw: Number.isFinite(spawnCamera?.camYaw) ? spawnCamera.camYaw : 0,
      yaw: Number.isFinite(spawnCamera?.yaw) ? spawnCamera.yaw : 0,
    };

    for (const { tier, pass } of passes) {
      console.log(`pass start ${name} ${tier} pass ${pass} at ${((Date.now() - started) / 1000).toFixed(1)}s`);
      const active = await selectTier(h, tier);
      await h.V("teleport", spawn.x, spawn.z, spawn.zone);
      await h.V("face", spawn.camYaw, 0.3, spawn.yaw);
      await h.V("setHour", 12);
      await h.settle(1);
      await h.page.waitForTimeout(1000);
      let blackFrames = 0, transparentFrames = 0, worst = null;
      const spawnSamples = Math.ceil(samples / 2);
      // Samples 1..spawnSamples judge the spawn view, the rest the over view.
      // A range starting at/after the switch must move to the over view first
      // so its frames are the same judged frames as in a full pass.
      if (sampleRange.from - 1 >= spawnSamples) await h.view("over", 1.5, -20, Math.PI, 12, { settleFrames: 1 });
      for (let i = sampleRange.from - 1; i < sampleRange.to; i++) {
        if (i === spawnSamples) await h.view("over", 1.5, -20, Math.PI, 12, { settleFrames: 1 });
        const sampleStarted = Date.now();
        await waitForSampleFrame(h);
        const frame = await readFrame(h.page);
        console.log(`sample ${name} ${tier} pass ${pass} ${i + 1}/${samples} in ${((Date.now() - sampleStarted) / 1000).toFixed(1)}s dark=${(frame.darkRatio * 100).toFixed(2)}% clear=${(frame.clearRatio * 100).toFixed(2)}%`);
        if (frame.black) blackFrames++;
        if (frame.transparent) transparentFrames++;
        const score = Math.max(frame.darkRatio / 0.98, frame.clearRatio / 0.02);
        if (!worst || score > worst.score) worst = { score, sample: i + 1, ...frame };
        if ((frame.black || frame.transparent) && frame.dataURL && out) {
          const filename = `${name}-${tier}-pass${pass}-sample${String(i + 1).padStart(2, "0")}.png`;
          const path = join(out, filename);
          writeFileSync(path, Buffer.from(frame.dataURL.slice(frame.dataURL.indexOf(",") + 1), "base64"));
          badFrameFiles.push(path);
          console.log(`BAD_FRAME ${path}`);
        }
      }
      const tierActive = active.buttonOn && active.mode === "play";
      const passed = blackFrames === 0 && transparentFrames === 0 && tierActive;
      check(passed,
        `${name} ${tier} pass ${pass}: ${blackFrames} black, ${transparentFrames} transparent of ${judgedFrames} frames (samples ${sampleRange.from}-${sampleRange.to} of ${samples}; ${tierActive ? "tier active" : "tier inactive"}; button on=${active.buttonOn}, mode=${active.mode}; worst frame ${worst?.sample ?? "n/a"} dark=${((worst?.darkRatio ?? 0) * 100).toFixed(2)}%, clear=${((worst?.clearRatio ?? 0) * 100).toFixed(2)}%)`);
      nextPass++;
    }
  } catch (error) {
    profileError = error;
    if (!selfTestDone) {
      check(false, `detector self-test unavailable: ${error.message}`);
      selfTestDone = true;
    }
    for (let i = nextPass; i < passes.length; i++) {
      const { tier, pass } = passes[i];
      check(false, `${name} ${tier} pass ${pass}: not completed (samples ${sampleRange.from}-${sampleRange.to} of ${samples}; ${error.message})`);
    }
  } finally {
    if (h) {
      const lost = await h.page.evaluate(() => Number(window.__ctxLost ?? 0)).catch(() => -1);
      check(lost === 0, `${name}: no WebGL context loss (${lost} events)`);
      check(h.errors.length === 0, `${name}: no page errors${h.errors.length ? ` (${JSON.stringify(h.errors)})` : ""}`);
      await h.browser.close().catch(() => {});
    } else {
      check(false, `${name}: no WebGL context loss check (browser did not start${profileError ? `: ${profileError.message}` : ""})`);
      check(false, `${name}: no page errors check (browser did not start${profileError ? `: ${profileError.message}` : ""})`);
    }
  }
}

for (const name of profiles) await runProfile(name);
console.log(`CHECKS ${checks} (${failures} FAIL)`);
console.log(`DURATION ${((Date.now() - started) / 1000).toFixed(1)}s`);
console.log(`BAD_FRAME_PNGS ${badFrameFiles.length ? badFrameFiles.join(", ") : "none"}`);
process.exit(failures ? 1 : 0);
