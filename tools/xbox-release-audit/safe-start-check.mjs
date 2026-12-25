// Safe Startup gate, no build: loads a deployed or locally previewed game the way the Xbox shell does (the shell's own
// bridge.js and diag.js, a Series X name, 1920x1080) in headless Chromium, which draws on the processor, and asks whether
// a software renderer gets a small picture and whether Single Player reaches a world (the vitals panel on screen). It does not use
// ?bench=1, which would pin the preset. Database requests are blocked. Timings are reported and never judged:
// a headless browser says nothing about speed on a console.
//   node tools/xbox-release-audit/safe-start-check.mjs [url] [shell-commit]      PRESET=low for a control run
// Exit 0 PASS, 1 FAIL, 2 could not measure.
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

/** How long a world may take before the gate calls it stuck. Headless seconds, not console seconds. */
export const WORLD_LIMIT = 600;
/** The most Low draws on a television (PIXELS.low in web/src/input/platform.ts). Safe Startup must draw fewer. */
export const LOW_PIXELS = 1600 * 900;

export function judge(m) {
  if (m.challenged) return { verdict: "UNKNOWN", why: ["the host showed this automated browser a security check, not the game: test a local build instead"] };
  if (!m.menu) return { verdict: "UNKNOWN", why: ["the menu did not appear, so nothing else was measured"] };
  if (m.renderer !== "SOFTWARE") return { verdict: "UNKNOWN", why: [`the report box said ${m.renderer || "nothing"}, not SOFTWARE: this run does not test the software case`] };
  if (!(m.pixels > 0)) return { verdict: "UNKNOWN", why: ["no picture size was read"] };
  const why = [];
  if (m.pixels >= LOW_PIXELS) why.push(`draws ${m.pixels} pixels (${m.canvas}); Safe Startup needs fewer than ${LOW_PIXELS}`);
  if (!m.moved) why.push("the d-pad did not move the menu");
  if (!m.world) why.push(`no world within ${WORLD_LIMIT} s (got as far as: ${m.stage || "the menu"})`);
  else if (!(m.worldPixels > 0 && m.worldPixels < LOW_PIXELS)) why.push(`in the world it draws ${m.worldPixels} pixels (${m.worldCanvas}); needs fewer than ${LOW_PIXELS}`);
  return { verdict: why.length ? "FAIL" : "PASS", why };
}

/** Single Player, a new character if there is none, Play: until the vitals panel (only drawn in play) is on screen. Writes how far it got. */
async function enterWorld(page, out) {
  const click = (re) => page.evaluate((s) => {
    const r = new RegExp(s);
    const b = [...document.querySelectorAll("button")].find((x) => !x.disabled && x.offsetParent !== null && r.test(x.textContent.trim()));
    b?.click();
    return !!b;
  }, re);
  const from = Date.now(), seconds = () => Math.round((Date.now() - from) / 100) / 10;
  out.world = false;
  out.stage = "menu";
  await click("^Single Player");
  while (seconds() < WORLD_LIMIT) {
    const at = await page.evaluate(() => ({
      hud: !!document.querySelector(".vm-hud .vm-vitals"),
      creator: !!document.querySelector(".vm-creator:not(.vm-select) input"),
      select: !!document.querySelector(".vm-select"),
    }));
    if (at.hud) { out.world = true; out.stage = "world"; break; }
    if (at.creator) {
      out.stage = "new character";
      await page.fill(".vm-creator:not(.vm-select) input", "Gatecheck", { timeout: 5000 }).catch(() => {});
      await click("^(Create|Wake in Hearthfen)$");
    } else {
      if (at.select) out.stage = "character list";
      (await click("^(Continue|Play)$")) || (await click("^(New Character|New World|Create)"));
    }
    await page.waitForTimeout(3000);
  }
  out.worldSeconds = seconds();
  // ten seconds in: long enough for the picture to be resized and for the automatic step-down to act
  if (out.world) await page.waitForTimeout(10000);
  Object.assign(out, await page.evaluate(() => {
    const c = [...document.querySelectorAll("canvas")].sort((a, b) => b.width * b.height - a.width * a.height)[0];
    return {
      worldCanvas: c ? `${c.width}x${c.height}` : "", worldPixels: c ? c.width * c.height : 0,
      worldLayout: c ? `${c.clientWidth}x${c.clientHeight}` : "",
    };
  }));
}

