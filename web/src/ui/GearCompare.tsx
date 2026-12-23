import { ITEMS } from "../game/data/items";
import { gearCompare, shopView, type Comparison, type Held } from "./gearCompare";
import "./gearCompare.css";

const MARK = { up: "▲", down: "▼", same: "=" } as const;
const SAID = { up: "better", down: "worse", same: "no change" } as const;

function Verdict({ c }: { c: Comparison }) {
  return (
    <span className={`vm-gear-compare ${c.tone}`}>
      <span aria-hidden>{MARK[c.tone]} </span>{c.text}
    </span>
  );
}

/**
 * Under a piece of gear: the bag gets one line. A shop row, which passes `onEquip`, gets the
 * stats side by side with what would be replaced, and a prompt to buy it or put it on.
 */
export function GearCompare({ id, held, uid, onEquip }: { id: string; held: (Held & { uid: string })[]; uid?: string; onEquip?: (uid: string) => void }) {
  if (!onEquip) {
    // the selected stack is left out, so a carried pick is not compared with itself
    const c = gearCompare(id, held.filter((h) => h.uid !== uid));
    return c ? <Verdict c={c} /> : null;
  }
  const v = shopView(id, held);
  if (!v) return null;
  if (v.state === "wearing") return <span className="vm-gear-compare same">✓ You have this on</span>;
  const name = ITEMS[id].name;
  return (
    <div className="vm-gear-shop">
      <table aria-label={`${name} against ${v.versus ?? "an empty slot"}`}>
        <thead>
          <tr><th><span className="vm-gear-sr">Stat</span></th><th>Yours</th><th>This</th><th><span className="vm-gear-sr">Change</span></th></tr>
        </thead>
        <tbody>
          {v.rows.map((r) => {
            const gain = r.theirs - (r.yours ?? 0);
            return (
              <tr key={r.label} className={r.tone}>
                <th scope="row">{r.label}</th>
                <td>{r.yours ?? "—"}</td>
                <td>{r.theirs}</td>
                <td><span aria-hidden>{MARK[r.tone]}{gain ? Math.round(Math.abs(gain) * 100) / 100 : ""}</span><span className="vm-gear-sr">{SAID[r.tone]}</span></td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {v.verdict && <Verdict c={v.verdict} />}
      {v.state === "equip" && (
        <button type="button" className="vm-mbtn small primary vm-gear-equip" aria-label={`Equip ${name} now`} onClick={() => onEquip(v.uid!)}>
          In your bag · Equip now
        </button>
      )}
    </div>
  );
}
