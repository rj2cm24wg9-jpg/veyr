import { STATION_NAMES, type Station } from "../game/data/zones";
import { countLabel } from "./countLabel";
import { craftDetailLabel } from "./craftDetailLabel";
import { craftMissing } from "./craftMissing";
import { craftQtyLabel } from "./craftQtyLabel";
import { useEffect, useRef, useState } from "react";
import type { GameApi, Hud } from "../game/Game";
import { DESCRIPTIONS, PLAY_ITEMS, RARITY_COLOR, type Rarity } from "../game/data/items.ts";
import { ItemIcon } from "./icons";
import { PadButton } from "./PadGlyph";
import { PadY } from "./PadBench";
import { nextQty } from "./padBench.ts";
import { CraftingIcon } from "./CraftingIcon";
import { CRAFT_CATS, craftCategory, craftableTimes, craftLockNote, type CraftCat } from "./craftCategory.ts";
import { homesteadHint, levelHint, levelProgress, materialHint, nextStep, ownedNote, stationHint, type Seeker } from "./materialHint.ts";
import { craftLockProgress } from "./craftLockProgress.ts";
import { craftPadGuide, type CraftPadAct } from "./craftPadGuide";
import { handBackAfterUpgrade, type ToolUpgrade } from "../game/play/tool-upgrade.ts";

type Craft = Hud["crafts"][number];
type Upgrade = Hud["stationUpgrades"][number];
type Row = { key: string; up: false; c: Craft; station: string } | { key: string; up: true; u: Upgrade };

const nameOf = (id: string) => PLAY_ITEMS[id]?.name ?? id;

