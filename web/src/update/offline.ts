// The whole game kept on the device, so that it plays with no network (Xbox). The list comes from /version.json
// (scripts/release-manifest.mjs); the files go into the worker's own cache (public/sw.js), each checked against its hash.

export const CACHE = "veyrmarch-v1";
/** A note, kept beside the files, that the set was once complete: readable with no network. */
const RECORD = "/offline-record";

export type Listed = Record<string, [bytes: number, hash: string]>;
export type Why = "network" | "space" | "newer" | "files";
export type Result =
  | { ok: true; bytes: number; files: number }
  | { ok: false; why: Why | "stopped"; done: number; total: number; failed: string[] };

export type OfflineEnv = {
  /** the build of the page that is running */
  running: string;
  get: (url: string, init: RequestInit) => Promise<Response>;
  cache: Pick<Cache, "match" | "put" | "keys">;
  /** which sound format the game will ask this device for */
  opus: boolean;
  /** bytes still free for the site; null when the browser will not say */
  room: () => Promise<number | null>;
  digest: (data: ArrayBuffer) => Promise<string>;
};

/** The listed files this device would ever ask for: one sound format, and no old-style fonts. */
export function wanted(list: Listed, opus: boolean): string[] {
  return Object.keys(list).filter((u) => {
    if (u.endsWith(".woff")) return false;
    const twin = u.endsWith(".m4a") ? u.slice(0, -4) + ".opus" : u.endsWith(".opus") ? u.slice(0, -5) + ".m4a" : null;
    return !twin || !(twin in list) || u.endsWith(opus ? ".opus" : ".m4a");
  });
}

/** Was the set complete for this build, and is every file of it still there? Needs no network. */
export async function isKept(env: Pick<OfflineEnv, "cache" | "running">): Promise<{ bytes: number; files: number } | null> {
  const note = (await (await env.cache.match(RECORD))?.json()) as { build: string; bytes: number; paths: string[] } | undefined;
  if (note?.build !== env.running) return null;
  const have = new Set((await env.cache.keys()).map((r) => new URL(r.url).pathname));
  return note.paths.every((p) => have.has(p)) && have.has("/") ? { bytes: note.bytes, files: note.paths.length } : null;
}

/** Fetches what is missing or out of date. Safe to run again: what is already right is not fetched twice. */
export async function download(env: OfflineEnv, progress: (done: number, total: number) => void, stop: AbortSignal): Promise<Result> {
  let done = 0;
  let total = 0;
  const failed: string[] = [];
  const no = (why: Why | "stopped"): Result => ({ ok: false, why: stop.aborted ? "stopped" : why, done, total, failed });
  const ask = (url: string) => env.get(url, { cache: "no-cache", headers: { "x-veyr-download": "1" }, signal: stop });
  try {
    const res = await ask("/version.json");
    if (!res.ok) return no("network");
    const { build, offline } = (await res.json()) as { build: string; offline: Listed };
    if (build !== env.running) return no("newer");
    const paths = wanted(offline, env.opus);
    total = paths.reduce((n, p) => n + offline[p][0], 0);

    const todo: string[] = [];
    // the size is known now: show it while the files already held are checked
    progress(0, total);
    for (const p of paths) {
      if (stop.aborted) return no("stopped");
      const hit = await env.cache.match(p, { ignoreVary: true });
      if (hit && (await env.digest(await hit.arrayBuffer())) === offline[p][1]) done += offline[p][0];
      else todo.push(p);
    }
    progress(done, total);
    const room = await env.room();
    if (room !== null && room < (total - done) * 1.1) return no("space");

    const fetchOne = async (p: string) => {
      const r = await ask(p);
      if (r.status !== 200) throw new Error(String(r.status));
      const body = await r.arrayBuffer();
      if ((await env.digest(body)) !== offline[p][1]) throw new Error("not the listed file");
      await env.cache.put(p, new Response(body, { headers: { "Content-Type": r.headers.get("Content-Type") ?? "" } }));
    };
    let next = 0;
    let full = false;
    let inARow = 0;
    let cut = false;
    const worker = async () => {
      // several in a row failing is the network, not the files: no sense asking for hundreds more
      while (next < todo.length && !stop.aborted && !full && inARow < 6) {
        const p = todo[next++];
        try {
          await fetchOne(p).catch(() => fetchOne(p));
          inARow = 0;
          done += offline[p][0];
          progress(done, total);
        } catch (e) {
          if ((e as Error)?.name === "QuotaExceededError") full = true;
          inARow++;
          // fetch and body reads reject with TypeError when the connection goes: that is not a bad file
          if (e instanceof TypeError) cut = true;
          failed.push(p);
        }
      }
    };
    await Promise.all([worker(), worker(), worker()]);
    if (stop.aborted) return no("stopped");
    if (full) return no("space");
    if (failed.length || next < todo.length) return no(cut || inARow >= 6 ? "network" : "files");

    // last, the page: it must be this build's, as the files are
    const page = await ask("/");
    const html = await page.text();
    if (page.status !== 200 || !html.includes(`content="${build}"`)) return no("newer");
    await env.cache.put("/", new Response(html, { headers: { "Content-Type": "text/html; charset=utf-8" } }));
    await env.cache.put(RECORD, new Response(JSON.stringify({ build, bytes: total, paths })));
    return { ok: true, bytes: total, files: paths.length };
  } catch (e) {
    return no((e as Error)?.name === "QuotaExceededError" ? "space" : "network");
  }
}
