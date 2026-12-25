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
export type Store = { now: Run; before: Run | null };

export const MAX_ENTRIES = 40;
export const MAX_MSG = 300;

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

export function parseStore(raw: string | null): Run | null {
  try {
    const run = (JSON.parse(raw ?? "null") as Store | null)?.now;
    if (!run || typeof run.started !== "number" || !Array.isArray(run.entries)) return null;
    return { ...newRun(run.started), ...run, entries: run.entries.slice(-MAX_ENTRIES) };
  } catch {
    return null;
  }
}

export type Log = {
  add: (kind: string, what: unknown) => void;
  stall: (ms: number) => void;
  alive: () => void;
  ended: (yes: boolean) => void;
  read: () => Store;
};

/** The run before this one is kept beside it, so a crash that reloaded the page can still be read. */
export function createLog(store: { getItem: (k: string) => string | null; setItem: (k: string, v: string) => void }, clock: () => number = Date.now, key = "veyrmarch.diag"): Log {
  let before: Run | null = null;
  try {
    before = parseStore(store.getItem(key));
  } catch {
    /* storage may be off: this run is still recorded in memory */
  }
  const now = newRun(clock());
  const save = () => {
    now.alive = clock();
    try {
      store.setItem(key, JSON.stringify({ now, before }));
    } catch {
      /* full or off: nothing to do, and the game must not be disturbed */
    }
  };
  save();
  return {
    add(kind, what) {
      const msg = redact(describe(what)).slice(0, MAX_MSG);
      const last = now.entries[now.entries.length - 1];
      // the same thing every frame is one entry with a count, not forty entries
      if (last && last.kind === kind && last.msg === msg) {
        last.n++;
        // written now and then only: a loop of errors must not write to storage every frame
        if (clock() - now.alive > 5000) save();
        return;
      }
      now.entries.push({ at: clock(), kind, msg, n: 1 });
      if (now.entries.length > MAX_ENTRIES) {
        now.entries.shift();
        now.dropped++;
      }
      save();
    },
    stall(ms) {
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
    read: () => ({ now, before }),
  };
}
