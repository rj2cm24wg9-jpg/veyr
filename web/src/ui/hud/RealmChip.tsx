import { useState } from "react";
import { Users } from "lucide-react";
import type { OnlineHud } from "../../game/Game";
import { copyText } from "../Online";

/** Online worlds: one small chip (code and head-count). Tap it for the party list. */
export function RealmChip({ o }: { o: OnlineHud }) {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const others = o.players.filter((p) => !p.me);
  const down = others.some((p) => p.dead);
  const live = o.status === "connected";
  return (
    <div className={`vm-realm${open ? " is-open" : ""}`}>
      <button type="button" className={`vm-realm-chip${live ? "" : " is-warn"}${down ? " has-down" : ""}`} aria-expanded={open} aria-label={`World ${o.world}, ${others.length + 1} ${others.length ? "players" : "player"}`} onClick={() => setOpen((v) => !v)}>
        <Users size={13} aria-hidden="true" />
        <span>{live ? o.code : "Reconnecting…"}</span>
        <em>{others.length + 1}</em>
      </button>
      {open && (
        <div className="vm-party">
          <div className="vm-party-head">
            <span>{o.world}</span>
            <button type="button" onClick={async () => { setCopied(await copyText(o.code)); setTimeout(() => setCopied(false), 1500); }}>{copied ? "Copied" : "Copy code"}</button>
          </div>
          {others.length === 0 && <div className="vm-party-empty">Alone here. Share code {o.code}.</div>}
          {others.map((p, i) => (
            <div key={i} className={`vm-party-row${p.dead ? " down" : ""}${p.away ? " away" : ""}`}>
              <span>{p.name}</span>
              <small>{p.away ? "away" : p.dead ? "down" : p.zone}</small>
              <i><b style={{ width: `${Math.max(0, Math.min(100, (p.hp / p.max) * 100))}%` }} /></i>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
