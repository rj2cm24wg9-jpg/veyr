import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "../../..");
const read = (p: string) => readFileSync(join(root, p), "utf8");

// LIGHTING-01 regression: the daylight stack (sun + hemisphere + sunset IBL +
// exposure + grade shadow lift + painted tint) used to clip sunlit surfaces to
// white and wash shadows grey. These bounds keep the whole stack inside one
// coherent budget without touching the night keys, so night stays dark.

test("lighting budget: daylight sun/hemi/exposure stay inside the LIGHTING-01 budget", () => {
  const src = read("src/game/Game.ts");
  const block = src.slice(src.indexOf("const TIME_KEYS"), src.indexOf("];", src.indexOf("const TIME_KEYS")));
  const rows = [...block.matchAll(/\{ h: ([\d.]+), el: [-\d.]+, sun: 0x[0-9a-f]+, si: ([\d.]+), hs: 0x[0-9a-f]+, hg: 0x[0-9a-f]+, hi: ([\d.]+), zen: 0x[0-9a-f]+, hor: 0x[0-9a-f]+, fog: 0x[0-9a-f]+, ex: ([\d.]+) \}/g)]
    .map((m) => ({ h: Number(m[1]), si: Number(m[2]), hi: Number(m[3]), ex: Number(m[4]) }));
  assert.equal(rows.length, 9, `expected 9 TIME_KEYS rows, got ${rows.length}`);
  for (const r of rows) {
    if (r.h >= 6.2 && r.h <= 19.4) {
      assert.ok(r.si <= 2.7, `daylight sun at h=${r.h} is ${r.si}, over the 2.7 budget`);
      assert.ok(r.hi <= 0.9, `daylight hemi at h=${r.h} is ${r.hi}, over the 0.9 budget`);
      assert.ok(r.ex <= 1.0, `daylight exposure at h=${r.h} is ${r.ex}, over 1.0`);
    } else {
      // night must stay dark: the fix rebalances day, it does not brighten night
      assert.ok(r.si <= 0.15, `night sun at h=${r.h} is ${r.si}`);
      assert.ok(r.hi <= 0.25, `night hemi at h=${r.h} is ${r.hi}`);
    }
  }
});

test("lighting budget: interiors never expose brighter than the overworld", () => {
  const src = read("src/game/Game.ts");
  assert.ok(!src.includes("exposure = 1.5"), "open-sky interior exposure 1.5 is back");
  assert.ok(!src.includes("exposure = court ? 1.15 : 1.32"), "interior exposure 1.15/1.32 is back");
  const indoor = (src.match(/exposure = 0\.95;/g) ?? []).length;
  assert.ok(indoor >= 2, `expected the two indoor branches at exposure 0.95, found ${indoor}`);
});

test("lighting budget: IBL, sky, grade lift and painted tint stay halved", () => {
  const ibl = Number(read("src/game/engine/ibl.ts").match(/IBL_DAY = ([\d.]+)/)?.[1]);
  assert.ok(ibl <= 0.2, `IBL environmentIntensity is ${ibl}, over 0.2`);
  const sky = Number(read("src/game/engine/sky.ts").match(/rayleigh\.value = THREE\.MathUtils\.lerp\(0\.035, ([\d.]+), 1 - night\)/)?.[1]);
  assert.ok(sky <= 1.2, `day rayleigh is ${sky}, over 1.2`);
  const post = read("src/game/engine/post.ts");
  const lift = Number(post.match(/col \* sh \* ([\d.]+)/)?.[1]);
  assert.ok(lift <= 0.25, `grade shadow lift is ${lift}, over 0.25`);
  const add = Number(post.match(/col \+= vec3\(([\d.]+), [\d.]+, [\d.]+\) \* sh \* sh/)?.[1]);
  assert.ok(add <= 0.03, `grade shadow additive is ${add}, over 0.03`);
  const kit = read("src/game/engine/kit.ts");
  assert.ok(kit.includes("mix(vec3(0.035, 0.024, 0.014)"), "painted hemisphere tint is not the halved LIGHTING-01 value");
  assert.ok(!kit.includes("mix(vec3(0.075, 0.05, 0.03)"), "painted hemisphere tint 0.075 is back");
});

