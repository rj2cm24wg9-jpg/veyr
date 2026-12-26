import { IdbFs, PGlite } from "@electric-sql/pglite";
import { connectDb, type SoloDb } from "./solo-db-port";
import { openSave, type SaveHealth, type SnapKey } from "./solo-recover";
import { DeviceSilent, idbOp, LOCK_MS, OPEN_MS, QUERY_MS, STORE_MS, within } from "./within";
import schemaSql from "../../server/schema.sql?raw";
import seedSql from "../../server/seed.sql?raw";
import { newerCodex, primeCodex } from "../game/data/codex";
import { backfillSoloCrafts } from "./solo-crafts";
import { soloPortalSeed } from "./solo-portal-seed";
import { createSaver } from "./solo-save";
import type { ZoneId } from "../game/data/zones";
import { REALM_API } from "./api";
import { RealmError, type Backend, type Channel, type ChannelStatus, type PresenceMeta } from "./backend";
import { type BuildAction, piecePoint } from "../game/systems/homestead";
import { atHomesteadBench, changeHomestead, craftAtHomestead, homesteadBed, loadHomestead } from "./homestead-save";
import { loadEarth, commitEarth } from "./earthworks-save";
import { eatRawFood } from "./food-save";

/**
 * Single player is a private world hosted inside the browser: the realm's own SQL
 * (server/schema.sql + seed.sql) running in PGlite, saved to IndexedDB. Every rule —
 * inventory, loot, quests, bosses — has one implementation shared with online play.
 * The schema re-applies itself when its text changes (it is written to be idempotent).
 */

const API = new Set(REALM_API);
/** Calls that make or remove a character or world: they resolve only once the save holds the result. */
/**
 * Calls that only keep routine state fresh (where you stand, your health, play time, leases and engagements;
 * the codex copies below are treated the same way).
 * Each save is a snapshot of the whole database that holds the main thread for a noticeable moment (about
 * 100 ms on a desktop, several times that on a phone), so these do not ask for one on their own: they are
 * written with the next real change, when the page is hidden, or at the latest after ROUTINE_SAVE_MS (solo-save.ts).
 */
const ROUTINE = new Set(["vm_heartbeat", "vm_claim_runner", "vm_mob_engage", "vm_down_status", "vm_encounter_join", "vm_boss_rules"]);
const LASTING = new Set(["vm_create_character", "vm_import_character", "vm_delete_character", "vm_create_world", "vm_join", "vm_leave_world", "vm_delete_world"]);

function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(36) + s.length.toString(36);
}

export type SoloBackend = Backend & {
  loadExcavation: (world: string) => Promise<unknown>;
  loadEarth: (world: string, char: string) => ReturnType<typeof loadEarth>;
  commitEarth: (world: string, char: string, plan: Parameters<typeof commitEarth>[3]) => ReturnType<typeof commitEarth>;
  loadHomestead: (char: string) => ReturnType<typeof loadHomestead>;
  changeHomestead: (char: string, actor: { x: number; z: number }, action: BuildAction) => ReturnType<typeof changeHomestead>;
  craftAtHomestead: (char: string, world: string, recipe: string) => ReturnType<typeof craftAtHomestead>;
  wakeAtHomestead: (char: string, world: string) => Promise<void>;
  /** Eats one raw or gathered food (a material vm_use does not take). */
  eatRawFood: (char: string, id: string, uid?: string) => ReturnType<typeof eatRawFood>;
  /** The whole single player save (characters, worlds, codexes) as one file. */
  backup: () => Promise<Blob>;
  /** Replaces this device's single player save with a backup file. The page must be reloaded afterwards. */
  restore: (file: Blob) => Promise<void>;
  /** Direct SQL on this device's own world database (used to migrate old saves). */
  exec: (sql: string, params?: unknown[]) => Promise<unknown[]>;
  moveByWaystone: (char: string, world: string, at: { zone: ZoneId; x: number; z: number }) => Promise<void>;
  /** how the save opened: anything but "ok" is said to the player */
  health: () => SaveHealth;
  /** Replaces a save that will not open with an empty one. The page must be reloaded afterwards. */
  startOver: () => Promise<void>;
};

