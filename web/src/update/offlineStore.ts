// One download for the page's life, whatever screen is showing: the panel on the title screen only looks at it.
import { CACHE, download, isKept, type OfflineEnv, type Why } from "./offline.ts";
import { browserEnv } from "./release.ts";

export type Offline =
  | { phase: "none" }
  | { phase: "checking" }
  | { phase: "idle" }
  | { phase: "ready"; bytes: number }
  | { phase: "running"; done: number; total: number }
  | { phase: "stopped"; done: number; total: number }
  | { phase: "failed"; why: Why | "storage"; done: number; total: number; failed: number };

/** How often to look for the offline worker: with none even registered by then, the device will not keep the game. */
export const WORKER_WAIT_MS = 30_000;
let state: Offline = { phase: "none" };
let abort: AbortController | null = null;
let begun = false;
const listeners = new Set<() => void>();
const set = (s: Offline) => {
  state = s;
  listeners.forEach((f) => f());
};
export const offlineState = () => state;
export const onOffline = (f: () => void) => (listeners.add(f), () => void listeners.delete(f));

/** null where nothing can be kept: development, or a browser without a worker or a cache. */
async function env(): Promise<OfflineEnv | null> {
  const running = browserEnv().running;
  if (!running || !("serviceWorker" in navigator) || !("caches" in window)) return null;
  const sound = new Audio();
  return {
    running,
    get: (url, init) => fetch(url, init),
    cache: await caches.open(CACHE),
    opus: sound.canPlayType('audio/ogg; codecs="opus"') !== "",
    room: async () => {
      const e = await navigator.storage?.estimate?.().catch(() => undefined);
      return e?.quota ? e.quota - (e.usage ?? 0) : null;
    },
    digest: async (data) =>
      [...new Uint8Array(await crypto.subtle.digest("SHA-256", data))]
        .slice(0, 8)
        .map((b) => b.toString(16).padStart(2, "0"))
        .join(""),
  };
}

const refused = () => set({ phase: "failed", why: "storage", done: 0, total: 0, failed: 0 });

/** False when stopped, or when no worker comes: `ready` alone never settles if registration was refused.
    A worker still installing is waited for, however slow the connection. */
function workerReady(stop: AbortSignal): Promise<boolean> {
  return new Promise((resolve) => {
    const settle = (ok: boolean) => {
      clearTimeout(timer);
      stop.removeEventListener("abort", no);
      resolve(ok);
    };
    const no = () => settle(false);
    const look = () =>
      navigator.serviceWorker.getRegistration().then((found) => {
        if (stop.aborted) return;
        if (found) timer = setTimeout(look, WORKER_WAIT_MS);
        else no();
      }, no);
    let timer = setTimeout(look, WORKER_WAIT_MS);
    stop.addEventListener("abort", no);
    navigator.serviceWorker.ready.then(() => settle(true), no);
  });
}

export async function startDownload() {
  if (abort) return;
  const mine = (abort = new AbortController());
  try {
    const e = await env();
    if (!e) return;
    set({ phase: "running", done: 0, total: 0 });
    // ask the browser not to clear it when space runs short
    void navigator.storage?.persist?.().catch(() => {});
    // nothing opens offline until the worker is in place
    if (!(await workerReady(mine.signal))) {
      if (mine.signal.aborted) set({ phase: "stopped", done: 0, total: 0 });
      else refused();
      return;
    }
    const r = await download(e, (done, total) => set({ phase: "running", done, total }), mine.signal);
    if (r.ok) set({ phase: "ready", bytes: r.bytes });
    else if (r.why === "stopped") set({ phase: "stopped", done: r.done, total: r.total });
    else set({ phase: "failed", why: r.why, done: r.done, total: r.total, failed: r.failed.length });
  } catch {
    // the browser would not open its storage
    refused();
  } finally {
    abort = null;
  }
}

export function stopDownload() {
  abort?.abort();
}

/** The first look: already kept, or offer it. Never started unasked: 149 MB behind the menu slows a console's start. */
export async function beginOffline() {
  if (begun) return;
  begun = true;
  set({ phase: "checking" });
  try {
    const e = await env();
    if (!e) return set({ phase: "none" });
    const kept = await isKept(e);
    if (kept) return set({ phase: "ready", bytes: kept.bytes });
  } catch {
    return refused();
  }
  set({ phase: "idle" });
}