async function measure(url, ref) {
  const { chromium } = createRequire(import.meta.url)("playwright");
  const script = (name) => execFileSync("git", ["show", `${ref}:xbox/Veyrmarch/Bridge/${name}`], { encoding: "utf8" })
    .replaceAll("%SHELL%", "0.0.0.0").replaceAll("%MODEL%", "Xbox Series X");
  const local = /^(localhost|127\.0\.0\.1)$/.test(new URL(url).hostname);
  const browser = await chromium.launch(process.env.HTTPS_PROXY && !local ? { proxy: { server: process.env.HTTPS_PROXY } } : {});
  try {
    const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
    await page.route(/supabase\.(co|in)/, (r) => r.abort());
    await page.addInitScript(() => {
      const heard = [];
      window.chrome = window.chrome || {};
      window.chrome.webview = { postMessage() {}, addEventListener: (_t, fn) => heard.push(fn) };
      window.__send = (data) => heard.forEach((fn) => fn({ data }));
    });
    // a control run: a stored choice made before the shell's script, which only fills in what is missing
    if (process.env.PRESET) await page.addInitScript((q) => localStorage.setItem("veyrmarch.quality", q), process.env.PRESET);
    await page.addInitScript(script("bridge.js"));
    await page.addInitScript(script("diag.js"));
    const started = Date.now();
    const target = new URL(url);
    target.searchParams.set("platform", "xbox");
    await page.goto(target.href, { timeout: 120000 });
    // what the shell's script has set before the game had a chance to change it
    const qualityAtStart = await page.evaluate(() => localStorage.getItem("veyrmarch.quality"));
    const menu = await page.getByRole("button", { name: /single player/i }).first().waitFor({ timeout: 360000 }).then(() => true, () => false);
    const out = { menu, qualityAtStart, menuSeconds: Math.round((Date.now() - started) / 100) / 10 };
    out.challenged = !menu && (await page.evaluate(() => /Vercel Security Checkpoint/i.test(document.body.innerText)).catch(() => false));
    if (!menu) return out;
    const pad = (b) => page.evaluate((b) => window.__send({ t: "pad", v: 1, i: 0, on: true, b, l: 0, r: 0, lx: 0, ly: 0, rx: 0, ry: 0 }), b);
    const focused = () => page.evaluate(() => document.activeElement?.outerHTML.slice(0, 120) ?? "");
    await pad(0);
    const before = await focused(), pressed = Date.now();
    // d-pad down, held until the menu answers
    await pad(128);
    out.moved = await page.waitForFunction((b) => (document.activeElement?.outerHTML.slice(0, 120) ?? "") !== b, before, { timeout: 15000 }).then(() => true, () => false);
    out.pressMs = Date.now() - pressed;
    await pad(0);
    await page.evaluate(() => window.__send({ t: "diag", v: 1, show: true }));
    await page.waitForTimeout(3000);
    Object.assign(out, await page.evaluate(() => {
      const c = [...document.querySelectorAll("canvas")].sort((a, b) => b.width * b.height - a.width * a.height)[0];
      const first = document.querySelector("#veyr-diag div")?.textContent ?? "";
      return {
        renderer: first.split(":")[0], canvas: c ? `${c.width}x${c.height}` : "", pixels: c ? c.width * c.height : 0,
        layout: c ? `${c.clientWidth}x${c.clientHeight}` : "",
        storedQuality: localStorage.getItem("veyrmarch.quality"),
      };
    }));
    await page.evaluate(() => window.__send({ t: "diag", v: 1, show: false }));
    await enterWorld(page, out);
    if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT, timeout: 120000 }).catch(() => {});
    return out;
  } finally {
    await browser.close();
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const url = process.argv[2] ?? "https://veyrmarch.vercel.app/";
  const ref = process.argv[3] ?? "8165b2c2";
  const m = await measure(url, ref).catch((e) => ({ error: String(e.message).split("\n")[0] }));
  const { verdict, why } = judge(m);
  console.log(`${url}  shell scripts from ${ref}`);
  console.log(JSON.stringify(m));
  for (const w of why) console.log(`- ${w}`);
  console.log(`VERDICT: ${verdict}`);
  process.exit(verdict === "PASS" ? 0 : verdict === "FAIL" ? 1 : 2);
}