/** Where the single player key is kept (see Realm.openSolo); a backup carries it so its characters are still yours. */
const SOLO_IDENT = "veyrmarch.player.solo";
const MAGIC = new TextEncoder().encode("VEYRSAVE\n");

/** A backup file is "VEYRSAVE", a line of JSON, then the database dump. */
export async function readBackup(file: Blob): Promise<{ ident: string; dump: Blob }> {
  const bad = new RealmError("That is not a Veyrmarch save file.");
  const top = new Uint8Array(await within(file.slice(0, 4096).arrayBuffer(), STORE_MS, "That file"));
  for (let i = 0; i < MAGIC.length; i++) if (top[i] !== MAGIC[i]) throw bad;
  const end = top.indexOf(10, MAGIC.length);
  if (end < 0) throw bad;
  let head: { veyrmarch?: number; ident?: string };
  try {
    head = JSON.parse(new TextDecoder().decode(top.subarray(MAGIC.length, end)));
  } catch {
    throw bad;
  }
  if (head.veyrmarch !== 1) throw new RealmError("That save file is from a newer Veyrmarch. Update the game, then try again.");
  return { ident: typeof head.ident === "string" ? head.ident : "", dump: file.slice(end + 1) };
}

type Staged = { ident: string; dump: Blob };

/** A backup waiting to replace the save on the next page load, held in a small database of its own. */
function staged(op: "get"): Promise<Staged | null>;
function staged(op: "put", v: Staged): Promise<null>;
function staged(op: "clear"): Promise<null>;
function staged(op: "get" | "put" | "clear", v?: Staged): Promise<Staged | null> {
  return idbOp<unknown>(
    () => indexedDB.open("veyrmarch-restore", 1),
    "s",
    op === "get" ? "readonly" : "readwrite",
    (st) => (op === "get" ? st.get("next") : op === "put" ? st.put(v, "next") : st.delete("next")),
    storeMs(),
    "This device's storage",
  ).then((got) => (op === "get" ? ((got as Staged | undefined) ?? null) : null));
}

/** A browser test may shorten the wait; players cannot reach this from a link. */
const storeMs = () => (globalThis as { __veyrStoreMs?: number }).__veyrStoreMs ?? STORE_MS;

/**
 * The save is one compressed snapshot of the whole database (PGlite's dumpDataDir), kept as a single
 * IndexedDB value. One put replaces it whole, so a save is either all there or not there at all.
 */
const SNAP_DB = "veyrmarch-solo-snapshot";
function snapshotStore(op: "get", key?: SnapKey): Promise<Blob | null>;
function snapshotStore(op: "put", key: SnapKey, v: Blob): Promise<null>;
function snapshotStore(op: "get" | "put", key: SnapKey = "db", v?: Blob): Promise<Blob | null> {
  return idbOp<unknown>(
    () => indexedDB.open(SNAP_DB, 1),
    "s",
    op === "get" ? "readonly" : "readwrite",
    (st) => (op === "get" ? st.get(key) : st.put(v, key)),
    storeMs(),
    "This device's storage",
  ).then((got) => (op === "get" ? ((got as Blob | undefined) ?? null) : null));
}

/** Whether this device has a save in the file-per-file store that single player used before snapshots. */
function hasLegacySave(): Promise<boolean> {
  return new Promise((resolve) => {
    let fresh = false;
    const open = indexedDB.open("/pglite/veyrmarch-solo");
    open.onupgradeneeded = () => {
      fresh = true;
      open.transaction?.abort();
    };
    open.onerror = () => {
      if (fresh) indexedDB.deleteDatabase("/pglite/veyrmarch-solo");
      resolve(false);
    };
    open.onsuccess = () => {
      const db = open.result;
      if (!db.objectStoreNames.contains("FILE_DATA")) {
        db.close();
        return resolve(false);
      }
      const count = db.transaction("FILE_DATA").objectStore("FILE_DATA").count();
      count.onsuccess = () => {
        db.close();
        resolve(count.result > 0);
      };
      count.onerror = () => {
        db.close();
        resolve(false);
      };
    };
  });
}

