// What went wrong on this device, kept on this device. For the first tests on real hardware, where a console has no
// developer tools to read. Nothing is sent anywhere: the report is shown on screen (report.ts, panel.ts).

export type Entry = { at: number; kind: string; msg: string; n: number };
export type Run = {
  started: number;
  alive: number;
  /** the page was closed or put away; a run without this stopped while it was on screen */
  ended: boolean;
  entries: Entry[];
  /** entries dropped because the list was full */
  dropped: number;
  stalls: number;
  worstStall: number;
};
export type Store = {
  now: Run;
  before: Run | null;
  /** what could not be read of the run before, or "all" of it. Told to the report, never stored. */
  missing?: string[] | "all";
  /** the last try at writing this run down failed: it is only in memory. Told to the report, never stored. */
  unsaved?: boolean;
};

export const MAX_ENTRIES = 40;
export const MAX_MSG = 300;
/** how much of one thing logged is looked at at all: a whole file in an error must not hold up the game */
const MAX_READ = 4000;

/** One short line, safe to show. Cut at a space before redacting, so that no half of a secret is left to slip past. */
function tidy(text: string) {
  const read = text.length > MAX_READ ? `${text.slice(0, MAX_READ).replace(/\S*$/, "")}[long]` : text;
  return redact(read).replace(/\s+/g, " ").slice(0, MAX_MSG);
}

const newRun = (at: number): Run => ({ started: at, alive: at, ended: false, entries: [], dropped: 0, stalls: 0, worstStall: 0 });

/**
 * A report gets photographed and passed on, so anything that opens a character or a world, or says who or where the
 * player is, is taken out. `ip: false` is for the facts that hold version numbers, which look like addresses.
 */
