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

/** A report gets photographed and passed on, so anything that opens a character or a world is taken out. */
export function redact(text: string): string {
  return text
    .replace(/VM1\.[0-9a-f.-]+/gi, "VM1.[key]")
    .replace(/eyJ[\w-]+\.[\w-]+\.[\w-]+/g, "[token]")
    .replace(/sb_(publishable|secret)_[\w-]+/g, "[apikey]")
    .replace(/\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi, "[id]")
    .replace(/\b[0-9a-f]{32,}\b/gi, "[hex]")
    .replace(/\b((?:join|key|apikey|api_key|token|access_token|refresh_token|secret|p_secret|password)=)[^&#\s"']+/gi, "$1[hidden]")
    .replace(/(["'](?:p_secret|secret|apikey|access_token)["']\s*:\s*["'])[^"']*/gi, "$1[hidden]");
}

/** One line for whatever was thrown or logged. */
export function describe(x: unknown): string {
  if (x instanceof Error) {
    const where = x.stack?.split("\n").find((l) => /^\s*at |@/.test(l))?.trim() ?? "";
    return `${x.name}: ${x.message}${where ? ` | ${where.replace(/https?:\/\/[^/\s)]+/g, "")}` : ""}`;
  }
  if (typeof x === "string") return x;
  try {
    return JSON.stringify(x) ?? String(x);
  } catch {
    return String(x);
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
    },
    alive: save,
    ended(yes) {
      now.ended = yes;
      save();
    },
    read: () => ({ now, before }),
  };
}
