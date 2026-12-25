// What is really drawing the game: the WebGL renderer's name and the frames it shows, over the running game.
// The shell shows this by itself on the first launch of each version; holding both sticks in for 1.5 s shows or hides it.
// Costs nothing while hidden: no frame callback and no WebGL context of its own.
//
// Shell to page: { t: "diag", v: 1, show }        and { t: "memory", v: 1, used, limit } in MB, while it is shown
// Page to shell: { t: "diag", v: 1, on }          it was shown or hidden
//                { t: "report", v: 1, report }    the numbers, once a second while shown; the shell keeps the last one
(function (shell, model) {
  "use strict";
  const host = window.chrome && window.chrome.webview;
  if (!host || window.top !== window || window.__veyrDiag) return;
  const post = (m) => { try { host.postMessage(m); } catch { /* the shell is closing */ } };

  // names of renderers that draw on the processor; on Windows "Basic Render" is WARP
  const SOFT = /swiftshader|llvmpipe|softpipe|basic render|\bwarp\b|software/i;
  /** GPU, SOFTWARE, NO WEBGL2, or UNKNOWN where the browser will not name the renderer: never a guess. */
  const judge = (webgl2, renderer) => (!webgl2 ? "NO WEBGL2" : SOFT.test(renderer) ? "SOFTWARE" : /direct3d|d3d1[12]|vulkan|opengl|metal|radeon|geforce|intel/i.test(renderer) ? "GPU" : "UNKNOWN");

  /** Asks a context made for the purpose and gives it straight back. */
  const probe = () => {
    let gl = null;
    try { gl = document.createElement("canvas").getContext("webgl2", { powerPreference: "high-performance" }); } catch { /* refused */ }
    if (!gl) return { webgl2: false, vendor: "", renderer: "", version: "", maxTexture: 0, verdict: judge(false, "") };
    const named = gl.getExtension("WEBGL_debug_renderer_info");
    const get = (e) => String(gl.getParameter(e) ?? "");
    const vendor = get(named ? named.UNMASKED_VENDOR_WEBGL : gl.VENDOR), renderer = get(named ? named.UNMASKED_RENDERER_WEBGL : gl.RENDERER);
    const out = { webgl2: true, vendor, renderer, version: get(gl.VERSION), maxTexture: Number(gl.getParameter(gl.MAX_TEXTURE_SIZE)), verdict: judge(true, renderer) };
    const lose = gl.getExtension("WEBGL_lose_context");
    if (lose) lose.loseContext();
    return out;
  };

  /** Frame times in ms, to frames a second over all of them, and the slowest one in a hundred. */
  const rate = (times) => {
    if (!times.length) return { fps: 0, low: 0, worst: 0 };
    const slow = [...times].sort((a, b) => b - a), n = Math.max(1, Math.ceil(times.length / 100));
    const mean = (l) => l.reduce((a, b) => a + b, 0) / l.length, one = (x) => Math.round(x * 10) / 10;
    return { fps: one(1000 / mean(times)), low: one(1000 / mean(slow.slice(0, n))), worst: one(slow[0]) };
  };

  // What went wrong in the page, from its very start. Never a player key, nor what follows ? or # in an address.
  const problems = [];
  const trouble = (x) => {
    const t = String((x && x.message) || x || "unknown").replace(/VM1\.[\w.-]+/gi, "(key)").replace(/(https?:\/\/[^\s?#]+)[?#]\S*/g, "$1").replace(/\s+/g, " ").slice(0, 140);
    if (problems.length < 5 && !problems.includes(t)) problems.push(t);
  };
  // caught on the way down: a file that fails to load, and a lost graphics context, do not come back up
  window.addEventListener("error", (e) => trouble(e.message || `could not load ${(e.target && (e.target.src || e.target.href)) || "a file"}`), true);
  window.addEventListener("unhandledrejection", (e) => trouble(e.reason));
  document.addEventListener("webglcontextlost", () => trouble("the graphics context was lost"), true);

  /** Where the game has got to: its mode and the heading on the screen. */
  const where = () => {
    if (!window.__veyr) return "the page, before the game";
    try {
      const mode = String(window.__veyr.state().mode), head = document.querySelector(".vm-panel-screen h2, .vm-creator h2");
      const title = ((head && head.textContent) || "").replace(/\s+/g, " ").trim().slice(0, 40);
      return title ? `${mode}, ${title}` : mode;
    } catch { return "the game does not answer"; }
  };
  const steps = [];

  let on = false, box = null, gpu = null, memory = null, frame = 0, last = 0, told = 0, times = [];
  const line = (text, css) => { const d = document.createElement("div"); d.textContent = text; d.style.cssText = css || ""; box.append(d); };
  const COLOUR = { GPU: "#9fc08a", SOFTWARE: "#e0785a", "NO WEBGL2": "#e0785a", UNKNOWN: "#d9a860" };
  const SAYS = { GPU: "drawn by the graphics chip", SOFTWARE: "drawn by the processor: too slow to play", "NO WEBGL2": "the game cannot draw", UNKNOWN: "the browser will not say" };

  const tell = (now) => {
    let game = null;
    for (const c of document.querySelectorAll("canvas")) if (!game || c.width * c.height > game.width * game.height) game = c;
    const recent = rate(times), step = where(), at = Math.round(now / 100) / 10;
    if (!steps.length || steps[steps.length - 1].step !== step) { steps.push({ step, at }); if (steps.length > 12) steps.shift(); }
    const report = {
      ...gpu, ...recent, frames: times.length, drawn: game ? `${game.width}x${game.height}` : "", screen: `${innerWidth}x${innerHeight}@${devicePixelRatio}`,
      model, shell, browser: (/Edg\/[\d.]+/.exec(navigator.userAgent) || [""])[0], platform: document.documentElement.dataset.platform || "", page: location.pathname + location.search,
      steps, problems,
    };
    post({ t: "report", v: 1, report });
    box.replaceChildren();
    line(`${gpu.verdict}: ${SAYS[gpu.verdict]}`, `font-weight:700;font-size:1.35em;color:${COLOUR[gpu.verdict]}`);
    line(`${recent.fps} frames a second   slowest 1%: ${recent.low}   worst frame: ${recent.worst} ms`, "font-weight:700");
    line(gpu.renderer || "no renderer name");
    line(`game drawn at ${report.drawn || "nothing yet"} on ${report.screen}   ${model}   ${report.browser}   shell ${shell}`);
    if (memory) line(`shell memory ${memory.used} of ${memory.limit} MB${memory.limit < 3072 ? "   NOT RUNNING AS A GAME" : ""}`);
    line(`step: ${step}   for ${Math.round(at - steps[steps.length - 1].at)} s`);
    for (const p of problems) line(`problem: ${p}`, "color:#e0785a");
    line("Hold both sticks in to hide or show this", "color:#a89c88");
  };

  const tick = (now) => {
    if (!on) return;
    // a gap this long is the app having been away, not a slow frame
    if (last && now - last < 5000) times.push(now - last);
    last = now;
    // the last ten seconds
    for (let sum = times.reduce((a, b) => a + b, 0); times.length > 1 && sum > 10000;) sum -= times.shift();
    if (now - told >= 1000) { told = now; tell(now); }
    frame = requestAnimationFrame(tick);
  };

  const show = (want) => {
    if (want === on) return;
    on = want;
    if (on) {
      gpu = gpu || probe();
      box = document.createElement("div");
      box.id = "veyr-diag";
      box.setAttribute("aria-hidden", "true");
      box.style.cssText = "position:fixed;top:5vh;left:50%;transform:translateX(-50%);max-width:88vw;box-sizing:border-box;z-index:2147483647;pointer-events:none;padding:.9em 1.3em;background:rgba(14,12,10,.88);border:1px solid #6b5636;color:#e7dcc8;font:max(16px,2vh)/1.5 system-ui,sans-serif;text-align:center;white-space:pre-wrap;overflow-wrap:anywhere";
      document.documentElement.append(box);
      times = []; last = 0; told = 0;
      frame = requestAnimationFrame(tick);
    } else {
      cancelAnimationFrame(frame);
      box.remove();
      box = null;
    }
    post({ t: "diag", v: 1, on });
  };
  /** The shell may ask before there is a page to draw on. */
  const ready = (fn) => (document.documentElement && document.readyState !== "loading" ? fn() : document.addEventListener("DOMContentLoaded", fn, { once: true }));

  const BOTH = 4096 | 8192;
  let held = 0;
  host.addEventListener("message", (e) => {
    const m = e.data;
    if (!m || typeof m !== "object") return;
    if (m.t === "diag" && m.v === 1) ready(() => show(m.show === true));
    else if (m.t === "memory" && m.v === 1) memory = { used: Number(m.used) || 0, limit: Number(m.limit) || 0 };
    else if (m.t === "pad" || m.t === "rest" || m.t === "suspend") {
      const both = m.t === "pad" && m.on === true && (m.b & BOTH) === BOTH;
      if (both && !held) held = setTimeout(() => ready(() => show(!on)), 1500);
      else if (!both && held) { clearTimeout(held); held = 0; }
    }
  });
  window.__veyrDiag = Object.freeze({ judge, rate });
})("%SHELL%", "%MODEL%");