test("lighting: image-based light follows the sun down outdoors, holds indoors", async () => {
  const { iblIntensity, IBL_DAY, IBL_NIGHT_SHARE } = await import("./ibl.ts");
  const src = read("src/game/engine/ibl.ts");
  assert.ok(src.includes("environmentIntensity = IBL_DAY"), "install value is not IBL_DAY");
  assert.equal(iblIntensity(1, false), IBL_DAY);
  assert.ok(Math.abs(iblIntensity(0, false) - IBL_DAY * IBL_NIGHT_SHARE) < 1e-9);
  assert.ok(iblIntensity(0.4, false) > iblIntensity(0.2, false), "not monotonic with daylight");
  assert.equal(iblIntensity(0.5, false), IBL_DAY, "dims before the sun is down (dayK 0.5 is 3 degrees up)");
  assert.equal(iblIntensity(0, true), IBL_DAY, "interiors should not follow the sky");
  assert.ok(Math.abs(iblIntensity(NaN, false) - IBL_DAY * IBL_NIGHT_SHARE) < 1e-9, "NaN daylight leaked NaN environment intensity");
  assert.ok(IBL_NIGHT_SHARE >= 0.2 && IBL_NIGHT_SHARE <= 0.4, "night share outside the hemisphere's own night ratio");
  assert.ok(read("src/game/Game.ts").includes("scene.environmentIntensity = iblIntensity(dayK"), "Game.ts no longer drives IBL from daylight");
});

