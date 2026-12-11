/**
 * GP-maker (DDR-1, policy P2): single player only. The solo realm lives on this device, so the craft count it
 * heals by may start from the device's own codex. `greatest()` only: a count is never lowered, and running this
 * again changes nothing. Never used for a shared realm, which counts only the crafts it made itself.
 */
type Query = { query: (sql: string, params?: unknown[]) => Promise<unknown> };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** Far above any real count, and well inside a Postgres int. */
const MOST = 1_000_000;

/** The crafts a stored codex records, or null when it records none. */
export function codexCrafts(json: string | null | undefined): number | null {
  if (!json) return null;
  try {
    const n = (JSON.parse(json) as { crafts?: unknown } | null)?.crafts;
    return typeof n === "number" && Number.isFinite(n) && n > 0 ? Math.min(Math.floor(n), MOST) : null;
  } catch {
    return null;
  }
}

/** Raises each solo character's realm count to its codex's, where the codex is ahead. Returns how many rose. */
export async function backfillSoloCrafts(db: Query, codexes: Iterable<[string, string]>): Promise<number> {
  let raised = 0;
  for (const [id, json] of codexes) {
    const n = codexCrafts(json);
    if (n === null || !UUID.test(id)) continue;
    try {
      const res = (await db.query("update vm_characters set crafts = greatest(crafts, $2::int) where id = $1::uuid and crafts < $2::int", [id, n])) as { affectedRows?: number };
      raised += res.affectedRows ?? 0;
    } catch {
      /* a save from before the realm counted crafts: nothing to raise */
    }
  }
  return raised;
}
