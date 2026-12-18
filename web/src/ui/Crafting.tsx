/**
 * The crafting screen (HUD overhaul slice 3): categories, the recipe list and the recipe plate.
 * It only presents the game's own crafting: every craft still goes through api.craft (the game and,
 * online, the realm check level, station and materials each time) and station upgrades through
 * api.upgradeStation. A quantity above one crafts one at a time, each after the last has landed.
 */
import { useEffect, useRef, useState } from "react";
import type { GameApi, Hud } from "../game/Game";
import { DESCRIPTIONS, PLAY_ITEMS, RARITY_COLOR, type Rarity } from "../game/data/items.ts";
import { Glyph, ItemIcon } from "./icons";
import { CRAFT_CATS, craftCategory, craftableTimes, type CraftCat } from "./craftCategory.ts";

type Craft = Hud["crafts"][number];
type Upgrade = Hud["stationUpgrades"][number];
type Row = { key: string; up: false; c: Craft } | { key: string; up: true; u: Upgrade };

const nameOf = (id: string) => PLAY_ITEMS[id]?.name ?? id;

export function Crafting({ api, hud, stationName }: { api: GameApi; hud: Hud; stationName: Record<string, string> }) {
  const [cat, setCat] = useState<CraftCat>("all");
  const [selKey, setSelKey] = useState<string | null>(null);
  const [qty, setQty] = useState(1);
  const [queue, setQueue] = useState<{ id: string; left: number } | null>(null);
  const rows: Row[] = [
    ...hud.stationUpgrades.map((u): Row => ({ key: "up:" + u.key, up: true, u })),
    ...hud.crafts.map((c): Row => ({ key: c.id, up: false, c })),
  ];
  const inCat = (r: Row, k: CraftCat) => k === "all" || (r.up ? k === "structures" : craftCategory(r.c.out) === k);
  const shown = rows.filter((r) => inCat(r, cat));
  const sel = rows.find((r) => r.key === selKey) ?? shown.find((r) => (r.up ? r.u.ok : r.c.ok)) ?? shown[0] ?? null;
  const max = sel && !sel.up && sel.c.ok ? Math.max(1, craftableTimes(sel.c.inputs)) : 1;
  const n = Math.min(qty, max);

  // the queue moves on when the inventory changes (the last craft landed); it stops when the
  // recipe can no longer be made, and gives up if nothing lands for a while (a refused craft)
  const sig = hud.items.map((i) => i.id + ":" + i.count).join("|");
  const lastSig = useRef(sig);
  useEffect(() => {
    if (!queue || sig === lastSig.current) return;
    lastSig.current = sig;
    const c = hud.crafts.find((x) => x.id === queue.id);
    if (queue.left <= 0 || !c?.ok) {
      setQueue(null);
      return;
    }
    api.craft(queue.id);
    setQueue({ id: queue.id, left: queue.left - 1 });
  }, [sig]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!queue) return;
    const t = setTimeout(() => setQueue(null), 8000);
    return () => clearTimeout(t);
  }, [queue]);

  const craft = (id: string, times: number) => {
    lastSig.current = sig;
    api.craft(id);
    setQueue(times > 1 ? { id, left: times - 1 } : null);
  };
  const pick = (key: string) => {
    setSelKey(key);
    setQty(1);
  };

  return (
    <div className="vm-bag vm-pack vm-craftbook">
      <div className="vm-bag-cats vm-scroll" role="group" aria-label="Recipe categories">
        {CRAFT_CATS.map(([c, label, icon]) => (
          <button key={c} type="button" className={cat === c ? "on" : ""} aria-pressed={cat === c} onClick={() => setCat(c)}>
            {icon ? <ItemIcon id={icon} size={22} /> : <Glyph name={c === "all" ? "book" : "door"} size={20} />}
            <span>{label}</span>
            <em>{rows.filter((r) => inCat(r, c)).length}</em>
          </button>
        ))}
      </div>
      <div className="vm-crafts vm-scroll">
        {shown.map((r) =>
          r.up ? (
            <div key={r.key} className={`vm-craft vm-craft-up${r.u.ok ? " ok" : ""}${sel?.key === r.key ? " on" : ""}`} tabIndex={0} onClick={() => pick(r.key)} onKeyDown={(e) => e.key === "Enter" && pick(r.key)}>
              <span className="vm-craft-glyph"><Glyph name="door" size={26} /></span>
              <div className="vm-craft-text"><b>{r.u.name} · Tier 1</b><span>{r.u.cost}</span></div>
              <button className="vm-mbtn small" disabled={!r.u.ok} onClick={(e) => { e.stopPropagation(); api.upgradeStation(r.u.key); }}>Upgrade to Tier 2</button>
            </div>
          ) : (
            <div key={r.key} className={`vm-craft ${r.c.locked ? "locked" : r.c.ok ? "ok" : ""}${sel?.key === r.key ? " on" : ""}`} tabIndex={0} onClick={() => pick(r.key)} onKeyDown={(e) => e.key === "Enter" && pick(r.key)}>
              <ItemIcon id={r.c.out} size={40} />
              <div className="vm-craft-text">
                <b>{r.c.name}</b>
                <span className="vm-craft-mats">
                  {r.c.inputs.map((i) => (
                    <span key={i.id} className={i.have >= i.n ? "has" : "miss"}>
                      <ItemIcon id={i.id} size={16} />{`${nameOf(i.id)} ${i.have}/${i.n}`}
                    </span>
                  ))}
                </span>
                <em className={r.c.can ? "" : "need"}>{r.c.stationNeed ?? stationName[r.c.station]}</em>
                {(r.c.stationLock || r.c.locked) && <em className="need">{r.c.stationLock ?? `Unlocks at level ${r.c.level}`}</em>}
              </div>
              {!r.c.locked && (
                <button className="vm-mbtn small primary" disabled={!r.c.ok} onClick={(e) => { e.stopPropagation(); pick(r.key); craft(r.c.id, 1); }}>
                  Craft
                </button>
              )}
            </div>
          ),
        )}
        {shown.length === 0 && hud.crafts.length > 0 && <p className="vm-sub">No recipes of this kind yet.</p>}
        {hud.crafts.length === 0 && <p className="vm-sub">Your crafting book is empty. Gather materials: a recipe appears once you hold everything it needs.</p>}
        {hud.craftsHidden > 0 && <p className="vm-sub vm-craft-hidden">{hud.craftsHidden} recipes undiscovered. Find new materials to reveal them.</p>}
      </div>
      <div className="vm-detail vm-craft-detail vm-scroll">
        {!sel ? (
          <p className="vm-sub">Select a recipe to see it here.</p>
        ) : sel.up ? (
          <>
            <div className="vm-detail-head">
              <div className="vm-detail-art"><Glyph name="door" size={64} /></div>
              <div><h3>{sel.u.name}</h3><p className="vm-rarity">Homestead station · Tier 1 to 2</p></div>
            </div>
            <Needs inputs={sel.u.inputs} />
            <div className="vm-craft-act">
              <button className="vm-mbtn primary vm-craft-go" disabled={!sel.u.ok} onClick={() => api.upgradeStation(sel.u.key)}>Upgrade to Tier 2</button>
            </div>
          </>
        ) : (
          <>
            <div className="vm-detail-head">
              <div className="vm-detail-art" style={{ borderColor: PLAY_ITEMS[sel.c.out] && PLAY_ITEMS[sel.c.out].rarity !== "common" ? RARITY_COLOR[PLAY_ITEMS[sel.c.out].rarity as Rarity] : undefined }}>
                <ItemIcon id={sel.c.out} size={84} />
              </div>
              <div>
                <h3 style={{ color: PLAY_ITEMS[sel.c.out] ? RARITY_COLOR[PLAY_ITEMS[sel.c.out].rarity as Rarity] : undefined }}>{sel.c.name}</h3>
                {PLAY_ITEMS[sel.c.out] && <p className="vm-rarity">{PLAY_ITEMS[sel.c.out].rarity} · tier {PLAY_ITEMS[sel.c.out].tier}</p>}
              </div>
            </div>
            {DESCRIPTIONS[sel.c.out] && <p className="vm-detail-desc">{DESCRIPTIONS[sel.c.out]}</p>}
            <Needs inputs={sel.c.inputs} />
            <p className={`vm-craft-where${sel.c.can ? "" : " need"}`}>{sel.c.can ? "At " : "Needs "}{sel.c.stationNeed ?? stationName[sel.c.station]}</p>
            {sel.c.stationLock && <p className="vm-craft-where need">{sel.c.stationLock}</p>}
            {sel.c.locked && <p className="vm-craft-where need">Unlocks at level {sel.c.level}</p>}
            {!sel.c.locked && (
              <div className="vm-craft-act">
                <div className="vm-qty" role="group" aria-label="Quantity">
                  <button type="button" aria-label="One fewer" disabled={!sel.c.ok || n <= 1 || !!queue} onClick={() => setQty(Math.max(1, n - 1))}>−</button>
                  <output aria-live="polite">{n}</output>
                  <button type="button" aria-label="One more" disabled={!sel.c.ok || n >= max || !!queue} onClick={() => setQty(Math.min(max, n + 1))}>+</button>
                  {sel.c.ok && <span className="vm-qty-max">of {max}</span>}
                </div>
                <button className="vm-mbtn primary vm-craft-go" disabled={!sel.c.ok || !!queue} onClick={() => craft(sel.c.id, n)}>
                  {queue ? `Crafting… ${queue.left + 1} left` : n > 1 ? `Craft ${n}` : "Craft"}
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}

function Needs({ inputs }: { inputs: { id: string; n: number; have: number }[] }) {
  return (
    <div className="vm-needs">
      <p className="vm-needs-title">Required materials</p>
      <ul>
        {inputs.map((i) => (
          <li key={i.id} className={i.have >= i.n ? "has" : "miss"}>
            <ItemIcon id={i.id} size={22} />
            <span>{nameOf(i.id)}</span>
            <b>{i.have}/{i.n}</b>
            <i aria-label={i.have >= i.n ? "enough" : `${i.n - i.have} missing`}>{i.have >= i.n ? "✓" : `−${i.n - i.have}`}</i>
          </li>
        ))}
      </ul>
    </div>
  );
}