export function redact(text: string, { ip = true } = {}): string {
  let out = text
    // a call's description, raw or written as JSON: addresses, ports and passwords all through it
    .replace(/\bv=0(?:\\r\\n|\r?\n)o=[\s\S]*/g, "[sdp]")
    .replace(/(https?:\/\/[^\s?#"']+)[?#][^\s"']*/g, "$1?[hidden]")
    .replace(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, "[email]")
    .replace(/\b(Bearer|Basic)\s+[\w.~+/=-]+/g, "$1 [hidden]")
    .replace(/VM1\.[0-9a-f.-]+/gi, "VM1.[key]")
    .replace(/eyJ[\w-]+\.[\w-]+\.[\w-]+/g, "[token]")
    .replace(/sb_(publishable|secret)_[\w-]+/g, "[apikey]")
    .replace(/\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi, "[id]")
    .replace(/\b[0-9a-f]{32,}\b/gi, "[hex]")
    .replace(/\b((?:join|key|apikey|api_key|token|access_token|refresh_token|secret|p_secret|password)=)[^&#\s"']+/gi, "$1[hidden]")
    .replace(/(["'](?:p_secret|secret|apikey|access_token|refresh_token|token|password|p_code|join_code|join)["']\s*:\s*["'])[^"']*/gi, "$1[hidden]");
  if (ip)
    out = out
      .replace(/(?<![\d.])(?:(?:25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(?:25[0-5]|2[0-4]\d|1?\d?\d)(?![\d.]*\d)/g, "[ip]")
      // written out in full, or shortened with "::"; a time of day has too few parts to match
      .replace(/(?<![\w:])(?:[0-9a-f]{1,4}:){4,7}[0-9a-f]{1,4}(?![\w:])/gi, "[ip]")
      .replace(/(?<![\w:])(?=[0-9a-f:]*[0-9a-f])(?:[0-9a-f]{1,4}(?::[0-9a-f]{1,4}){0,6})?::(?:[0-9a-f]{1,4}(?::[0-9a-f]{1,4}){0,6})?(?![\w:])/gi, "[ip]");
  return out;
}

/** One line for whatever was thrown or logged. */
export function describe(x: unknown): string {
  if (x instanceof Error) {
    const where = x.stack?.split("\n").find((l) => /^\s*at |@/.test(l))?.trim() ?? "";
    return `${x.name}: ${x.message}${where ? ` | ${where.replace(/https?:\/\/[^/\s)]+/g, "")}` : ""}`;
  }
  if (typeof x !== "object" || x === null) return String(x);
  // never what an object holds: it may be a row from the save or a message from another player
  try {
    if (Array.isArray(x)) return `[list of ${x.length}]`;
    const { name, message, code, status } = x as { name?: unknown; message?: unknown; code?: unknown; status?: unknown };
    const plain = (v: unknown) => typeof v === "string" || typeof v === "number";
    const said = [plain(name) && name, plain(message) && message, plain(code) && `code ${code}`, plain(status) && `status ${status}`].filter(Boolean);
    return said.length ? said.join(" ") : `[object: ${Object.keys(x).slice(0, 8).join(", ")}]`;
  } catch {
    return "[object]";
  }
}

const finite = (v: unknown, or: number) => (typeof v === "number" && Number.isFinite(v) ? v : or);
const count = (v: unknown, or = 0) => Math.max(or, Math.floor(finite(v, or)));

/** The run that was stored, with a name for each part that is missing or spoiled: the report must not make those up. */
export function parseStore(raw: string | null): { run: Run | null; missing: string[] | "all" } {
  // nothing stored is a first launch, not damage
  if (raw === null) return { run: null, missing: [] };
  try {
    const run = (JSON.parse(raw) as Store | null)?.now;
    if (!run || !Number.isFinite(run.started)) return { run: null, missing: "all" };
    const missing: string[] = [];
    if (!(Number.isFinite(run.alive) && run.alive >= run.started)) missing.push("length");
    if (typeof run.ended !== "boolean") missing.push("ending");
    if (![run.dropped, run.stalls, run.worstStall].every((n) => Number.isFinite(n) && n >= 0)) missing.push("counts");
    const stored: unknown[] = Array.isArray(run.entries) ? run.entries : [];
    const sound = stored.filter((x): x is Entry => {
      const e = x as Entry | null;
      return Number.isFinite(e?.at) && typeof e?.kind === "string" && typeof e.msg === "string";
    });
    if (!Array.isArray(run.entries)) missing.push("entries");
    else if (sound.length < stored.length) missing.push(`${stored.length - sound.length} entries`);
    // held to the same limits as what is written now
    const entries = sound.slice(-MAX_ENTRIES).map((e) => ({ at: e.at, kind: e.kind.slice(0, 20), msg: tidy(e.msg), n: count(e.n, 1) }));
    return {
      run: { started: run.started, alive: Math.max(run.started, finite(run.alive, run.started)), ended: run.ended === true, entries, dropped: count(run.dropped), stalls: count(run.stalls), worstStall: count(run.worstStall) },
      missing,
    };
  } catch {
    return { run: null, missing: "all" };
  }
}

export type Log = {
  add: (kind: string, what: unknown) => void;
  stall: (ms: number) => void;
  alive: () => void;
  ended: (yes: boolean) => void;
  read: () => Store;
};

/** For a page that is refused storage: it fails, as the real one does, so that the report can say so. */
export const NO_STORAGE = {
  getItem: (_key: string): string | null => null,
  setItem(_key: string, _value: string) {
    throw new Error("storage is off");
  },
};

/** The date in ms, counted from when the page opened: setting the device's clock does not move it. */
const steady = () => Math.round(performance.timeOrigin + performance.now());

/** The run before this one is kept beside it, so a crash that reloaded the page can still be read. */
export function createLog(store: { getItem: (k: string) => string | null; setItem: (k: string, v: string) => void }, clock: () => number = steady, key = "veyrmarch.diag"): Log {
  let before: Run | null = null;
  let missing: Store["missing"] = [];
  try {
    ({ run: before, missing } = parseStore(store.getItem(key)));
  } catch {
    /* storage may be off: this run is still recorded in memory */
  }
  // The clock, never going back: a console that corrects its time would otherwise disorder the run and, for as long as
  // the correction was, stop repeats being written.
  let raw = -Infinity, ahead = 0, latest = 0;
  const time = () => {
    const t = clock();
    if (!Number.isFinite(t)) return latest;
    if (t < raw) ahead += raw - t;
    raw = t;
    return (latest = t + ahead);
  };
  const now = newRun(time());
  let unsaved = false;
  const save = () => {
    now.alive = time();
    // Storage full: the run before is only held for show (what is read back is `now`), so it goes first, then the
    // older entries of this run.
    for (const keep of [null, MAX_ENTRIES, 10, 1]) {
      const cut = keep === null ? 0 : Math.max(0, now.entries.length - keep);
      try {
        store.setItem(key, JSON.stringify(keep === null ? { now, before } : { now: { ...now, entries: now.entries.slice(cut), dropped: now.dropped + cut }, before: null }));
        unsaved = false;
        return;
      } catch {
        /* full or off: try with less, and the game must not be disturbed */
      }
    }
    unsaved = true;
  };
  save();
  return {
    add(kind, what) {
      const msg = tidy(describe(what));
      // the same thing again is one entry with a count, even with others in between: not forty entries
      const i = now.entries.findIndex((e) => e.kind === kind && e.msg === msg);
      if (i >= 0) {
        const same = now.entries[i];
        same.n++;
        // back to the newest end, with the time it came back
        if (i < now.entries.length - 1) {
          now.entries.splice(i, 1);
          same.at = time();
          now.entries.push(same);
        }
        // written now and then only: a loop of errors must not write to storage every frame
        if (time() - now.alive > 5000) save();
        return;
      }
      now.entries.push({ at: time(), kind, msg, n: 1 });
      if (now.entries.length > MAX_ENTRIES) {
        now.entries.shift();
        now.dropped++;
      }
      save();
    },
    stall(ms) {
      if (!(Number.isFinite(ms) && ms > 0)) return;
      now.stalls++;
      now.worstStall = Math.max(now.worstStall, Math.round(ms));
      // kept at once: a freeze is often what comes before the app is closed
      save();
    },
    alive: save,
    ended(yes) {
      now.ended = yes;
      save();
    },
    read: () => ({ now, before, missing, unsaved }),
  };
}
