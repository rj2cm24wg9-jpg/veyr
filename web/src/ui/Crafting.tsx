import { STATION_NAMES, type Station } from "../game/data/zones";
import { countLabel } from "./countLabel";
import { carriedCounts, carriedText, craftState } from "./craftState.ts";
import { useState } from "react";
import type { GameApi, Hud } from "../game/Game";
import { DESCRIPTIONS, PLAY_ITEMS, RARITY_COLOR, type Rarity } from "../game/data/items.ts";
import { ItemIcon } from "./icons";
import { CraftingIcon } from "./CraftingIcon";
import { CRAFT_CATS, craftCategory, craftableTimes, type CraftCat } from "./craftCategory.ts";

type Craft = Hud["crafts"][number];
type Upgrade = Hud["stationUpgrades"][number];
type Row = { key: string; up: false; c: Craft; station: string } | { key: string; up: true; u: Upgrade };

const canMake = (r: Row) => (r.up ? r.u.ok : r.c.ok);
const nameOf = (id: string) => PLAY_ITEMS[id]?.name ?? id;

export function Crafting({ api, hud }: { api: GameApi; hud: Hud }) {
  const [cat, setCat] = useState<CraftCat>("all");
  const [readyOnly, setReadyOnly] = useState(false);
  const [selKey, setSelKey] = useState<string | null>(null);
  const [qty, setQty] = useState(1);
  const [busy, setBusy] = useState(false);
  const crafts = hud.crafts;
  const craftsHidden = hud.craftsHidden;
  const rows: Row[] = [
    ...hud.stationUpgrades.map((u): Row => ({ key: "up:" + u.key, up: true, u })),
    ...crafts.map((c): Row => {
      const station = c.stationNeed ?? STATION_NAMES[c.station as Station] ?? c.station;
      return { key: c.id, up: false, c, station };
    }),
  ];
  const inCat = (r: Row, k: CraftCat) => k === "all" || (r.up ? k === "structures" : craftCategory(r.c.out) === k);
  const inTab = rows.filter((r) => inCat(r, cat));
  const ready = inTab.filter(canMake).length;
  // the picked recipe stays listed when its last materials are used, so a second tap cannot land on another recipe
  const shown = readyOnly ? inTab.filter((r) => canMake(r) || r.key === selKey) : inTab;
  const carried = carriedCounts(hud.items);
  const sel = shown.find((r) => r.key === selKey) ?? shown.find(canMake) ?? shown[0] ?? null;
  const max = sel && !sel.up && sel.c.ok ? Math.min(craftableTimes(sel.c.inputs), sel.c.limit ?? Infinity) : 1;
  const n = Math.min(qty, max);

  const craft = async (id: string, times: number) => {
    setSelKey(id);
    setBusy(true);
    try {
      await api.craft(id, times);
    } finally {
      setBusy(false);
      setQty(1);
    }
  };
  const pick = (key: string) => {
    setSelKey(key);
    setQty(1);
  };

  return (
    <div className="vm-bag vm-pack vm-craftbook">
      <div className="vm-bag-cats vm-scroll" role="group" aria-label="Recipe categories">
        {CRAFT_CATS.map(([c, label, icon]) => (
          <button key={c} type="button" className={cat === c ? "on" : ""} aria-pressed={cat === c} onClick={() => { setCat(c); setSelKey(null); setQty(1); }}>
            {icon ? <ItemIcon id={icon} size={22} /> : <CraftingIcon name={c === "all" ? "anvil" : "guarded-tower"} size={20} />}
            <span>{label}</span>
            <em>{rows.filter((r) => inCat(r, c)).length}</em>
          </button>
        ))}
      </div>
      <div className="vm-crafts vm-scroll">
        <div className="vm-craft-show" role="group" aria-label="Show recipes">
          {([[false, "All", inTab.length], [true, "Craftable now", ready]] as const).map(([only, label, count]) => (
            <button key={label} type="button" className={readyOnly === only ? "on" : ""} aria-pressed={readyOnly === only} aria-label={`${label}, ${countLabel(count, "recipe")}`} onClick={() => { setReadyOnly(only); setSelKey(null); setQty(1); }}>
              {label} <em>{count}</em>
            </button>
          ))}
        </div>
        {shown.map((r) => {
          if (r.up) {
            const station = { ...r.u, cost: costLabel(r.u.inputs) };
            return (
              <div key={r.key} className={`vm-craft${r.u.ok ? " ok" : ""}${sel?.key === r.key ? " on" : ""}`}>
                <button type="button" className="vm-craft-pick" aria-pressed={sel?.key === r.key} onClick={() => pick(r.key)}>
                  <span className="vm-craft-glyph"><CraftingIcon name="guarded-tower" size={26} /></span>
                  <span className="vm-craft-text"><b>{r.u.name} · Tier {r.u.tier}</b><MaterialSummary inputs={r.u.inputs} /></span>
                </button>
                <button className="vm-mbtn small primary" aria-label={`Upgrade ${station.name} to Tier 2: ${station.cost}${station.ok ? "" : hud.home?.busy ? ", busy" : ", not enough materials"}`} disabled={!r.u.ok || busy} onClick={() => api.upgradeStation(r.u.key)}>Upgrade to Tier 2</button>
              </div>
            );
          }
          const c = { ...r.c, have: costLabel(r.c.inputs) };
          const station = r.station;
          const state = craftState(r.c), own = carried(r.c.out);
          return (
            <div key={r.key} className={`vm-craft${r.c.ok ? " ok" : ""}${sel?.key === r.key ? " on" : ""}`}>
              <button type="button" className="vm-craft-pick" aria-pressed={sel?.key === r.key} onClick={() => pick(r.key)}>
                <ItemIcon id={r.c.out} size={40} />
                <span className="vm-craft-text">
                  <span className="vm-craft-tags"><b>{r.c.name}</b><i className={`is-${state.kind}`}>{state.text}</i>{own.count > 0 && <i>{carriedText(own)}</i>}</span>
                  <MaterialSummary inputs={r.c.inputs} />
                  <em className={r.c.can ? "" : "need"}>{r.c.stationLock ?? station}</em>
                  {r.c.locked && <em className="need">Unlocks at level {r.c.level}</em>}
                </span>
              </button>
              <button className="vm-mbtn small primary" aria-label={`Craft ${c.name}: ${c.have}${c.stationLock ? `. ${c.stationLock}` : c.locked ? `. Unlocks at level ${c.level}` : c.ok ? "" : !c.can ? `. Needs ${station}` : c.limit === 0 ? ". Healing items full" : ". Not enough materials"}`} disabled={!r.c.ok || busy} onClick={() => { pick(r.key); void craft(r.c.id, 1); }}>Craft</button>
            </div>
          );
        })}
        {shown.length === 0 && <p className="vm-sub">{inTab.length ? "Nothing here can be made right now. Gather materials, or switch to All to see what each recipe needs." : rows.length ? "No recipes in this category yet." : "Your crafting book is empty. Gather the ingredients to discover a recipe."}</p>}
        {craftsHidden > 0 && <p className="vm-sub vm-craft-hidden">{countLabel(craftsHidden, "recipe")} undiscovered. Find new materials to reveal them.</p>}
      </div>
      <section className="vm-detail vm-craft-detail" aria-label="Recipe details" key={sel?.key}>
        {!sel ? (
          <p className="vm-sub">Select a recipe to see it here.</p>
        ) : sel.up ? (
          <>
            <div className="vm-craft-info vm-scroll">
              <div className="vm-detail-head">
                <div className="vm-detail-art"><CraftingIcon name="guarded-tower" size={64} /></div>
                <div><h3>{sel.u.name}</h3><p className="vm-rarity">Homestead station · Tier {sel.u.tier} to 2</p></div>
              </div>
              <Needs inputs={sel.u.inputs} />
            </div>
            <div className="vm-craft-act">
              <button className="vm-mbtn primary vm-craft-go" disabled={!sel.u.ok || busy} onClick={() => api.upgradeStation(sel.u.key)}>Upgrade to Tier 2</button>
            </div>
          </>
        ) : (
          <>
            <div className="vm-craft-info vm-scroll">
              <div className="vm-detail-head">
                <div className="vm-detail-art" style={{ borderColor: PLAY_ITEMS[sel.c.out] && PLAY_ITEMS[sel.c.out].rarity !== "common" ? RARITY_COLOR[PLAY_ITEMS[sel.c.out].rarity as Rarity] : undefined }}>
                  <ItemIcon id={sel.c.out} size={84} />
                </div>
                <div>
                  <h3 style={{ color: PLAY_ITEMS[sel.c.out] ? RARITY_COLOR[PLAY_ITEMS[sel.c.out].rarity as Rarity] : undefined }}>{sel.c.name}</h3>
                  {PLAY_ITEMS[sel.c.out] && <p className="vm-rarity">{PLAY_ITEMS[sel.c.out].rarity} · tier {PLAY_ITEMS[sel.c.out].tier}</p>}
                  <p className="vm-craft-own" role="status">{carriedText(carried(sel.c.out))}</p>
                </div>
              </div>
              {DESCRIPTIONS[sel.c.out] && <p className="vm-detail-desc">{DESCRIPTIONS[sel.c.out]}</p>}
              <Needs inputs={sel.c.inputs} quantity={n} />
              <p className={`vm-craft-where${sel.c.can ? "" : " need"}`}>{sel.c.station === "hand" ? STATION_NAMES.hand : `${sel.c.can ? "At" : "Needs"} ${sel.station}`}</p>
              {sel.c.stationLock && <p className="vm-craft-where need">{sel.c.stationLock}</p>}
              {sel.c.locked && <p className="vm-craft-where need">Unlocks at level {sel.c.level}</p>}
              {sel.c.limit === 0 && <p className="vm-craft-where need">Not enough room for more healing items.</p>}
            </div>
            <div className="vm-craft-act">
              <div className="vm-qty" role="group" aria-label="Quantity">
                <button type="button" aria-label="One fewer" disabled={!sel.c.ok || n <= 1 || busy} onClick={() => setQty(n - 1)}><CraftingIcon name="minus" size={20} /></button>
                <output aria-live="polite">{n}</output>
                <button type="button" aria-label="One more" disabled={!sel.c.ok || n >= max || busy} onClick={() => setQty(n + 1)}><CraftingIcon name="plus" size={20} /></button>
              </div>
              <button className="vm-mbtn primary vm-craft-go" disabled={!sel.c.ok || busy} onClick={() => void craft(sel.c.id, n)}>
                {busy ? "Crafting…" : n > 1 ? `Craft ${n}` : "Craft"}
              </button>
            </div>
          </>
        )}
      </section>
    </div>
  );
}

