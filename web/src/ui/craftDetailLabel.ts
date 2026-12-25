/** Spoken name for the crafting detail button. List rows already name the
 *  recipe or station, what it costs, and why a disabled one cannot run.
 *  The detail button says the same words for the row that is open. A craft
 *  request in flight disables the button even when that row is ready, so
 *  that case says busy too. Lock, level, station, healing and materials
 *  are checked in the same order as the list row, and they win over busy. */
export function craftDetailLabel(row: CraftDetailRow): string {
  if (row.kind === "upgrade") {
    const reason = !row.ok ? (row.homeBusy ? ", busy" : ", not enough materials") : row.busy ? ", busy" : "";
    return `Upgrade ${row.name} to Tier 2: ${row.cost}${reason}`;
  }
  const reason = row.stationLock
    ? `. ${row.stationLock}`
    : row.locked
      ? `. Unlocks at level ${row.level}`
      : row.ok
        ? row.busy ? ", busy" : ""
        : !row.can
          ? `. Needs ${row.station}`
          : row.limit === 0
            ? ". Healing items full"
            : ". Not enough materials";
  return `Craft ${row.name}: ${row.cost}${reason}`;
}

type CraftDetailRow =
  | {
      kind: "craft";
      name: string;
      cost: string;
      station: string;
      stationLock?: string;
      locked: boolean;
      level: number;
      ok: boolean;
      can: boolean;
      limit?: number;
      /** Craft request in flight. Disables the button even when ok. */
      busy: boolean;
    }
  | {
      kind: "upgrade";
      name: string;
      cost: string;
      ok: boolean;
      /** Homestead busy flag, the same signal the list row uses. */
      homeBusy: boolean;
      /** Craft request in flight. Disables the button even when ok. */
      busy: boolean;
    };
