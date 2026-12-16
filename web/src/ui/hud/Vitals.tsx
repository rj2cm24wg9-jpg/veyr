import { memo } from "react";

/** One resource bar. The fill scales on the GPU; HP also trails a pale "lag" bar so a hit reads at a glance. */
function Meter({ kind, label, v, max, value }: { kind: "hp" | "stam" | "mana"; label: string; v: number; max: number; value?: boolean }) {
  const p = max > 0 ? Math.max(0, Math.min(1, v / max)) : 0;
  const t = { transform: `scaleX(${p})` };
  return (
    <div className={`vm-meter ${kind}${kind === "hp" && p < 0.3 ? " is-low" : ""}${p >= 0.999 ? " is-full" : ""}`} role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={Math.round(max)} aria-valuenow={Math.round(v)}>
      {kind === "hp" && <i className="lag" style={t} />}
      <i className="fill" style={t} />
      {value && <span className="vm-meter-val">{Math.ceil(v)}</span>}
    </div>
  );
}

export type VitalsProps = {
  name: string;
  level: number;
  hp: number;
  maxHp: number;
  stam: number;
  maxStam: number;
  mana: number;
  maxMana: number;
  ember: boolean;
  xp: number;
  xpLo: number;
  xpHi: number;
  weapon: string;
};

/** Name, level, health and stamina in one small card. Ember shows only once it is unlocked; the weapon lives on the hotbar. */
export const Vitals = memo(function Vitals(p: VitalsProps) {
  const span = p.xpHi - p.xpLo;
  const xp = span > 0 ? Math.max(0, Math.min(1, (p.xp - p.xpLo) / span)) : 1;
  return (
    <section className="vm-vitals" aria-label="Character" title={span > 0 ? `${Math.round(p.xp - p.xpLo)} / ${Math.round(span)} XP` : "Maximum level"}>
      <header className="vm-id">
        <b className="vm-name">{p.name}</b>
        <span className="vm-lvl">Lv {p.level}</span>
      </header>
      <Meter kind="hp" label="Health" v={p.hp} max={p.maxHp} value />
      <Meter kind="stam" label="Stamina" v={p.stam} max={p.maxStam} />
      {p.ember && <Meter kind="mana" label="Ember" v={p.mana} max={p.maxMana} />}
      <div className="vm-xp" aria-hidden="true"><i style={{ transform: `scaleX(${xp})` }} /></div>
      <span className="vm-weapon vm-sr">Equipped: {p.weapon}</span>
    </section>
  );
});
