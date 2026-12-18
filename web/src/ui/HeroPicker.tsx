import { useEffect, useRef, useState } from "react";
import type { GameApi, Look } from "../game/Game";
import type { StackJson } from "../net/realm";
import { HEROES, heroOf } from "../game/heroes";
import { HAIRS, SKINS, heroLook } from "../game/look";

/**
 * CHAR-HEROES: the hero selection screen. The chosen hero stands as the live 3D model on the
 * title scene (Game.create / preview: the same rig the world draws, so what is picked here is
 * what walks into Hearthfen and what other players see). Previous and next step through the
 * roster; drag anywhere off the panel to turn the hero. Appearance only: every hero levels,
 * fights and wears armour alike.
 *
 * `edit` changes an existing character's look (their gear stays on the preview and on the
 * character: Online's "Appearance" action, saved by vm_set_look); `new` also asks for a name.
 */
const hex = (c: number) => "#" + c.toString(16).padStart(6, "0");
const ROMAN = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI", "XII"];
/** "Ser Hallam Voss" is Hallam, "Brother Oswin" is Oswin */
const shortName = (n: string) => n.replace(/^(Ser|Brother) /, "").split(" ")[0];
const SLOT_LABEL = { cloak: "Cloak", tabard: "Tabard", coat: "Coat", fur: "Furs", sash: "Sash" } as const;

