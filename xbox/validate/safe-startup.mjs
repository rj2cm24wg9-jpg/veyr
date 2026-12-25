// Safe Startup: what a package above 0.1.6.0 must do before it is installed. The shell's two scripts are run in a
// stand-in page and judged by what they do. Only ever given scripts from the reviewed source, never from a download.
import vm from "node:vm";

export const SCALE_MOST = 0.85; // of the drawing's width and height: the game's own setting for the weakest console
export const SOFTWARE = "Google SwiftShader";
export const GPU = "ANGLE (AMD, Xbox Series X GPU, Direct3D11)";
const SLOW_DRAWING = [["SwiftShader", SOFTWARE], ["Windows' Basic Render Driver", "ANGLE (Microsoft, Microsoft Basic Render Driver, Direct3D11)"]];
/** What 0.1.6.0 left on the console: an update keeps it. */
const AFTER_016 = { "veyrmarch.platform": "xbox", "veyrmarch.quality": "high", "veyrmarch.tv": '{"console":"seriesx","margin":5,"cap":0}' };
const FIELDS = ["verdict", "renderer", "fps", "low", "worst", "drawn", "screen", "quality"];

/** A page as the shell's scripts see it at its start, with the two of them run in it. `renderer` null: no WebGL2. */
function page(scripts, renderer, stored = {}) {
  const store = new Map(Object.entries(stored)), sent = [], heard = [], events = [], frames = [];
  let now = 0;
  const gl = { RENDERER: 1, VENDOR: 2, VERSION: 3, MAX_TEXTURE_SIZE: 4, getExtension: () => null, getParameter: (e) => (e === 1 ? renderer : e === 4 ? 16384 : "") };
  const element = () => ({ style: {}, dataset: {}, append() {}, remove() {}, replaceChildren() {}, setAttribute() {}, getContext: () => (renderer === null ? null : gl) });
  const g = {
    localStorage: { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => void store.set(k, String(v)), removeItem: (k) => void store.delete(k) },
    navigator: { userAgent: "Edg/130.0", getGamepads: () => [] },
    document: { createElement: element, documentElement: { ...element(), dataset: { platform: "xbox" } }, readyState: "complete", querySelectorAll: () => [], addEventListener() {} },
    location: { pathname: "/", search: "?platform=xbox" }, innerWidth: 1920, innerHeight: 1080, devicePixelRatio: 1,
    performance: { now: () => now }, setTimeout: () => 1, clearTimeout() {},
    requestAnimationFrame: (f) => frames.push(f), cancelAnimationFrame() {},
    Event: class { constructor(type) { this.type = type; } },
    addEventListener() {}, dispatchEvent: (e) => void events.push(e.type),
    chrome: { webview: { postMessage: (m) => sent.push(m), addEventListener: (_, f) => heard.push(f) } },
  };
  g.window = g.top = g;
  vm.createContext(g);
  for (const s of scripts) vm.runInContext(s.replaceAll("%SHELL%", "0.1.7.0").replaceAll("%MODEL%", "Xbox Series X"), g, { timeout: 2000 });
  return {
    g, store, sent, events,
    tell: (data) => heard.forEach((f) => f({ data })),
    run(ms, step = 100) { for (const end = now + ms; now < end;) { now += step; frames.splice(0).forEach((f) => f(now)); } },
  };
}

const scaleOf = (store) => { try { return JSON.parse(store.get("veyrmarch.gfx") ?? "{}").scale; } catch { return undefined; } };

export function startupChecks(bridge, diag) {
  const results = [];
  const check = (name, fn) => {
    let note;
    try { note = fn(); } catch (e) { note = `the scripts did not run: ${e.message}`; }
    results.push({ name: `Safe Startup: ${name}`, ok: !note, note: note || "" });
  };
  const both = [bridge, diag];
  const slow = (judge) => () => [["first launch", {}], ["update over 0.1.6.0", AFTER_016]].flatMap(([when, stored]) =>
    [...SLOW_DRAWING, ["no WebGL2", null]].flatMap(([what, renderer]) => {
      const wrong = judge(page(both, renderer, stored).store);
      return wrong ? [`${when}, ${what}: ${wrong}`] : [];
    })).slice(0, 3).join("; ");
  check("software drawing starts on Low", slow((s) => (s.get("veyrmarch.quality") === "low" ? "" : `quality ${s.get("veyrmarch.quality") ?? "not set"}`)));
  check(`software drawing starts at ${SCALE_MOST} of the resolution or less`, slow((s) => (scaleOf(s) <= SCALE_MOST ? "" : `scale ${scaleOf(s) ?? "not set"}`)));
  check("a graphics chip keeps the player's own quality", () => {
    const q = page(both, GPU, AFTER_016).store.get("veyrmarch.quality");
    return q === "high" ? "" : `"high" became ${q}`;
  });
  check("renderer.json tells the graphics chip from software", () => [[GPU, "GPU"], [SOFTWARE, "SOFTWARE"], [null, "NO WEBGL2"]].flatMap(([renderer, want]) => {
    const p = page(both, renderer);
    p.tell({ t: "diag", v: 1, show: true });
    p.run(2500);
    const got = p.sent.filter((m) => m.t === "report").at(-1)?.report;
    return got?.verdict === want ? [] : [`${want} reported as ${got?.verdict ?? "nothing"}`];
  }).join("; "));
  check("renderer.json holds what is needed to judge a slow start", () => {
    const p = page(both, GPU, AFTER_016);
    p.tell({ t: "diag", v: 1, show: true });
    p.run(2500);
    const got = p.sent.filter((m) => m.t === "report").at(-1)?.report ?? {};
    const missing = FIELDS.filter((f) => got[f] === undefined || got[f] === "" && f === "quality");
    return missing.length ? `missing: ${missing.join(", ")}` : "";
  });
  check("the controller reaches the menu, on software drawing too", () => [GPU, SOFTWARE].flatMap((renderer) => {
    const p = page(both, renderer);
    const pad = (b) => p.tell({ t: "pad", v: 1, i: 0, on: true, b, l: 0, r: 0, lx: 0, ly: 0, rx: 0, ry: 0 });
    const down = (i) => p.g.navigator.getGamepads()[0]?.buttons[i]?.pressed === true;
    const wrong = [];
    for (const [name, flag, i] of [["A", 4, 0], ["B", 8, 1], ["up", 64, 12], ["down", 128, 13]]) {
      pad(flag);
      if (!down(i)) wrong.push(`${name} not pressed`);
      pad(0);
      if (down(i)) wrong.push(`${name} stuck`);
    }
    if (!p.events.includes("gamepadconnected")) wrong.push("no gamepadconnected");
    return wrong;
  }).join("; "));
  return results;
}