type Inputs = Craft["inputs"];

function costLabel(inputs: Inputs) {
  return inputs.map(({ id, n, have }) => `${nameOf(id)} ${have}/${n}`).join(" · ");
}

function MaterialSummary({ inputs }: { inputs: Inputs }) {
  return (
    <span className="vm-craft-mats">
      {inputs.map(({ id, n, have }) => (
        <span key={id} className={have >= n ? "has" : "miss"}>
          <ItemIcon id={id} size={16} /><span>{nameOf(id)} {have}/{n}</span>
        </span>
      ))}
    </span>
  );
}

function Needs({ inputs, quantity = 1 }: { inputs: Inputs; quantity?: number }) {
  return (
    <div className="vm-needs">
      <p className="vm-needs-title">Required materials</p>
      <ul>
        {inputs.map((input) => ({ ...input, n: input.n * quantity })).map((i) => (
          <li key={i.id} className={i.have >= i.n ? "has" : "miss"}>
            <ItemIcon id={i.id} size={22} />
            <span>{nameOf(i.id)}</span>
            <b>{i.have}/{i.n}</b>
            <i aria-label={i.have >= i.n ? "enough" : `${i.n - i.have} missing`}>{i.have >= i.n ? <CraftingIcon name="check-mark" size={12} /> : `−${i.n - i.have}`}</i>
          </li>
        ))}
      </ul>
    </div>
  );
}
