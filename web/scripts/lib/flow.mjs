/**
 * Prep C: the shared check runner for gameplay flow scripts.
 *
 * Twelve browser scripts each copy-pasted the same `check`/`fails` pair and
 * the same page-error filtering, with small drifts (some count failures,
 * some list them, some forget the font-request check). New flow tests
 * (mining, crafting, building, boss, mobile) should use this instead:
 *
 *   import { createFlow, bagEqual } from "./lib/flow.mjs";
 *   const flow = createFlow();
 *   flow.check(state.hp < hp0, "a swing damages the wolf");
 *   flow.pageErrors(h.errors, h.blocked);
 *   process.exit(flow.exitCode);
 *
 * Output format matches the existing scripts exactly (`ok  ` / `FAIL `),
 * so CI log greps and failure classification keep working.
 */

// Resource-load noise that is not a game error (offline reload, aborted
// font fetches). Kept identical to the filter smoke/music already used.
const NOISE = /net::ERR_FAILED|Failed to load resource/;

export function createFlow(log = console.log) {
  const fails = [];
  const check = (ok, what) => {
    log(`${ok ? "ok  " : "FAIL"} ${what}`);
    if (!ok) fails.push(what);
    return !!ok;
  };
  return {
    check,
    /** Record a failure that is not a boolean assertion (harness threw). */
    fail: (what) => check(false, what),
    fails,
    get exitCode() { return fails.length ? 1 : 0; },
    /**
     * The two closing checks every flow owes: no real page errors, and no
     * request escaped to Google Fonts (fonts are self-hosted; a stray
     * request hangs headless loads and breaks offline play).
     */
    pageErrors(errors = [], blocked = []) {
      const errs = errors.filter((e) => !NOISE.test(e));
      check(errs.length === 0, `no page errors${errs.length ? ": " + errs.slice(0, 3).join(" | ") : ""}`);
      check(blocked.length === 0, `no requests to Google Fonts${blocked.length ? ": " + blocked[0] : ""}`);
    },
  };
}

/** Bag contents as a multiset: same items, same counts, any order. */
export function bagEqual(a = [], b = []) {
  if (a.length !== b.length) return false;
  const counts = new Map();
  for (const id of a) counts.set(id, (counts.get(id) ?? 0) + 1);
  for (const id of b) {
    const n = counts.get(id) ?? 0;
    if (!n) return false;
    counts.set(id, n - 1);
  }
  return true;
}

/** True when a state snapshot sits within `tol` of (x, z) — reload-restore checks. */
export function nearPosition(state, x, z, tol = 3) {
  if (!state || !Number.isFinite(state.x) || !Number.isFinite(state.z)) return false;
  return Math.hypot(state.x - x, state.z - z) < tol;
}

/** Ground distance between two state snapshots — touch/keyboard move checks. Junk reads as 0, never NaN. */
export function movedDistance(a, b) {
  if (!a || !b || ![a.x, a.z, b.x, b.z].every(Number.isFinite)) return 0;
  return Math.hypot(b.x - a.x, b.z - a.z);
}

/** Total count of one def in a state().items snapshot ("def:n" entries; a bare def counts 1). */
export function itemCount(items = [], def) {
  let n = 0;
  for (const s of items) {
    if (typeof s !== "string") continue;
    const [id, c] = s.split(":");
    if (id === def) n += Number(c) || 1;
  }
  return n;
}

/** Items gained between two bag snapshots, with counts (losses omitted). */
export function bagGained(before = [], after = []) {
  const counts = new Map();
  for (const id of before) counts.set(id, (counts.get(id) ?? 0) - 1);
  for (const id of after) counts.set(id, (counts.get(id) ?? 0) + 1);
  return [...counts].filter(([, n]) => n > 0).map(([id, n]) => ({ id, n }));
}