export function Crafting({ api, hud }: { api: GameApi; hud: Hud }) {
  const [cat, setCat] = useState<CraftCat>("all");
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
  const shown = rows.filter((r) => inCat(r, cat));
  const sel = shown.find((r) => r.key === selKey) ?? shown.find((r) => (r.up ? r.u.ok : r.c.ok)) ?? shown[0] ?? null;
  const max = sel && !sel.up && sel.c.ok ? Math.min(craftableTimes(sel.c.inputs), sel.c.limit ?? Infinity) : 1;
  const n = Math.min(qty, max);
  const qtyLabel = craftQtyLabel(n, max);
  const detailUpgradeLabel = sel?.up
    ? craftDetailLabel({
        kind: "upgrade",
        name: sel.u.name,
        cost: costLabel(sel.u.inputs),
        ok: sel.u.ok,
        homeBusy: !!hud.home?.busy,
        busy,
      })
    : "";
  const detailCraftLabel = sel && !sel.up
    ? craftDetailLabel({
        kind: "craft",
        name: sel.c.name,
        cost: costLabel(sel.c.inputs),
        station: sel.station,
        stationLock: sel.c.stationLock,
        locked: sel.c.locked,
        level: sel.c.level,
        ok: sel.c.ok,
        can: sel.c.can,
        limit: sel.c.limit,
        busy,
      })
    : "";
  const selLock = sel && !sel.up ? craftLockNote(sel.c, sel.station) : null;
  const seeker: Seeker = { zone: hud.zone, items: hud.items, crowns: hud.crowns };
  // a tool you already carry: lead with the next rung instead of where to make a second one
  let nextId = "";
  const step = sel && !sel.up ? nextStep(sel.c.out, seeker, (id) => { nextId = id; const c = crafts.find((r) => r.id === id && r.locked); return c ? levelHint(c.level, hud) : null; }) : null;
  // standing at its station already: "here", not the name of somewhere to walk to
  const there = crafts.find((r) => r.id === nextId && r.can && r.station !== "hand");
  const where = there && stationHint(there.station, hud.zone);
  const next = step && where ? step.replace(` at ${where}`, " here") : step;
  // away from the station: which one to walk to (homestead pieces say their own piece)
  const goTo = sel && !sel.up && !sel.c.can && !sel.c.stationLock && !sel.c.stationNeed ? stationHint(sel.c.station, hud.zone) : null;
  // a homestead recipe locked only for want of the piece (a level or realm lock says so itself)
  const home = sel && !sel.up && sel.c.stationNeed && sel.c.stationLock === `Requires ${sel.c.stationNeed}` ? homesteadHint(sel.c.stationNeed, hud.stationUpgrades.map((u) => u.name)) : null;
  const walk = home ?? (goTo && `Craft this at ${goTo}`);
  const lock = sel && !sel.up && sel.c.locked ? levelProgress(sel.c.level, hud, hud.objective) : null;
  const lockBar = lock && lock.part !== null ? craftLockProgress(lock.part, lock.bar) : null;
  // with every material in hand the level is what stands in the way, so how to earn it leads the panel
  const lockFirst = !!lock && !next && !!sel && !sel.up && sel.c.inputs.every((i) => i.have >= i.n);
  // with every material in hand the walk is the next step, so it leads the panel
  const walkFirst = !!walk && !!sel && !sel.up && sel.c.inputs.every((i) => i.have >= i.n);

  const owned = sel && !sel.up ? ownedNote(sel.c.out, hud.items) : null;
  // already carried and nothing to make a second from: no shopping list
  const done = !!owned && !!sel && !sel.up && sel.c.inputs.some((i) => i.have < i.n);

  // carried but not in use: one tap from here, where the greyed Craft button would sit
  // armour is worn once, so a second never stands in the way; a weapon can still be an ingredient, so only when short
  const spare = owned === "Yours: in your bag" && sel && !sel.up && (done || PLAY_ITEMS[sel.c.out]?.kind === "armour") ? hud.items.find((i) => i.id === sel.c.out) : undefined;

  // the held tool can go into its own upgrade (stone pick into copper pick): hand the new one back
  const upgrade = useRef<ToolUpgrade | null>(null);
  useEffect(() => {
    const uid = upgrade.current && handBackAfterUpgrade(upgrade.current, hud.items);
    if (!uid) return;
    upgrade.current = null;
    api.use(uid);
  }, [hud.items, api]);

  // once the new piece has landed, its row is brought fully into view (a phone list cuts the last one)
  const list = useRef<HTMLDivElement>(null);
  const made = useRef<typeof hud.items | null>(null);
  useEffect(() => {
    if (busy || !made.current || made.current === hud.items) return;
    made.current = null;
    list.current?.querySelector(".vm-craft.on")?.scrollIntoView({ block: "nearest" });
  }, [busy, hud.items]);

  // defence as it stood before the last Craft or Wear it, so the card can say what that did
  const [was, setWas] = useState<{ key: string; defence: number } | null>(null);
  const change = was && sel?.key === was.key && was.defence !== hud.defence && owned === "Yours: you are wearing it" ? was : null;

  // X presses the detail button, A steps minus or plus, B leaves. Say so on a controller.
  const padAct: CraftPadAct = !sel
    ? "none"
    : sel.up
      ? (sel.u.ok && !busy ? "upgrade" : "none")
      : spare
        ? (PLAY_ITEMS[sel.c.out]?.kind === "armour" ? "wear" : "equip")
        : (sel.c.ok && !busy ? "craft" : "none");
  const padGuide = craftPadGuide(hud.pad, padAct, padAct === "craft" && !owned && max > 1);
  const padLine = padGuide ? <p className="vm-sub">{padGuide}</p> : null;

  const craft = async (id: string, times: number) => {
    setWas({ key: id, defence: hud.defence });
    made.current = hud.items;
    const recipe = crafts.find((c) => c.id === id);
    upgrade.current = recipe ? { before: hud.items, made: recipe.out, inputs: recipe.inputs.map((i) => i.id) } : null;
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
    setWas(null);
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
      <div className="vm-crafts vm-scroll" ref={list}>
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
          // gear already carried and short of a second: the row says it is yours, not what is missing
          const yours = r.c.inputs.some((i) => i.have < i.n) ? ownedNote(r.c.out, hud.items) : null;
          return (
            <div key={r.key} className={`vm-craft${r.c.ok ? " ok" : ""}${sel?.key === r.key ? " on" : ""}`}>
              <button type="button" className="vm-craft-pick" aria-pressed={sel?.key === r.key} onClick={() => pick(r.key)}>
                <ItemIcon id={r.c.out} size={40} />
                <span className="vm-craft-text">
                  <b>{r.c.name}</b>
                  {yours ? <span className="vm-craft-mats vm-craft-owned" style={{ color: "var(--gold)" }}>✓ {yours}</span> : <MaterialSummary inputs={r.c.inputs} />}
                  <em className={r.c.can ? "" : "need"}>{craftLockNote(r.c) ?? station}</em>
                  {r.c.locked && <em className="need">Unlocks at level {r.c.level}</em>}
                </span>
              </button>
              <button className="vm-mbtn small primary" aria-label={`Craft ${c.name}: ${c.have}${c.stationLock ? `. ${c.stationLock}` : c.locked ? `. Unlocks at level ${c.level}` : c.ok ? "" : !c.can ? `. Needs ${station}` : c.limit === 0 ? ". Healing items full" : ". Not enough materials"}`} disabled={!r.c.ok || busy} onClick={() => { pick(r.key); void craft(r.c.id, 1); }}>Craft</button>
            </div>
          );
        })}
        {shown.length === 0 && <p className="vm-sub">{rows.length ? "No recipes in this category yet." : "Your crafting book is empty. Gather the ingredients to discover a recipe."}</p>}
        {craftsHidden > 0 && <p className="vm-sub vm-craft-hidden">{countLabel(craftsHidden, "recipe")} undiscovered. Find new materials to reveal them.</p>}
      </div>
      <section className="vm-detail vm-craft-detail" aria-label="Recipe details" key={sel?.key}>
        {!sel ? (
          <>
            <p className="vm-sub">Select a recipe to see it here.</p>
            {padLine}
          </>
        ) : sel.up ? (
          <>
            <div className="vm-craft-info vm-scroll">
              <div className="vm-detail-head">
                <div className="vm-detail-art"><CraftingIcon name="guarded-tower" size={64} /></div>
                <div><h3>{sel.u.name}</h3><p className="vm-rarity">Homestead station · Tier {sel.u.tier} to 2</p></div>
              </div>
              <Needs inputs={sel.u.inputs} seeker={seeker} />
            </div>
            {padLine}
            <div className="vm-craft-act">
              <button className="vm-mbtn primary vm-craft-go" aria-label={detailUpgradeLabel} disabled={!sel.u.ok || busy} onClick={() => api.upgradeStation(sel.u.key)}>Upgrade to Tier 2</button>
            </div>
          </>
        ) : (
          <>
            {/* short of something, the panel closes up so two sources fit a phone */}
            <div className="vm-craft-info vm-scroll" style={sel.c.ok ? undefined : { gap: 4, paddingBlock: 6 }}>
              <div className="vm-detail-head">
                <div className="vm-detail-art" style={{ borderColor: PLAY_ITEMS[sel.c.out] && PLAY_ITEMS[sel.c.out].rarity !== "common" ? RARITY_COLOR[PLAY_ITEMS[sel.c.out].rarity as Rarity] : undefined }}>
                  <ItemIcon id={sel.c.out} size={84} />
                </div>
                <div>
                  <h3 style={{ color: PLAY_ITEMS[sel.c.out] ? RARITY_COLOR[PLAY_ITEMS[sel.c.out].rarity as Rarity] : undefined }}>{sel.c.name}</h3>
                  {/* a locked recipe gives this line to the level bar: a phone has no room for both */}
                  {owned && <p className={`vm-craft-where vm-craft-owned${change && hud.defence < change.defence ? " need" : ""}`} style={change && hud.defence < change.defence ? undefined : { color: "var(--gold)" }} role="status">✓ {change ? `Worn: defence ${change.defence} → ${hud.defence}` : owned}</p>}
                  {PLAY_ITEMS[sel.c.out] && !owned && !(lock && !next) && <p className="vm-rarity">{PLAY_ITEMS[sel.c.out].rarity} · tier {PLAY_ITEMS[sel.c.out].tier}</p>}
                  {/* beside the picture there is height to spare, so this costs the hints below nothing */}
                {lock && !next && (
                  <div className="vm-craft-level">
                    <p className="vm-craft-where need">{lock.bar}</p>
                    {lockBar && <div role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={lockBar.percent} aria-label={lockBar.label} style={{ height: 4, background: "rgba(255,255,255,0.14)" }}><div style={{ width: `${lockBar.percent}%`, height: "100%", background: "var(--gold)" }} /></div>}
                  </div>
                )}
                </div>
              </div>
              {/* short of something: what to fetch comes above the flavour text, where a phone can see it */}
              {next && <p className="vm-craft-where vm-craft-next" style={{ color: "var(--gold)" }}>{next}</p>}
              {lockFirst && <p className="vm-craft-where need vm-craft-earn">{lock.earn}</p>}
              {walkFirst && !next && <p className="vm-craft-where need">{walk}</p>}
              {/* carried already: what it is reads before what another would cost */}
              {owned && DESCRIPTIONS[sel.c.out] && <p className="vm-detail-desc">{DESCRIPTIONS[sel.c.out]}</p>}
              {!done && <Needs inputs={sel.c.inputs} quantity={n} seeker={next ? undefined : seeker} />}
              {!owned && DESCRIPTIONS[sel.c.out] && <p className="vm-detail-desc">{DESCRIPTIONS[sel.c.out]}</p>}
              {/* carried and standing at its station: there is nowhere to send anyone */}
              {!walkFirst && !next && !(owned && sel.c.can && sel.c.station !== "hand") && <p className={`vm-craft-where${sel.c.can ? "" : " need"}`}>{sel.c.station === "hand" ? STATION_NAMES.hand : walk ?? `${sel.c.can ? "At" : "Needs"} ${sel.station}`}</p>}
              {selLock && !home && !(lock && selLock.startsWith("Unlocks")) && <p className="vm-craft-where need">{selLock}</p>}
              {lock && !next && !lockFirst && <p className="vm-craft-where need vm-craft-earn">{lock.earn}</p>}
              {sel.c.limit === 0 && <p className="vm-craft-where need">Not enough room for more healing items.</p>}
            </div>
            {padLine}
            <div className="vm-craft-act">
              {/* short of something there is nothing to count, and a phone needs the room for where to get it */}
              {/* nor for gear already carried: a second is made one at a time, and the card needs the height */}
              {sel.c.ok && !owned && <div className="vm-qty" role="group" aria-label={qtyLabel.label}>
                <button type="button" aria-label="One fewer" disabled={n <= 1 || busy} onClick={() => setQty(n - 1)}><CraftingIcon name="minus" size={20} /></button>
                <output aria-live="polite">{qtyLabel.text}</output>
                <button type="button" aria-label="One more" disabled={n >= max || busy} onClick={() => setQty(n + 1)}><CraftingIcon name="plus" size={20} /></button>
                {hud.pad && max > 1 && <span className="vm-sub vm-qty-pad"><PadButton code={3} /> More<PadY press={() => { if (!busy) setQty(nextQty(n, max)); }} /></span>}
              </div>}
              {spare ? (
                <button type="button" className="vm-mbtn primary vm-craft-go vm-craft-equip" onClick={() => { setSelKey(sel.key); setWas({ key: sel.key, defence: hud.defence }); api.equip(spare.uid); }}>{PLAY_ITEMS[sel.c.out]?.kind === "armour" ? "Wear it" : "Equip"}</button>
              ) : (
                <button className="vm-mbtn primary vm-craft-go" aria-label={detailCraftLabel} disabled={!sel.c.ok || busy} onClick={() => { setSelKey(sel.key); void craft(sel.c.id, n); }}>
                  {busy ? "Crafting…" : n > 1 ? `Craft ${n}` : "Craft"}
                </button>
              )}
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

function Needs({ inputs, quantity = 1, seeker }: { inputs: Inputs; quantity?: number; seeker?: Seeker }) {
  // the rows say each gap; this line adds them for the quantity on the card
  const missing = craftMissing(inputs, quantity);
  return (
    <div className="vm-needs" style={missing.kinds > 0 ? { paddingBlock: 3 } : undefined}>
      <p className="vm-needs-title">Required materials</p>
      <p className={missing.kinds > 0 ? "vm-craft-where need" : "vm-craft-where"} aria-live="polite" aria-atomic="true">{missing.label}</p>
      <ul>
        {/* what is missing comes first, so every "where to get it" sits together at the top */}
        {inputs.map((input) => ({ ...input, n: input.n * quantity })).sort((a, b) => Number(a.have >= a.n) - Number(b.have >= b.n)).map((i) => (
          <li key={i.id} className={i.have >= i.n ? "has" : "miss"} style={{ rowGap: 0 }}>
            <ItemIcon id={i.id} size={22} />
            <span>{nameOf(i.id)}</span>
            <b>{i.have}/{i.n}</b>
            <i aria-label={i.have >= i.n ? "enough" : `${i.n - i.have} missing`}>{i.have >= i.n ? <CraftingIcon name="check-mark" size={12} /> : `−${i.n - i.have}`}</i>
            {i.have < i.n && seeker && materialHint(i.id, seeker) && <small className="vm-need-where" style={{ gridColumn: "2 / -1", color: "var(--bone)", lineHeight: 1.2 }}>{materialHint(i.id, seeker)}</small>}
          </li>
        ))}
      </ul>
    </div>
  );
}