export function HeroPicker({
  api,
  mode,
  initial,
  items,
  charName = "",
  back,
  onConfirm,
  error = "",
}: {
  api: GameApi;
  mode: "new" | "edit";
  /** the look to start on (a character's own when editing); a look from before the roster starts on the first hero */
  initial?: Look;
  /** the character's gear, kept on the preview when editing */
  items?: StackJson[];
  charName?: string;
  back: () => void;
  onConfirm: (name: string, look: Look) => void | Promise<void>;
  error?: string;
}) {
  const start = initial && heroOf(initial.hero) ? initial : heroLook(0);
  const [look, setLook] = useState<Look>(start);
  const [name, setName] = useState(charName);
  const [busy, setBusy] = useState(false);
  const [localErr, setLocalErr] = useState("");
  const [zoom, setZoom] = useState(0);
  const zoomTo = (z: number) => {
    const c = Math.max(0, Math.min(1, z));
    setZoom(c);
    api.zoomPreview(c);
  };
  const idx = look.hero ?? 0;
  const hero = HEROES[idx];

  // the model is rebuilt from the look on every change; the creator mode itself is entered by the caller
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      api.create(start, items);
      return;
    }
    api.preview(look);
  }, [look]); // eslint-disable-line react-hooks/exhaustive-deps

  const go = (d: number) => {
    const n = (idx + d + HEROES.length) % HEROES.length;
    setLook(heroLook(n));
    api.spinPreview(0);
  };
  const choose = (n: number) => {
    if (n !== idx) setLook(heroLook(n));
  };
  const set = (p: Partial<Look>) => setLook({ ...look, ...p });

  // arrow keys step the roster (not while typing a name)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (/^(INPUT|SELECT|TEXTAREA)$/.test((e.target as HTMLElement)?.tagName)) return;
      if (e.code === "ArrowLeft") go(-1);
      else if (e.code === "ArrowRight") go(1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  /** Drag the hero (anywhere but the panel and buttons) to turn them. */
  const dragX = useRef<number | null>(null);
  const onDown = (e: React.PointerEvent) => {
    if ((e.target as HTMLElement).closest("button, input, a, .vm-hero-panel")) return;
    dragX.current = e.clientX;
  };
  const onMove = (e: React.PointerEvent) => {
    if (dragX.current === null) return;
    const dx = e.clientX - dragX.current;
    dragX.current = e.clientX;
    api.spinPreview(dx * 0.01);
  };
  const onUp = () => {
    dragX.current = null;
  };

  const confirm = async () => {
    if (mode === "new" && !name.trim()) {
      setLocalErr("Give your character a name.");
      return;
    }
    setLocalErr("");
    setBusy(true);
    try {
      await onConfirm(name, look);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="vm-creator vm-heroes"
      onWheel={(e) => {
        if ((e.target as HTMLElement).closest(".vm-hero-panel")) return;
        zoomTo(zoom - e.deltaY * 0.0015);
      }}
      onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} onPointerLeave={onUp}>
      <div className="vm-creator-panel vm-scroll vm-hero-panel">
        <div className="vm-hero-kicker">
          {mode === "new" ? "Choose your hero" : `Appearance · ${charName}`}
          <span>
            {idx + 1} / {HEROES.length}
          </span>
        </div>
        <h2 className="vm-hero-name" aria-live="polite">
          {hero.name}
        </h2>
        <div className="vm-hero-title">{hero.title}</div>
        <p className="vm-hero-blurb">{hero.blurb}</p>
        <div className="vm-hero-roster" role="listbox" aria-label="Heroes">
          {HEROES.map((h, i) => (
            <button key={h.id} role="option" aria-selected={i === idx} className={i === idx ? "on" : ""} onClick={() => choose(i)} title={h.name}>
              <i>{ROMAN[i]}</i>
              <span>{shortName(h.name)}</span>
            </button>
          ))}
        </div>
        <div className="vm-field">
          <label>{SLOT_LABEL[hero.colourSlot]}</label>
          <div className="vm-swatches">
            {hero.colours.map((c, i) => (
              <button key={c} className={look.coat === i ? "on" : ""} style={{ background: hex(c) }} onClick={() => set({ coat: i })} aria-label={SLOT_LABEL[hero.colourSlot] + " colour " + (i + 1)} />
            ))}
          </div>
        </div>
        <div className="vm-hero-two">
          <div className="vm-field">
            <label>Skin</label>
            <div className="vm-swatches small">
              {SKINS.map((c, i) => (
                <button key={c} className={look.skin === i ? "on" : ""} style={{ background: hex(c) }} onClick={() => set({ skin: i })} aria-label={"skin " + (i + 1)} />
              ))}
            </div>
          </div>
          <div className="vm-field">
            <label>Hair</label>
            <div className="vm-swatches small">
              {HAIRS.map((c, i) => (
                <button key={c} className={look.hairColor === i ? "on" : ""} style={{ background: hex(c) }} onClick={() => set({ hairColor: i })} aria-label={"hair colour " + (i + 1)} />
              ))}
            </div>
          </div>
        </div>
        {mode === "new" && (
          <div className="vm-field">
            <label>Name</label>
            <input value={name} maxLength={18} placeholder="Name your character" onChange={(e) => setName(e.target.value)} />
          </div>
        )}
        <p className="vm-hero-note">Appearance only. Every hero levels, fights and wears every armour the same way, and you can change it later from your character list.</p>
        <div className="vm-creator-actions">
          <button className="vm-mbtn" onClick={back}>
            Back
          </button>
          <button className="vm-mbtn primary" disabled={busy || (mode === "new" && !name.trim())} onClick={confirm}>
            {busy ? "…" : mode === "new" ? "Create" : "Save appearance"}
          </button>
        </div>
        {(error || localErr) && <p className="vm-err">{error || localErr}</p>}
      </div>
      <div className="vm-hero-stage">
        <button className="vm-hero-arrow prev" onClick={() => go(-1)} aria-label="Previous hero">
          ‹
        </button>
        <button className="vm-hero-arrow next" onClick={() => go(1)} aria-label="Next hero">
          ›
        </button>
        <button className="vm-hero-zoom" onClick={() => zoomTo(zoom > 0.5 ? 0 : 1)} aria-pressed={zoom > 0.5}>
          {zoom > 0.5 ? "Full figure" : "Close-up"}
        </button>
        <div className="vm-hero-hint">Drag to turn · scroll to zoom · ← → to browse</div>
      </div>
    </div>
  );
}
