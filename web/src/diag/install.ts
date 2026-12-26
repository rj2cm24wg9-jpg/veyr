// Starts the error record, and opens it: hold View + Menu on a controller for two seconds, or add ?report=1 to the
// address. It reads the controller itself and changes nothing in the game's own input (web/src/input).
import { createLog, describe, NO_STORAGE, type Log } from "./log";
import { gather, reportText, type Facts } from "./report";
import type { Panel } from "./panel";

const VIEW = 8, MENU = 9, A = 0, B = 1, UP = 12, DOWN = 13;
export const HOLD_MS = 2000;

let log: Log | null = null;
let panel: Panel | null = null;
let opening = false;
let stopped = false;

/** Recorded by the React root for errors that leave the screen blank (main.tsx). */
export function crashed(error: unknown) {
  log?.add("crash", error);
  stopped = true;
  panel?.close();
  panel = null;
  void open();
}
export const caught = (error: unknown) => log?.add("react", error);

function gpu() {
  try {
    const gl = document.createElement("canvas").getContext("webgl2");
    if (!gl) return "no WebGL2";
    const info = gl.getExtension("WEBGL_debug_renderer_info");
    const name = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
    const size = gl.getParameter(gl.MAX_TEXTURE_SIZE);
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    return `${name} (textures to ${size})`;
  } catch {
    return "unknown";
  }
}

function pads(): Gamepad[] {
  try {
    return [...(navigator.getGamepads?.() ?? [])].filter((p): p is Gamepad => !!p && p.connected);
  } catch {
    return [];
  }
}

const get = (k: string) => {
  try {
    return localStorage.getItem(k);
  } catch {
    return "storage off";
  }
};

function facts(): Facts {
  const shell = (window as { __veyrXbox?: { shell: string; model: string } }).__veyrXbox;
  // the game's own readout, if the game is running; no names and no world code, which a photograph would give away
  const game = (window as { __veyr?: { state?: () => Record<string, unknown>; online?: () => { peers?: { live?: boolean }[] } | null } }).__veyr;
  let state: Record<string, unknown> = {};
  let online: string = "not in a world";
  try {
    state = game?.state?.() ?? {};
    const o = game?.online?.();
    if (o) online = `in a world, ${(o.peers ?? []).filter((p) => p.live).length} others live`;
  } catch {
    /* a stopped game cannot answer */
  }
  const memory = (performance as { memory?: { usedJSHeapSize: number; jsHeapSizeLimit: number } }).memory;
  // microphone and calls, without names
  const voice = (window as { __veyrVoice?: () => { test: string; on: boolean; mic: string; sound: string; people: { connected: boolean; trouble: boolean; broken: string; muted: boolean; blocked: boolean }[] } }).__veyrVoice?.();
  return {
    // first, so it is at the top of the screen and inside the code a tester scans
    "mic test": voice?.test ?? "no voice chat on this device",
    "mic support": "mediaDevices" in navigator && "getUserMedia" in navigator.mediaDevices ? "yes" : "no",
    voice: voice ? `${voice.on ? "on" : "off"}, mic ${voice.mic}, sound ${voice.sound}, ${voice.people.filter((p) => p.connected).length} calls, ${voice.people.filter((p) => p.trouble).length} unreachable${voice.people.some((p) => p.broken) ? ` (${voice.people.find((p) => p.broken)!.broken})` : ""}, ${voice.people.filter((p) => p.muted).length} muted, ${voice.people.filter((p) => p.blocked).length} blocked` : undefined,
    time: new Date().toISOString(),
    build: document.querySelector<HTMLScriptElement>('script[type="module"][src*="/assets/"]')?.src.split("/").pop(),
    shell: shell ? `${shell.shell} on ${shell.model}` : "browser",
    browser: navigator.userAgent,
    screen: `${innerWidth}x${innerHeight} at ${devicePixelRatio}, display ${screen.width}x${screen.height}`,
    gpu: gpu(),
    platform: get("veyrmarch.platform"),
    tv: get("veyrmarch.tv"),
    quality: get("veyrmarch.quality"),
    cores: navigator.hardwareConcurrency,
    "heap MB": memory ? `${Math.round(memory.usedJSHeapSize / 1048576)} of ${Math.round(memory.jsHeapSizeLimit / 1048576)}` : undefined,
    network: navigator.onLine ? "online" : "offline",
    controllers: pads().map((p) => `${p.id} [${p.mapping || "no mapping"}]`).join("; ") || "none",
    game: state.mode ? `${state.mode}, ${state.zone}, ${Math.round(Number(state.fps) * 10) / 10} fps` : "not started",
    online,
  };
}

