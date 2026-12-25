// Is the host serving a newer build than the one running? A console or an installed app can stay open for days, so the
// page asks again when it comes back and now and then. Nothing here reloads: the player chooses (UpdateNotice).

export const EVERY_MS = 15 * 60_000;

export type ReleaseEnv = {
  /** the build id written into this page at build time; null in development, where nothing is watched */
  running: string | null;
  get: (url: string, init: RequestInit) => Promise<{ ok: boolean; json: () => Promise<unknown> }>;
  page: { visibilityState: string; addEventListener: (t: string, f: () => void) => void; removeEventListener: (t: string, f: () => void) => void };
  every: (f: () => void, ms: number) => () => void;
};

export async function servedBuild(get: ReleaseEnv["get"]): Promise<string | null> {
  try {
    const res = await get("/version.json", { cache: "no-store" });
    const build = res.ok ? ((await res.json()) as { build?: unknown })?.build : null;
    return typeof build === "string" && build ? build : null;
  } catch {
    return null; // offline: ask again later
  }
}

/** Calls `newer` once, when the host's build differs from the running one. Returns the way to stop. */
export function watchRelease(env: ReleaseEnv, newer: () => void): () => void {
  if (!env.running) return () => {};
  let done = false;
  const ask = async () => {
    if (done || env.page.visibilityState !== "visible") return;
    const served = await servedBuild(env.get);
    if (done || !served || served === env.running) return;
    stop();
    newer();
  };
  const onShow = () => void ask();
  env.page.addEventListener("visibilitychange", onShow);
  const stopTimer = env.every(onShow, EVERY_MS);
  const stop = () => {
    done = true;
    env.page.removeEventListener("visibilitychange", onShow);
    stopTimer();
  };
  void ask();
  return stop;
}

export const browserEnv = (): ReleaseEnv => ({
  running: document.querySelector<HTMLMetaElement>('meta[name="veyr-build"]')?.content || null,
  get: (url, init) => fetch(url, init),
  page: document,
  every: (f, ms) => {
    const id = setInterval(f, ms);
    return () => clearInterval(id);
  },
});
