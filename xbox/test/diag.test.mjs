// The renderer report in a make-believe page.   node --test xbox/test/*.mjs
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { mock, test } from "node:test";
import vm from "node:vm";

const SOURCE = readFileSync(new URL("../Veyrmarch/Bridge/diag.js", import.meta.url), "utf8");
const XBOX = "ANGLE (AMD, AMD Radeon Graphics Direct3D11 vs_5_0 ps_5_0, D3D11)";

function page({ renderer = XBOX, webgl2 = true, framed = false } = {}) {
  const window = new EventTarget(), host = new EventTarget(), sent = [], root = [], frames = [];
  let contexts = 0, lost = 0;
  host.postMessage = (m) => sent.push(m);
  Object.assign(window, { chrome: { webview: host }, top: framed ? {} : window });
  const gl = {
    VERSION: 1, MAX_TEXTURE_SIZE: 2, getParameter: (e) => ({ 1: "WebGL 2.0", 2: 16384, 3: "Google Inc. (AMD)", 4: renderer })[e],
    getExtension: (n) => (n === "WEBGL_debug_renderer_info" ? { UNMASKED_VENDOR_WEBGL: 3, UNMASKED_RENDERER_WEBGL: 4 } : { loseContext: () => lost++ }),
  };
  const element = () => ({
    style: {}, kids: [], textContent: "", setAttribute() {}, append(k) { this.kids.push(k); }, replaceChildren() { this.kids = []; },
    remove() { root.splice(root.indexOf(this), 1); }, getContext: () => { contexts++; return webgl2 ? gl : null; },
  });
  const document = Object.assign(new EventTarget(), {
    readyState: "complete", createElement: element, querySelectorAll: () => [{ width: 64, height: 64 }, { width: 2560, height: 1440 }],
    documentElement: { dataset: { platform: "xbox" }, append: (e) => root.push(e) },
  });
  vm.runInNewContext(SOURCE.replace("%SHELL%", "0.1.7.0").replace("%MODEL%", "Xbox Series X"), {
    window, document, navigator: { userAgent: "x Edg/143.0.1.2" }, location: { pathname: "/", search: "?platform=xbox" }, innerWidth: 1920, innerHeight: 1080, devicePixelRatio: 1,
    requestAnimationFrame: (f) => frames.push(f), cancelAnimationFrame: () => { frames.length = 0; }, setTimeout: (...a) => setTimeout(...a), clearTimeout: (t) => clearTimeout(t),
  });
  const say = (data) => host.dispatchEvent(Object.assign(new Event("message"), { data }));
  let now = 1000;
  const run = (n, ms) => { while (n--) { now += ms; for (const f of frames.splice(0)) f(now); } };
  return { window, sent, root, frames, say, run, counts: () => [contexts, lost], reports: () => sent.filter((m) => m.t === "report").map((m) => m.report), text: () => root[0].kids.map((k) => k.textContent).join("\n") };
}
const both = { t: "pad", v: 1, i: 0, on: true, b: 4096 | 8192 };

test("hidden, it costs no frame callback and no WebGL context", () => {
  const p = page();
  assert.deepEqual([p.frames.length, p.root.length, p.sent.length, p.counts()], [0, 0, 0, [0, 0]]);
});

test("asked for, it names the renderer, counts frames and hands its context back", () => {
  const p = page();
  p.say({ t: "diag", v: 1, show: true });
  p.say({ t: "memory", v: 1, used: 300, limit: 1024 });
  p.run(200, 1000 / 60);
  const r = p.reports().at(-1);
  assert.deepEqual([r.verdict, r.renderer, r.drawn, r.platform, r.page, r.browser], ["GPU", XBOX, "2560x1440", "xbox", "/?platform=xbox", "Edg/143.0.1.2"]);
  assert.ok(Math.abs(r.fps - 60) < 0.2, String(r.fps));
  assert.deepEqual(p.counts(), [1, 1]);
  assert.match(p.text(), /GPU: drawn by the graphics chip/);
  assert.match(p.text(), /300 of 1024 MB +NOT RUNNING AS A GAME/);
});

test("a processor renderer, no WebGL2 and a hidden name are never called a GPU", () => {
  for (const [o, want] of [
    [{ renderer: "ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero)), SwiftShader driver)" }, "SOFTWARE"],
    [{ renderer: "ANGLE (Microsoft, Microsoft Basic Render Driver Direct3D11 vs_5_0 ps_5_0, D3D11)" }, "SOFTWARE"],
    [{ webgl2: false }, "NO WEBGL2"], [{ renderer: "WebKit WebGL" }, "UNKNOWN"], [{ renderer: "" }, "UNKNOWN"],
  ]) {
    const p = page(o);
    p.say({ t: "diag", v: 1, show: true }); p.run(3, 600);
    assert.equal(p.reports().at(-1).verdict, want);
  }
});

test("slow frames show, and time spent away from the app does not", () => {
  const p = page();
  p.say({ t: "diag", v: 1, show: true });
  p.run(100, 20); p.run(1, 60000); p.run(1, 200); p.run(60, 20);
  const r = p.reports().at(-1);
  assert.equal(r.worst, 200);
  assert.ok(r.fps > 45 && r.fps < 50, String(r.fps));
});

test("both sticks held in for a second and a half hide it and show it; a tap, or one stick, does not", () => {
  mock.timers.enable({ apis: ["setTimeout"] });
  try {
    const p = page(), said = () => p.sent.filter((m) => m.t === "diag").map((m) => m.on);
    p.say(both); mock.timers.tick(1000); p.say({ ...both, b: 4096 }); mock.timers.tick(2000);
    assert.deepEqual(said(), []);
    p.say(both); mock.timers.tick(800); p.say({ ...both, lx: 0.1 }); mock.timers.tick(800);
    assert.deepEqual(said(), [true]);
    mock.timers.tick(9000);
    assert.deepEqual(said(), [true], "once for each hold");
    p.say({ ...both, b: 0 }); p.say(both); mock.timers.tick(1600);
    assert.deepEqual([said(), p.root.length, p.frames.length], [[true, false], 0, 0]);
  } finally { mock.timers.reset(); }
});

test("nothing happens in a frame inside the page", () => assert.equal(page({ framed: true }).window.__veyrDiag, undefined));