async function open() {
  if (panel || opening || !log) return;
  opening = true;
  try {
    const { showPanel } = await import("./panel");
    // so that the length of this run is as of now, not the last quarter minute
    log.alive();
    panel = showPanel(reportText(log.read(), gather(facts)), { stopped, onClose: close });
  } catch (e) {
    log.add("diag", e);
  }
  opening = false;
}

function close() {
  if (stopped) return location.reload();
  panel?.close();
  panel = null;
}

export function installDiagnostics() {
  if (log) return;
  let storage: Storage | typeof NO_STORAGE;
  try {
    storage = localStorage;
  } catch {
    storage = NO_STORAGE;
  }
  const record = (log = createLog(storage));

  window.addEventListener("error", (e) => record.add("error", e.error ?? e.message));
  window.addEventListener("unhandledrejection", (e) => record.add("promise", e.reason));
  for (const level of ["error", "warn"] as const) {
    const real = console[level].bind(console);
    console[level] = (...args: unknown[]) => {
      real(...args);
      try {
        record.add(level, args.map((a) => (a instanceof Error ? `${a.name}: ${a.message}` : describe(a))).join(" "));
      } catch {
        /* a value that cannot be written down */
      }
    };
  }
  // these two do not bubble, so they are caught on the way down to the canvas
  window.addEventListener("webglcontextlost", () => record.add("graphics", "WebGL context lost"), true);
  window.addEventListener("webglcontextrestored", () => record.add("graphics", "WebGL context restored"), true);
  window.addEventListener("vite:preloadError", () => record.add("load", "a game file could not be fetched"));
  window.addEventListener("gamepadconnected", (e) => record.add("pad", `connected: ${e.gamepad?.id}`));
  window.addEventListener("gamepaddisconnected", (e) => record.add("pad", `gone: ${e.gamepad?.id}`));
  window.addEventListener("offline", () => record.add("network", "offline"));
  window.addEventListener("online", () => record.add("network", "online"));
  // The Xbox shell says "pagehide" when the console puts the app away, and nothing when it comes back: the frame
  // loop below notices that the page carried on.
  let putAway = 0;
  window.addEventListener("pagehide", () => {
    putAway = performance.now();
    record.ended(true);
  });
  window.addEventListener("pageshow", () => record.ended((putAway = 0) > 0));
  let last = 0;
  document.addEventListener("visibilitychange", () => {
    // frames stop while the page is out of sight: the gap on coming back is not a freeze
    last = 0;
    record.ended(document.hidden);
  });
  setInterval(() => !document.hidden && record.alive(), 15_000);

  let since = 0;
  let fired = false;
  let was: boolean[] = [];
  const frame = (t: number) => {
    requestAnimationFrame(frame);
    // a second without a frame, on screen, is something a player would call a freeze
    if (last && !putAway && !document.hidden && t - last > 1000) record.stall(t - last);
    last = t;
    if (putAway && !document.hidden && t - putAway > 5000) record.ended((putAway = 0) > 0);
    const all = pads();
    const down = (i: number) => all.some((p) => p.buttons[i]?.pressed);
    if (down(VIEW) && down(MENU)) {
      since ||= t;
      if (!fired && t - since >= HOLD_MS) {
        fired = true;
        if (panel) close();
        else void open();
      }
    } else {
      since = 0;
      fired = false;
    }
    const now = [down(A), down(B), down(UP), down(DOWN)];
    if (panel) {
      const [a, b, up, dn] = now.map((v, i) => v && !was[i]);
      if ((stopped && a) || (!stopped && b)) close();
      else if (up || dn) panel.scroll(up ? -5 : 5);
    }
    was = now;
  };
  requestAnimationFrame(frame);

  window.addEventListener("keydown", (e) => {
    if (panel && !stopped && e.code === "Escape") {
      e.stopImmediatePropagation();
      close();
    }
  }, true);
  if (new URLSearchParams(location.search).get("report") === "1") void open();
}