/**
 * Saving runs behind the game (relaxedDurability), so Postgres can delete a temporary file
 * between a save listing it and copying it. That save fails with "no such file" and nobody
 * is waiting on it, so it used to surface as an uncaught error. Run the save again instead.
 */
class CalmIdbFs extends IdbFs {
  override async syncToFs(relaxed?: boolean): Promise<void> {
    for (let i = 0; ; i++) {
      try {
        return await super.syncToFs(relaxed);
      } catch (e) {
        if (i >= 2) return console.warn("Saving to this device failed; it will be tried again on the next change.", e);
      }
    }
  }
}
const soloFs = () => new CalmIdbFs("veyrmarch-solo");

/** How long a database in a worker may take to open (a large save on a slow phone) before the page opens it itself. */
const WORKER_OPEN_MS = 60000;
const workers = new WeakMap<SoloDb, Worker>();
/** Lets go of a database that was opened and then not used. */
function dropDb(db: SoloDb) {
  void db.close().catch(() => {});
  workers.get(db)?.terminate();
}

/**
 * Opens the single-player database, from a snapshot if there is one. It runs in a worker (solo-db.worker.ts):
 * a save is a snapshot of the whole database that holds its thread for about half a second on a desktop and
 * two on a phone, and in the page that is a freeze in the game. Where a worker cannot start, the page runs it.
 */
async function openDb(dump?: Blob): Promise<SoloDb> {
  if (typeof Worker !== "undefined") {
    let w: Worker | undefined;
    try {
      w = new Worker(new URL("./solo-db.worker.ts", import.meta.url), { type: "module", name: "veyrmarch-solo-db" });
      const failed = new Promise<never>((_, no) => w!.addEventListener("error", (e) => no(e.error ?? new Error(e.message || "The database worker failed.")), { once: true }));
      failed.catch(() => {});
      let timer: ReturnType<typeof setTimeout> | undefined;
      const late = new Promise<never>((_, no) => (timer = setTimeout(() => no(new Error("The database did not open in time.")), WORKER_OPEN_MS)));
      const db = await Promise.race([connectDb(w, dump), failed, late]).finally(() => clearTimeout(timer));
      // the snapshot is proved to open, as it would be on the page
      await Promise.race([db.query("select 1"), failed]);
      workers.set(db, w);
      return db;
    } catch (e) {
      w?.terminate();
      console.warn("The save could not open in the background; the page opens it instead.", e);
    }
  }
  const db = new PGlite(dump ? { loadDataDir: dump } : {});
  await db.waitReady;
  return db;
}

/** Opens, and for a snapshot proves it holds a save before it is trusted. */
async function openProved(dump?: Blob): Promise<SoloDb> {
  const db = await openDb(dump);
  if (!dump) return db;
  try {
    await db.query("select count(*) from vm_solo_meta");
    return db;
  } catch (e) {
    dropDb(db);
    throw e;
  }
}

/**
 * A save from before snapshots, read once from the old store. The old store is left as it was.
 */
async function legacyDump(): Promise<Blob | null> {
  if (!(await hasLegacySave())) return null;
  const legacy = new PGlite({ fs: soloFs(), relaxedDurability: true });
  await legacy.waitReady;
  const dump = await legacy.dumpDataDir("gzip");
  void legacy.close().catch(() => {});
  return dump;
}

/** Set once a save has been written here: if the save is later missing, the browser cleared it. */
const SAVED_MARK = "veyrmarch.solo.savedAt";
const hadSave = () => {
  try {
    return !!localStorage.getItem(SAVED_MARK);
  } catch {
    return false;
  }
};
const noteSave = () => {
  try {
    localStorage.setItem(SAVED_MARK, String(Date.now()));
  } catch {
    /* local storage blocked */
  }
};

