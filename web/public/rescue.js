// Emergency diagnostics and recovery. A plain script that runs before the game's own code, so that it still answers when
// the game is slow, stuck or never starts. Open it: hold LB + RB + View on a controller for two seconds, or add ?rescue=1.
// Not View + Menu, which the multiplayer panel (src/diag) takes, nor both sticks, which the Xbox shell takes.
// It never deletes a save or a sign-in: it clears downloaded files and graphics choices, nothing else.
(function () {
  "use strict";
  if (window.__veyrRescue) return;

  var GFX = ["veyrmarch.quality", "veyrmarch.preset", "veyrmarch.gfx"];
  var NOTE = "veyrmarch.rescue";
  var HOLD = 2000, STUCK = 90000;
  var LB = 4, RB = 5, VIEW = 8, MENU = 9, A = 0, B = 1, UP = 12, DOWN = 13;
  var NAMES = ["A", "B", "X", "Y", "LB", "RB", "LT", "RT", "View", "Menu", "L3", "R3", "Up", "Down", "Left", "Right", "Guide"];

  var born = Date.now();
  var stage = "page opened", stageAt = born, stages = ["0s page opened"];
  var errors = [], failed = [], pending = [], frames = [];
  var loaded = 0, bytes = 0, blocked = 0, auth = "not asked yet", authOrigin = "";
  var store = null;
  try { store = window.localStorage; } catch (e) { /* storage off */ }
  var get = function (k) { try { return store.getItem(k); } catch (e) { return null; } };
  var set = function (k, v) { try { store.setItem(k, v); } catch (e) { /* storage off */ } };
  var drop = function (k) { try { store.removeItem(k); } catch (e) { /* storage off */ } };

  var before = null;
  try { before = JSON.parse(get(NOTE) || "null"); } catch (e) { /* unreadable */ }

  // an address without its query or fragment, where keys and sign-in codes travel
  function clean(u) {
    try {
      var url = new URL(String(u), location.href);
      return (url.origin === location.origin ? "" : url.host) + url.pathname.slice(0, 90);
    } catch (e) { return "?"; }
  }
  // nothing that looks like a token is kept
  function scrub(t) {
    return String(t).replace(/[?#]\S+/g, "").replace(/eyJ[\w.-]{10,}|[A-Za-z0-9_-]{32,}/g, "[hidden]").slice(0, 160);
  }
  function keep(list, line) {
    list.push(Math.round((Date.now() - born) / 1000) + "s " + line);
    if (list.length > 8) list.shift();
  }
  function note(kind, what) { keep(errors, kind + ": " + scrub(what && what.message ? what.name + ": " + what.message : what)); }

  function move(next) {
    if (next === stage) return;
    stage = next;
    stageAt = Date.now();
    stages.push(Math.round((stageAt - born) / 1000) + "s " + next);
    if (stages.length > 12) stages.splice(1, 1);
    // kept so that a run which froze can be read after the restart
    set(NOTE, JSON.stringify({ stage: stage, after: Math.round((stageAt - born) / 1000) }));
  }

  // where the game has got to, read from the page so that none of the game's code has to help
  function look() {
    var q = function (s) { return document.querySelector(s); };
    var mode = "";
    try { mode = window.__veyr.state().mode; } catch (e) { /* not running yet */ }
    var wait = q(".vm-wait");
    if (q(".vm-error")) return "graphics could not start";
    if (wait) return "waiting: " + wait.textContent.slice(0, 50);
    if (mode === "play") return "in the world";
    if (q(".vm-loading-copy")) return "loading the world";
    if (q(".vm-title .vm-menu")) return "main menu";
    if (mode === "select" || mode === "create") return "choosing a character";
    if (mode && mode !== "loading") return "in a menu";
    if (q(".vm-root")) return "game code running";
    return "downloading the game";
  }

  window.addEventListener("error", function (e) {
    var el = e.target;
    if (el && el !== window && (el.src || el.href)) keep(failed, clean(el.src || el.href) + " did not load");
    else note("error", e.error || e.message);
  }, true);
  window.addEventListener("unhandledrejection", function (e) { note("promise", e.reason); });
  window.addEventListener("webglcontextlost", function () { note("graphics", "WebGL context lost"); }, true);
  if (window.console && console.error) {
    var was = console.error;
    console.error = function () {
      try { note("console", Array.prototype.map.call(arguments, function (a) { return a && a.message ? a.message : String(a); }).join(" ")); } catch (e) { /* unwritable */ }
      return was.apply(console, arguments);
    };
  }

  var realFetch = window.fetch;
  if (realFetch) window.fetch = function (input, init) {
    var url = typeof input === "string" ? input : (input && (input.url || input.href)) || "";
    var p = { url: clean(url), at: Date.now() };
    var isAuth = /\/auth\/v1\//.test(url);
    if (isAuth) { try { authOrigin = new URL(url, location.href).origin; } catch (e) { /* relative */ } }
    pending.push(p);
    var done = function () { var i = pending.indexOf(p); if (i >= 0) pending.splice(i, 1); };
    return realFetch.apply(this, arguments).then(function (r) {
      done();
      if (isAuth) auth = "answered " + r.status;
      if (!r.ok) keep(failed, p.url + " answered " + r.status);
      return r;
    }, function (e) {
      done();
      if (isAuth) auth = "no answer";
      keep(failed, p.url + " failed: " + scrub(e && e.message));
      throw e;
    });
  };

  function watch(type, fn) {
    try { new PerformanceObserver(function (list) { list.getEntries().forEach(fn); }).observe({ type: type, buffered: true }); } catch (e) { /* not offered */ }
  }
  watch("resource", function (r) { loaded++; bytes += r.encodedBodySize || r.transferSize || 0; });
  watch("longtask", function (t) { blocked += t.duration; });

  // the controller as the game sees it (the Xbox shell has already put its own in place). While the screen is up, and
  // until every button is let go afterwards, the game is shown a controller nobody is touching: not a missing one.
  var pads = navigator.getGamepads ? navigator.getGamepads.bind(navigator) : function () { return []; };
  var open = false, muted = false, box = null, chosen = 0, message = "";
  try {
    Object.defineProperty(navigator, "getGamepads", { configurable: true, value: function () { return muted ? Array.prototype.map.call(pads(), idle) : pads(); } });
  } catch (e) { /* the game keeps its controller while the screen is up */ }
  function idle(p) {
    return p && {
      id: p.id, index: p.index, connected: p.connected, mapping: p.mapping, timestamp: p.timestamp, vibrationActuator: p.vibrationActuator,
      axes: Array.prototype.map.call(p.axes, function () { return 0; }),
      buttons: Array.prototype.map.call(p.buttons, function () { return { pressed: false, touched: false, value: 0 }; }),
    };
  }
  function connected() {
    try { return Array.prototype.filter.call(pads(), function (p) { return p && p.connected; }); } catch (e) { return []; }
  }

  var gpuName = null;
  function gpu() {
    if (gpuName !== null) return gpuName;
    try {
      var gl = document.createElement("canvas").getContext("webgl2");
      if (!gl) return (gpuName = "NO WEBGL2");
      var info = gl.getExtension("WEBGL_debug_renderer_info");
      gpuName = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
      var lose = gl.getExtension("WEBGL_lose_context");
      if (lose) lose.loseContext();
    } catch (e) { gpuName = "unknown"; }
    return gpuName;
  }

  function speed() {
    if (!frames.length) return { fps: 0, worst: 0 };
    var sum = 0, worst = 0;
    frames.forEach(function (f) { sum += f; if (f > worst) worst = f; });
    return { fps: Math.round(10000 / (sum / frames.length)) / 10, worst: Math.round(worst) };
  }

  function report() {
    var now = Date.now(), v = speed(), m = window.performance && performance.memory, shell = window.__veyrXbox;
    var code = document.querySelector('script[type="module"][src*="/assets/"]');
    var signedIn = false;
    try { for (var i = 0; i < store.length; i++) if (/^sb-.*-auth-token$/.test(store.key(i))) signedIn = true; } catch (e) { /* storage off */ }
    var lines = [
      "STAGE   " + stage + " for " + Math.round((now - stageAt) / 1000) + " s",
      "so far  " + stages.join(" > "),
      before ? "last run stopped at: " + before.stage + " (" + before.after + " s in)" : "last run: none recorded",
      "version " + (code ? code.getAttribute("src").split("/").pop() : "?") + (shell ? ", shell " + shell.shell + " on " + shell.model : ", browser"),
      "speed   " + v.fps + " frames a second, worst " + v.worst + " ms, blocked " + Math.round(blocked / 1000) + " s in all",
      "chip    " + gpu(),
      "picture " + innerWidth + "x" + innerHeight + " at " + window.devicePixelRatio + ", quality " + (get("veyrmarch.quality") || "not chosen") + "/" + (get("veyrmarch.preset") || "-"),
      "memory  " + (m ? Math.round(m.usedJSHeapSize / 1048576) + " of " + Math.round(m.jsHeapSizeLimit / 1048576) + " MB" : "not said"),
      "files   " + loaded + " loaded, " + (bytes / 1048576).toFixed(1) + " MB, " + pending.length + " still waiting",
      "sign-in " + (signedIn ? "a sign-in is stored" : "none stored") + "; server " + auth,
      "pad     " + (connected().map(function (p) {
        var held = p.buttons.map(function (b, i) { return b.pressed ? NAMES[i] || i : ""; }).filter(Boolean).join(" ");
        return "connected" + (held ? ", holding " + held : "");
      }).join("; ") || "none seen"),
    ];
    pending.slice(0, 4).forEach(function (p) { lines.push("waiting " + Math.round((now - p.at) / 1000) + " s for " + p.url); });
    failed.forEach(function (f) { lines.push("failed  " + f); });
    errors.forEach(function (f) { lines.push("error   " + f); });
    return lines.join("\n");
  }

  function restart() { location.reload(); }
  function lowMode() { set("veyrmarch.quality", "low"); set("veyrmarch.preset", "low"); drop("veyrmarch.gfx"); }
  function resetGraphics() { GFX.forEach(drop); }
  // downloaded game files and the helper that serves them; saves are in other stores and are left alone
  function clearCache() {
    var jobs = [];
    if (window.caches) jobs.push(caches.keys().then(function (keys) { return Promise.all(keys.map(function (k) { return caches.delete(k); })); }));
    if (navigator.serviceWorker && navigator.serviceWorker.getRegistrations)
      jobs.push(navigator.serviceWorker.getRegistrations().then(function (all) { return Promise.all(all.map(function (r) { return r.unregister(); })); }));
    return Promise.all(jobs);
  }
  // asks the sign-in server again. The stored sign-in stays: removing it would lose an online character.
  function retrySignIn() {
    if (!authOrigin || !realFetch) return Promise.resolve("The game has not tried to sign in yet. Restarting.");
    return realFetch.call(window, authOrigin + "/auth/v1/health").then(
      function (r) { return "The sign-in server answered " + r.status + ". Restarting."; },
      function () { return "The sign-in server did not answer. Check the network. Restarting."; }
    );
  }
  function later() { setTimeout(restart, 1500); }
  var MENU_ITEMS = [
    ["Close", function () { close(); }],
    ["Restart loading", restart],
    ["Low graphics, then restart", function () { lowMode(); restart(); }],
    ["Reset graphics, then restart", function () { resetGraphics(); restart(); }],
    ["Clear downloaded files (saves stay), then restart", function () { message = "Clearing…"; clearCache().then(restart, restart); }],
    ["Try signing in again", function () { message = "Asking…"; retrySignIn().then(function (t) { message = t; draw(); later(); }); }],
  ];

  function el(tag, text, css) {
    var d = document.createElement(tag);
    d.textContent = text;
    d.style.cssText = css;
    return d;
  }
  function draw() {
    if (!open || !document.body) return;
    if (!box) {
      box = el("div", "", "position:fixed;inset:0;z-index:2147483647;background:#12100e;color:#e7dcc8;padding:5vh 5vw;overflow:auto;font:2.1vmin/1.45 Consolas,monospace");
      box.id = "veyr-rescue";
      document.body.appendChild(box);
    }
    box.textContent = "";
    box.appendChild(el("div", "VEYRMARCH help and diagnostics   (D-pad moves, A chooses, B closes)", "color:#d9a860;margin-bottom:1vh"));
    MENU_ITEMS.forEach(function (item, i) {
      var b = el("button", (i === chosen ? "▶ " : "   ") + item[0], "display:block;font:inherit;text-align:left;width:100%;padding:.4vh 1vw;border:0;cursor:pointer;color:inherit;background:" + (i === chosen ? "#4a3a22" : "transparent"));
      b.onclick = function () { chosen = i; item[1](); draw(); };
      box.appendChild(b);
    });
    if (message) box.appendChild(el("div", message, "color:#d9a860"));
    box.appendChild(el("pre", report(), "white-space:pre-wrap;font:inherit;margin:1.5vh 0 0"));
  }
  function show() { open = muted = true; message = ""; chosen = 0; draw(); }
  function close() {
    open = false;
    if (box) box.remove();
    box = null;
  }

  // one line in the corner while a console is loading or crawling, so a photograph says where it is
  var tag = null;
  function corner(text) {
    if (!text) { if (tag) tag.remove(); tag = null; return; }
    if (!document.body) return;
    if (!tag) {
      tag = el("div", "", "position:fixed;left:6vw;top:5vh;z-index:2147483646;pointer-events:none;background:rgba(14,11,9,.85);color:#e7dcc8;padding:.4em .8em;font:2vmin Consolas,monospace");
      document.body.appendChild(tag);
    }
    if (tag.textContent !== text) tag.textContent = text;
  }

  var console_ = /[?&]platform=xbox\b/.test(location.search);
  var offered = false;
  function tick() {
    move(look());
    if (open) { draw(); corner(""); return; }
    var age = Math.round((Date.now() - stageAt) / 1000), v = speed();
    var ready = stage === "main menu" || stage === "in the world" || stage === "choosing a character" || stage === "in a menu";
    var slow = v.fps > 0 && v.fps < 12;
    corner(console_ && ((!ready && age >= 8) || slow) ? stage + " · " + age + " s · " + v.fps + " fps · hold LB + RB + View for help" : "");
    if (console_ && !ready && !offered && Date.now() - stageAt > STUCK) { offered = true; show(); }
  }

  var last = 0, since = 0, fired = false, down = [];
  function frame(t) {
    requestAnimationFrame(frame);
    if (last && !document.hidden) { frames.push(t - last); if (frames.length > 30) frames.shift(); }
    last = t;
    var all = connected();
    var held = function (i) { return all.some(function (p) { return p.buttons[i] && p.buttons[i].pressed; }); };
    if (muted && !open && !all.some(function (p) { return p.buttons.some(function (b) { return b.pressed; }); })) muted = false;
    if (held(LB) && held(RB) && held(VIEW) && !held(MENU)) {
      since = since || t;
      if (!fired && t - since >= HOLD) { fired = true; if (open) close(); else show(); }
    } else { since = 0; fired = false; }
    var now = [held(A), held(B), held(UP), held(DOWN)];
    if (open) {
      var hit = now.map(function (v, i) { return v && !down[i]; });
      if (hit[1]) close();
      else if (hit[0]) { MENU_ITEMS[chosen][1](); draw(); }
      else if (hit[2] || hit[3]) { chosen = (chosen + (hit[2] ? MENU_ITEMS.length - 1 : 1)) % MENU_ITEMS.length; draw(); }
    }
    down = now;
  }

  window.__veyrRescue = { report: report, show: show, close: close, clean: clean, scrub: scrub, lowMode: lowMode, resetGraphics: resetGraphics, clearCache: clearCache };
  requestAnimationFrame(frame);
  setInterval(function () { try { tick(); } catch (e) { note("rescue", e); } }, 1000);
  if (/[?&]rescue=1\b/.test(location.search)) document.addEventListener("DOMContentLoaded", show);
})();