test("lighting: the sky environment (Medium/High) re-renders only on a clock step, a new zone sky or new cloud", async () => {
  const { skyEnvStale, hoursApart, SKY_ENV_SIZE, SKY_ENV_STEP_H, SKY_ENV_STEADY_STEP_H, skyEnvStep } = await import("./ibl.ts");
  assert.ok(Math.abs(hoursApart(23.9, 0.1) - 0.2) < 1e-9);
  assert.equal(skyEnvStale(null, 12, "hearthfen|false|0"), true, "first use renders");
  const last = { hour: 12, key: "hearthfen|false|0" };
  assert.equal(skyEnvStale(last, 12 + SKY_ENV_STEP_H / 2, last.key), false, "half a step is not enough");
  assert.equal(skyEnvStale(last, 12 + SKY_ENV_STEP_H, last.key), true, "a full step re-renders");
  assert.equal(skyEnvStale(last, 12, "mire|false|0"), true, "another zone sky re-renders");
  assert.equal(skyEnvStale(last, 12, "hearthfen|false|3"), true, "new cloud cover re-renders");
  // the HDR's PMREM is 256 (1k equirect): a different size would change the cube-UV defines and recompile materials
  assert.equal(SKY_ENV_SIZE, 256);
  assert.equal(skyEnvStep(0.5), SKY_ENV_STEP_H, "dawn and dusk follow closely");
  assert.equal(skyEnvStep(1), SKY_ENV_STEADY_STEP_H);
  assert.equal(skyEnvStep(0), SKY_ENV_STEADY_STEP_H);
  const game = read("src/game/Game.ts");
  assert.ok(/quality !== "low" && !indoorNow && hdrMean\) \{\s*skyEnv \?\?= createSkyEnv/.test(game), "the sky environment must stay off Low and out of interiors");
  assert.ok(game.includes("skyEnv?.dispose();"), "the sky environment is not disposed");
  // after a clock jump the sun eases over about a second; capturing mid-ease held a half-moved sun (night sky at noon,
  // lit at the x6 cap) until the next step. The capture waits for the sun to settle.
  assert.match(game, /settled: sunGap < 0\.02 \}/, "the sky environment must wait for the eased sun to settle");
  assert.match(game, /iblIntensity\(dayK, false\) \* skyEnvGain\(hdrMean, liveSky\.meanLum\) \* skyEnvLift\(dayK\)/, "the level must follow the clock every frame, or dusk dims in steps");
  assert.ok(game.includes("envGround.copy(hemi.groundColor).multiplyScalar(litEased.hemiI)"), "a lightning flash must not be captured into the ground light");
  const ibl = readFileSync(new URL("./ibl.ts", import.meta.url), "utf8");
  assert.match(ibl, /!pending && settled && skyEnvStale\(/, "one capture at a time, and only under a settled sun");
  assert.doesNotMatch(ibl, /readRenderTargetPixels\(/, "a blocking read-back stalls the frame it lands on");
  // between captures the sky is turned so its sun stays over the game's
  assert.ok(game.includes("alignEnvironment(scene, sunDir, liveSky ? liveSky.sunAzimuth : HDR_SUN_AZIMUTH)"));
});

test("lighting: the sky environment keeps the HDR's overall level; only colour and direction change", async () => {
  const THREE = await import("three");
  const { equirectMeanLum, skyEnvGain, SKY_ENV_MAX_GAIN } = await import("./ibl.ts");
  // a flat 8x4 float equirect of luminance 2 averages to 2, whatever the row weights
  const data = new Float32Array(8 * 4 * 4);
  for (let i = 0; i < 32; i++) data.set([2, 2, 2, 1], i * 4);
  const flat = new THREE.DataTexture(data, 8, 4, THREE.RGBAFormat, THREE.FloatType);
  assert.ok(Math.abs(equirectMeanLum(flat) - 2) < 1e-6);
  // half-float data decodes the same way
  const half = new Uint16Array(8 * 4 * 4);
  for (let i = 0; i < 32; i++) half.set([THREE.DataUtils.toHalfFloat(2), THREE.DataUtils.toHalfFloat(2), THREE.DataUtils.toHalfFloat(2), THREE.DataUtils.toHalfFloat(1)], i * 4);
  assert.ok(Math.abs(equirectMeanLum(new THREE.DataTexture(half, 8, 4, THREE.RGBAFormat, THREE.HalfFloatType)) - 2) < 1e-3);
  assert.equal(skyEnvGain(0.6, 0.3), 2, "a sky half as bright as the HDR is doubled");
  assert.equal(skyEnvGain(0.6, 1.2), 0.5, "a brighter sky is turned down");
  assert.equal(skyEnvGain(0.6, 0.001), SKY_ENV_MAX_GAIN, "a near-black night sky is not amplified into grey");
  assert.equal(skyEnvGain(0, 0.3), 1);
  assert.equal(skyEnvGain(0.6, 0), 1);
  const { skyEnvLift, SKY_ENV_DAY_LIFT } = await import("./ibl.ts");
  assert.equal(skyEnvLift(0), 1, "nights keep the plain level match");
  assert.equal(skyEnvLift(0.5), SKY_ENV_DAY_LIFT, "full lift once the sun is 3 degrees up");
  assert.equal(skyEnvLift(1), SKY_ENV_DAY_LIFT);
  assert.ok(skyEnvLift(0.25) > 1 && skyEnvLift(0.25) < SKY_ENV_DAY_LIFT);
});

test("lighting: moonlight holds the night's level under the gain cap, and is gone by day", async () => {
  const THREE = await import("three");
  const { moonlight, SKY_ENV_MAX_GAIN } = await import("./ibl.ts");
  const c = moonlight(0, new THREE.Color());
  // over half the sphere, against the HDR's measured mean of 0.84
  const mean = (0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b) / 2;
  assert.ok(mean * SKY_ENV_MAX_GAIN > 0.75, "a near-black sky would leave the unlit ground unreadable");
  assert.ok(c.b > c.r && c.r > c.g, "cool violet, not grey or green");
  assert.deepEqual(moonlight(1, new THREE.Color()).toArray(), [0, 0, 0]);
});

test("lighting: a night slept is over when the eyes open", () => {
  const game = read("src/game/Game.ts");
  const cut = game.slice(game.indexOf("function cutClock("), game.indexOf("function restAtShrine("));
  assert.match(cut, /if \(fade < 1\) return;/, "in view the light must ease, not jump");
  assert.match(cut, /if \(fadeHold === 0\) fadeHold = 1;/, "the wait for the hour and the wait for its sky must not add up");
  const zone = game.slice(game.indexOf("  function setZone(z: ZoneId) {"), game.indexOf("  const chapterShut ="));
  assert.match(zone, /cutClock\(\);[^\n]*\n  \}/, "a land reached through the black must be lit as itself at first sight");
  assert.match(zone, /\n    lightCut = true;/, "a waystone's jump has no black: the light must cut with the picture");
  assert.match(game, /if \(asked > sleptSeq\) \{\s*let dh = h\.hour - hour;/, "a clock asked for before the eyes opened must not bring the night back");
  assert.match(game, /cutClock\(r\.hour\);\s*o\.day = r\.day;\s*sleptSeq = \+\+clockSeq;/, "the realm's answer to a rest dates the clock");
  assert.match(game, /if \(fadeHold <= 0\) fadeHold = -1;/, "a wait that ran out must not be started again under the same black");
  assert.match(game, /act: \(\) => !\(fade > 0 \|\| fadeTarget\) && fadeThen\(/, "a second tap while the eyes are shut must not sleep twice");
  assert.match(game, /lantern\.intensity\) \* \(cutNow \? 1/, "the hand lantern must be lit, or out, at first sight");
  assert.match(game, /if \(online !== o \|\| ask !== restAsk\) return;\s*cutClock\(r\.hour\);/, "the realm's answer to a rest must cut the light");
  assert.match(game, /\.finally\(\(\) => \{\s*if \(ask === restAsk\) clockAsked = false;/, "a failed rest must not hold the black, nor an older one release it");
  assert.match(game, /fade === 1 && !fadeCb && fadeHold > 0 && \(clockAsked \|\| lightCut \|\| \(!ZONES\[P\.zone\]\.indoor && skyEnv\?\.waiting\)\)/, "the black holds for the hour and its sky, for a bounded time, and never over another transition");
  for (const part of ["fog.color.lerp(fogC, lightCut ? 1", "(density - fog.density) * (lightCut ? 1", "renderer.toneMappingExposure) * (lightCut ? 1", "if (lightCut) post.settleGrade();", "|| lightCut || BENCH"])
    assert.ok(game.includes(part), `the wake cut leaves something easing: ${part}`);
});