let opened: Promise<SoloBackend> | null = null;

export function soloBackend(): Promise<SoloBackend> {
  if (opened) return opened;
  opened = (async () => {
    await within(holdTabLock(), LOCK_MS, "Single Player");
    const save = await openSave<SoloDb, Staged>({
      staged: { get: () => staged("get"), clear: () => staged("clear") },
      snaps: { get: (k) => snapshotStore("get", k), put: (k, v) => snapshotStore("put", k, v) },
      open: (dump) => within(openProved(dump), OPEN_MS, "The save database"),
      legacy: () => within(legacyDump(), OPEN_MS, "The old save"),
      hadSave: hadSave(),
    });
    const pg = save.db, durable = save.durable, swapped = !!save.swap;
    const health: SaveHealth = save.health;
    if (save.swap) {
      try {
        const drop: string[] = [];
        for (let i = 0; i < localStorage.length; i++) {
          const k = localStorage.key(i);
          if (k?.startsWith("veyrmarch.codex.")) drop.push(k);
        }
        for (const k of drop) localStorage.removeItem(k);
        if (save.swap.ident) localStorage.setItem(SOLO_IDENT, save.swap.ident);
      } catch {
        /* local storage blocked */
      }
    }
    const version = hash(schemaSql + seedSql + soloPortalSeed);
    /** each step of getting the database ready has a limit, and a step past it ends the opening */
    const step = <T>(p: Promise<T>) => within(p, OPEN_MS, "The save database");
    await step(pg.exec("create table if not exists vm_solo_meta (k text primary key, v text not null)"));
    const have = await step(pg.query<{ v: string }>("select v from vm_solo_meta where k = 'schema'"));
    if (have.rows[0]?.v !== version) {
      await step(pg.exec(schemaSql));
      await step(pg.exec(seedSql));
      await step(pg.exec(soloPortalSeed));
      await step(pg.query("insert into vm_solo_meta (k, v) values ('schema', $1) on conflict (k) do update set v = excluded.v", [version]));
    }
    let chain = Promise.resolve();
    const queue = <T>(fn: () => Promise<T>) => {
      const p = chain.then(() => within(fn(), QUERY_MS, "The save database"));
      chain = p.then(() => {}, () => {});
      return p;
    };
    // Saving: see solo-save.ts. The snapshot is taken in the query queue, after every change already queued.
    const saver = createSaver(async () => {
      const dump = await queue(() => pg.dumpDataDir("gzip"));
      await snapshotStore("put", "db", dump);
      noteSave();
    }, { durable });
    const persist = () => saver.persist();
    const changed = (routine = false) => saver.changed(routine);
    const run = <T>(fn: () => Promise<T>, routine = false) => {
      const p = queue(fn);
      const mark = () => changed(routine);
      void p.then(mark, mark);
      return p;
    };
    if (typeof document !== "undefined") {
      const leave = () => void persist();
      document.addEventListener("visibilitychange", () => document.visibilityState === "hidden" && leave());
      addEventListener("pagehide", leave);
    }
    // Codexes: bring the device copies into the save if they are newer, then keep the save written.
    const CODEX = "veyrmarch.codex.";
    const upsert = "insert into vm_solo_meta (k, v) values ($1, $2) on conflict (k) do update set v = excluded.v";
    const kept = new Map<string, string>();
    for (const r of (await step(pg.query<{ k: string; v: string }>("select k, v from vm_solo_meta where k like 'codex.%'"))).rows) kept.set(r.k.slice(6), r.v);
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (!k?.startsWith(CODEX)) continue;
        const id = k.slice(CODEX.length);
        const best = newerCodex(kept.get(id), localStorage.getItem(k));
        if (best && best !== kept.get(id)) {
          kept.set(id, best);
          await step(pg.query(upsert, ["codex." + id, best]));
        }
      }
    } catch (e) {
      if (e instanceof DeviceSilent) throw e;
      /* local storage blocked: the save's own copies stand */
    }
    // GP-maker (P2): this save is on this device, so its craft counts start from the device's codexes (never lowered)
    await step(backfillSoloCrafts(pg, kept));
    const waiting = new Map<string, string>();
    let timer: ReturnType<typeof setTimeout> | null = null;
    const flush = () => {
      timer = null;
      const batch = [...waiting];
      waiting.clear();
      // routine: each codex is already on the device (local storage) the moment it changes, and a newer device copy
      // is brought into the save when it opens; exploring rewrites it every few steps (the map's fog)
      return run(async () => {
        for (const [id, json] of batch) await pg.query(upsert, ["codex." + id, json]).catch(() => {});
      }, true);
    };
    primeCodex(kept, (id, json) => {
      waiting.set(id, json);
      timer ??= setTimeout(() => void flush(), 500);
    });
    // The opened state (new, restored from a file, carried over, or with a newer schema) is written once.
    // A restored file stays staged until its snapshot is stored, so a failed write repeats the restore.
    saver.bump();
    if (swapped) {
      if (await persist()) await staged("clear");
    } else void persist();
    const backend: SoloBackend = {
      kind: "solo",
      loadExcavation: (world) => queue(async () => {
        const { rows: [row] } = await pg.query<{ v: string }>("select v from vm_solo_meta where k = $1", ["excavation.v1." + world]);
        try { return row ? JSON.parse(row.v) : undefined; } catch { return undefined; }
      }),
      loadEarth: (world, char) => queue(() => loadEarth(pg, world, char)),
      commitEarth: (world, char, plan) => run(() => pg.transaction(tx => commitEarth(tx, world, char, plan))),
      loadHomestead: (char) => run(() => loadHomestead(pg, char)),
      changeHomestead: (char, actor, action) => run(() => pg.transaction((tx) => changeHomestead(tx, char, actor, action))),
      craftAtHomestead: (char, world, recipe) => run(() => pg.transaction((tx) => craftAtHomestead(tx, char, world, recipe))),
      eatRawFood: (char, id, uid) => run(() => pg.transaction((tx) => eatRawFood(tx, char, id, uid))),
      rpc<T>(fn: string, args: Record<string, unknown>) {
        if (!API.has(fn)) return Promise.reject(new RealmError("Unknown function " + fn));
        const names = Object.keys(args).filter((k) => /^p_[a-z_]+$/.test(k));
        const sql = `select ${fn}(${names.map((k, i) => `${k} => $${i + 1}`).join(", ")}) as r`;
        const params = names.map((k) => {
          const v = args[k];
          return v !== null && typeof v === "object" ? JSON.stringify(v) : v;
        });
        const done = run(async () => {
          try {
            if (fn === "vm_craft" && args.p_station === "bench" && typeof args.p_char === "string" && typeof args.p_world === "string") {
              const point = await atHomesteadBench(pg, args.p_char, args.p_world);
              if (point) return await pg.transaction(async (tx) => {
                await tx.query("insert into vm_stations (id, kind, zone, x, z, r) values ('solo_homestead_bench', 'bench', 'over', $1, $2, 2.8)", [point.x, point.z]);
                const res = await tx.query<{ r: T }>(sql, params);
                await tx.query("delete from vm_stations where id = 'solo_homestead_bench'");
                return (res.rows[0]?.r ?? null) as T;
              });
            }
            const res = await pg.query<{ r: T }>(sql, params);
            return (res.rows[0]?.r ?? null) as T;
          } catch (e) {
            const err = e as { message?: string; code?: string };
            throw new RealmError(err.message ?? String(e), err.code ?? "");
          }
        }, ROUTINE.has(fn));
        // a character or world is only reported as made or removed once that is saved on this device
        return LASTING.has(fn)
          ? done.then(async (r) => {
              try {
                await saver.mustPersist();
              } catch (e) {
                throw new RealmError((e as Error).message, "save_failed");
              }
              return r;
            })
          : done;
      },
      async wakeAtHomestead(char, world) {
        await run(() => pg.transaction(async (tx) => {
          const bed = homesteadBed(await loadHomestead(tx, char));
          if (!bed) return;
          const at = piecePoint(bed);
          await tx.query("update vm_members set zone = 'over', dungeon = false, x = $3, z = $4, pos_at = now() where world_id = $1 and character_id = $2 and left_at is null", [world, char, at.x, at.z]);
        }));
      },
      exec(sql, params = []) {
        return run(async () => (await pg.query(sql, params)).rows);
      },
      moveByWaystone(char, world, at) {
        return run(async () => {
          const result = await pg.query(
            "update vm_members set zone = $3, x = $4, z = $5, dungeon = false, pos_at = now() where character_id = $1 and world_id = $2 and left_at is null returning character_id",
            [char, world, at.zone, at.x, at.z],
          );
          if (!result.rows.length) throw new RealmError("Not in this world");
        });
      },
      channel: () => soloChannel(),
      async backup() {
        if (timer) clearTimeout(timer);
        await flush();
        const dump = await queue(() => pg.dumpDataDir("gzip"));
        let ident = "";
        try {
          ident = localStorage.getItem(SOLO_IDENT) ?? "";
        } catch {
          /* no key to carry */
        }
        const head = new TextEncoder().encode(JSON.stringify({ veyrmarch: 1, ident }) + "\n");
        return new Blob([MAGIC, head, dump], { type: "application/octet-stream" });
      },
      async restore(file) {
        const { ident, dump } = await readBackup(file);
        // prove the file opens as a save before anything here is touched
        const probe = new PGlite({ loadDataDir: dump });
        try {
          await within(probe.waitReady, OPEN_MS, "That save");
          await within(probe.query("select count(*) from vm_solo_meta"), QUERY_MS, "That save");
        } catch (e) {
          if (e instanceof DeviceSilent) throw e;
          throw new RealmError("That file could not be opened as a Veyrmarch save. Nothing was changed.");
        } finally {
          void probe.close().catch(() => {}); // not waited for: one that never opened never closes
        }
        // The swap happens on the next page load, before the save is opened: it cannot be cleared while in use.
        await staged("put", { ident, dump });
      },
      health: () => health,
      async startOver() {
        // only the unreadable case gets here: the damaged save was set aside when it was found
        const damaged = await snapshotStore("get", "damaged");
        if (health !== "unreadable" || !damaged) throw new RealmError("Nothing was changed: this device could not set the old save aside.");
        await snapshotStore("put", "db", await queue(() => pg.dumpDataDir("gzip")));
      },
    };
    return backend;
  })();
  opened.catch(() => (opened = null));
  return opened;
}

