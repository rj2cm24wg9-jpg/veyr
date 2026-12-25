// The console's controller, given to the page as an ordinary W3C "standard" gamepad. The shell runs this in the page
// before any of the game's own code, so the game's controller layer (web/src/input) works unchanged.
//
// Shell to page: { t: "pad", v: 1, i, on, b, l, r, lx, ly, rx, ry }  b: Windows.Gaming.Input.GamepadButtons flags;
//                                                                   triggers 0..1; sticks -1..1 with up positive
//                { t: "rest" }                                      every button up (the app lost the screen)
//                { t: "suspend" }                                   as "rest", and the page saves
// Page to shell: { t: "ready", v: 1 }   { t: "rumble", v: 1, i, strong, weak, ms }
(function (shell, model) {
  "use strict";
  const host = window.chrome && window.chrome.webview;
  if (!host || window.top !== window || window.__veyrXbox) return;
  window.__veyrXbox = Object.freeze({ shell, bridge: 1, model });

  // the shell knows which console this is, so it answers "How are you playing?" once; the player's own choice always wins
  try {
    const console_ = /Series X/i.test(model) ? "seriesx" : /Series S/i.test(model) ? "seriess" : /Xbox/i.test(model) ? "one" : "";
    const start = { seriesx: ["high", 0], seriess: ["medium", 0], one: ["low", 30] }[console_];
    if (start && localStorage.getItem("veyrmarch.platform") === null) {
      localStorage.setItem("veyrmarch.platform", "xbox");
      if (localStorage.getItem("veyrmarch.tv") === null) localStorage.setItem("veyrmarch.tv", JSON.stringify({ console: console_, margin: 5, cap: start[1] }));
      if (localStorage.getItem("veyrmarch.quality") === null) localStorage.setItem("veyrmarch.quality", start[0]);
    }
  } catch { /* no storage: the game asks as it does in a browser */ }

  // W3C order: A B X Y, LB RB, LT RT, View Menu, L3 R3, up down left right. Triggers (0) are read apart.
  const FLAGS = [4, 8, 16, 32, 1024, 2048, 0, 0, 2, 1, 4096, 8192, 64, 128, 256, 512];
  const clamp = (n, lo, hi) => (typeof n === "number" && Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : 0);
  const pads = [];
  const post = (m) => { try { host.postMessage(m); } catch { /* the shell is closing */ } };

  const make = (i) => ({
    id: "Xbox controller (Veyrmarch shell, STANDARD GAMEPAD)", index: i, connected: true, mapping: "standard", timestamp: 0,
    axes: [0, 0, 0, 0], buttons: FLAGS.map(() => ({ pressed: false, touched: false, value: 0 })),
    vibrationActuator: {
      type: "dual-rumble", effects: ["dual-rumble"],
      playEffect(_type, o = {}) {
        post({ t: "rumble", v: 1, i, strong: clamp(o.strongMagnitude, 0, 1), weak: clamp(o.weakMagnitude, 0, 1), ms: clamp(o.duration, 0, 2000) });
        return Promise.resolve("complete");
      },
      reset() { post({ t: "rumble", v: 1, i, strong: 0, weak: 0, ms: 0 }); return Promise.resolve("complete"); },
    },
  });
  // a new object each time it changes, as browsers do: whoever kept the last one still has what it said
  const put = (i, axes, values) => {
    pads[i] = { ...pads[i], axes, buttons: values.map((value) => ({ pressed: value > 0.12, touched: value > 0, value })), timestamp: performance.now() };
  };
  // The game reads the controller once a frame. A press that came and went between two reads is shown to the whole of the
  // next frame, or a slow frame would swallow it.
  // `missed` gathers for the next frame while `now` is given to every reader in this one.
  let missed = [], now = null;
  const read = [];
  const shown = () => {
    if (!now) { now = missed; missed = []; setTimeout(() => { now = null; }, 0); }
    return pads.map((p, i) => {
      if (!p) return null;
      read[i] = true;
      const m = now[i];
      return m ? { ...p, buttons: p.buttons.map((b, n) => (m[n] > b.value ? { pressed: m[n] > 0.12, touched: true, value: m[n] } : b)) } : p;
    });
  };
  const rest = () => { missed = []; now = null; pads.forEach((p, i) => p && put(i, [0, 0, 0, 0], FLAGS.map(() => 0))); };
  const tell = (name, gamepad) => { const e = new Event(name); Object.defineProperty(e, "gamepad", { value: gamepad }); window.dispatchEvent(e); };

  // Where the browser also sees the controller, two copies would press everything twice. One source only: the shell's,
  // unless the browser's is the only one that has ever moved.
  const native = navigator.getGamepads ? navigator.getGamepads.bind(navigator) : () => [];
  let source = "";
  const moved = (p) => p.buttons.some((b) => b.pressed || b.value > 0.5) || p.axes.some((a) => Math.abs(a) > 0.5);
  const list = () => {
    if (source !== "shell") {
      let seen = [];
      try { seen = [...native()].filter((p) => p && p.connected); } catch { /* refused by the host */ }
      if (source === "browser") return seen;
      if (!pads.some((p) => p && moved(p)) && seen.some(moved)) { source = "browser"; return seen; }
    }
    return shown();
  };
  Object.defineProperty(navigator, "getGamepads", { configurable: true, value: list });

  // Xbox can also type its buttons as keys (195 to 218): those would act a second time
  for (const type of ["keydown", "keyup"]) window.addEventListener(type, (e) => {
    if (e.keyCode >= 195 && e.keyCode <= 218) { e.preventDefault(); e.stopImmediatePropagation(); }
  }, true);

  host.addEventListener("message", (e) => {
    const m = e.data;
    if (!m || typeof m !== "object") return;
    if (m.t === "rest" || m.t === "suspend") {
      rest();
      if (m.t === "suspend") window.dispatchEvent(new Event("pagehide"));
      return;
    }
    if (m.t !== "pad" || m.v !== 1 || !Number.isInteger(m.i) || m.i < 0 || m.i > 7) return;
    const i = m.i;
    if (!m.on) {
      const gone = pads[i];
      if (!gone) return;
      pads[i] = null;
      tell("gamepaddisconnected", { ...gone, connected: false });
      return;
    }
    const fresh = !pads[i];
    if (fresh) pads[i] = make(i);
    const flags = clamp(m.b, 0, 0xffff);
    const values = FLAGS.map((f, n) => (n === 6 ? clamp(m.l, 0, 1) : n === 7 ? clamp(m.r, 0, 1) : flags & f ? 1 : 0));
    // Windows has up positive and the web has it negative: turned over here and nowhere else (0 - y keeps a still stick at 0, not -0)
    // what is about to be let go of without the game having seen it
    const was = pads[i].buttons;
    if (!read[i]) missed[i] = values.map((v, n) => Math.max(missed[i]?.[n] ?? 0, was[n].value));
    read[i] = false;
    put(i, [clamp(m.lx, -1, 1), 0 - clamp(m.ly, -1, 1), clamp(m.rx, -1, 1), 0 - clamp(m.ry, -1, 1)], values);
    if (!source && moved(pads[i])) source = "shell";
    if (fresh) tell("gamepadconnected", pads[i]);
  });
  post({ t: "ready", v: 1 });
})("%SHELL%", "%MODEL%");