let haveLock = false;

/**
 * One tab at a time: each tab would load its own copy of the database and write it back over
 * the other's. The lock is held for the life of the page (browsers without Web Locks skip this).
 */
function holdTabLock(): Promise<void> {
  // this page already has it: opening again after a failure must not find "another tab" that is only itself
  if (haveLock) return Promise.resolve();
  const locks = (navigator as Navigator & { locks?: LockManager }).locks;
  if (!locks?.request) return Promise.resolve();
  return new Promise<void>((resolve, reject) => {
    locks
      .request("veyrmarch-solo", { ifAvailable: true }, (lock) => {
        if (!lock) {
          reject(new RealmError("Single Player is already open in another tab or window. Close it there, then try again."));
          return undefined;
        }
        haveLock = true;
        resolve();
        return new Promise<void>(() => {});
      })
      .catch(() => resolve());
  });
}

/** Nobody else is here: always connected, no presence, nothing to send. */
function soloChannel(): Channel {
  const statusFns: ((s: ChannelStatus) => void)[] = [];
  const presFns: ((l: PresenceMeta[]) => void)[] = [];
  setTimeout(() => {
    for (const f of statusFns) f("connected");
    for (const f of presFns) f([]);
  }, 0);
  return {
    send() {},
    onMessage() {},
    onPresence: (f) => void presFns.push(f),
    onStatus: (f) => void statusFns.push(f),
    track() {},
    leave() {},
  };
}
