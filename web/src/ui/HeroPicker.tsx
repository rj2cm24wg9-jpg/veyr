import { useEffect, useRef, useState } from "react";
import type { GameApi, Look } from "../game/Game";
import type { StackJson } from "../net/realm";
import { PICKABLE, heroOf } from "../game/heroes";
import { ARCHER_GREEN, BODY_NAMES, COATS, HAIRS, HAIR_STYLES, SKINS, heroLook } from "../game/look";
import { FirstStep } from "./HeroJourney";
import { Turntable, clampZoom, wheelZoom } from "./turntable";

/**
 * CHAR-HEROES: the hero selection screen. The chosen hero stands as the live 3D model on the
 * title scene (Game.create / preview: the same rig the world draws, so what is picked here is
 * what walks into Hearthfen and what other players see). Previous and next step through the
 * roster; off the panel, drag turns the hero and the wheel or a pinch zooms. Appearance only: every hero levels,
 * fights and wears armour alike.
 *
 * `edit` changes an existing character's look (their gear stays on the preview and on the
 * character: Online's "Appearance" action, saved by vm_set_look); `new` also asks for a name.
 */
const hex = (c: number) => "#" + c.toString(16).padStart(6, "0");
const ROMAN = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI", "XII"];
/** "Ser Hallam Voss" is Hallam, "The Unmarked" is Unmarked */
const shortName = (n: string) => n.replace(/^(Ser|Brother|The) /, "").split(" ")[0];
/** the player's own character: no hero, so the build, hair, beard and coat are theirs to choose */
const UNMARKED = { id: "unmarked", name: "The Unmarked", title: "No class, no mark", blurb: "The seals do not know you. Make them your own.", colours: [ARCHER_GREEN, ...COATS.slice(1)], colourSlot: "coat" } as const;
const entry = (i: number) => heroOf(i) ?? UNMARKED;
const STYLES = HAIR_STYLES.map((s) => (s === "bald" ? "Shaved" : s[0].toUpperCase() + s.slice(1)));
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
  /** the look to start on (a character's own when editing); one from before the roster is the Unmarked */
  initial?: Look;
  /** the character's gear, kept on the preview when editing */
  items?: StackJson[];
  charName?: string;
  back: () => void;
  onConfirm: (name: string, look: Look) => void | Promise<void>;
  error?: string;
}) {
  const start = initial ?? heroLook(PICKABLE[0]);
  const [look, setLook] = useState<Look>(start);
  const [name, setName] = useState(charName);
  const [busy, setBusy] = useState(false);
  const [localErr, setLocalErr] = useState("");
  const [zoom, setZoom] = useState(0);
  // several moves can land before a redraw, so the live value is kept outside the state
  const zoomAt = useRef(0);
  const zoomTo = (z: number) => {
    zoomAt.current = clampZoom(z);
    setZoom(zoomAt.current);
    api.zoomPreview(zoomAt.current);
  };
  const [light, setLight] = useState<"day" | "dusk">("day");
  useEffect(() => {
    api.lightPreview(light);
    return () => api.lightPreview("day");
  }, [api, light]);
  const title = mode === "new" ? "Choose your hero" : `Appearance · ${charName}`;
  const needsName = mode === "new" && !name.trim();
  // until there is a name the main button asks for one, and leads to the box: on a phone it is below the fold
  const confirmText = mode === "edit" ? "Save appearance" : needsName ? "Name your hero" : "Create";
  const nameBox = useRef<HTMLInputElement>(null);
  const own = !heroOf(look.hero);
  const cur = own ? -1 : look.hero!;
  // a character saved with a hero not on offer keeps its place while it is edited
  const [picks] = useState(() => (PICKABLE.includes(cur) ? PICKABLE : [cur, ...PICKABLE]));
  const idx = picks.indexOf(cur);
  const hero = entry(cur);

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
    setLook(heroLook(picks[(idx + d + picks.length) % picks.length]));
    api.spinPreview(0);
  };
  const choose = (n: number) => {
    if (n !== idx) setLook(heroLook(picks[n]));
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

  const table = useRef(new Turntable());
  const onDown = (e: React.PointerEvent) => {
    if ((e.target as HTMLElement).closest("button, input, a, .vm-hero-panel")) return;
    table.current.down({ id: e.pointerId, x: e.clientX, y: e.clientY });
  };
  const onMove = (e: React.PointerEvent) => {
    const m = table.current.move({ id: e.pointerId, x: e.clientX, y: e.clientY });
    if (m?.turn) api.spinPreview(m.turn);
    if (m?.zoom) zoomTo(zoomAt.current + m.zoom);
  };
  const onUp = (e: React.PointerEvent) => table.current.up(e.pointerId);

  const confirm = async () => {
    if (busy) return;
    if (needsName) {
      // already in the box and still no name: say so
      if (document.activeElement === nameBox.current) setLocalErr("Give your character a name.");
      nameBox.current?.focus({ preventScroll: true });
      nameBox.current?.scrollIntoView({ block: "center" });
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
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onWheel={(e) => {
        if ((e.target as HTMLElement).closest(".vm-hero-panel")) return;
        zoomTo(wheelZoom(zoomAt.current, e.deltaY));
      }}
      onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} onPointerLeave={onUp}>
      <div className="vm-creator-panel vm-scroll vm-hero-panel">
        <div className="vm-hero-kicker">
          {title}
          <span>
            {idx + 1} / {picks.length}
          </span>
        </div>
        <h2 className="vm-hero-name" aria-live="polite">
          {hero.name}
        </h2>
        <div className="vm-hero-title">{hero.title}</div>
        <p className="vm-hero-blurb">{hero.blurb}</p>
        {mode === "new" && <FirstStep />}
        <div className="vm-hero-roster" role="listbox" aria-label="Heroes">
          {picks.map(entry).map((h, i) => (
            <button key={h.id} role="option" aria-selected={i === idx} className={i === idx ? "on" : ""} onClick={() => choose(i)} title={h.name}>
              <i>{ROMAN[i]}</i>
              <span>{shortName(h.name)}</span>
            </button>
          ))}
        </div>
        {own && (
          <>
            <div className="vm-field">
              <label>Build</label>
              <div className="vm-seg" role="group" aria-label="Build">
                {BODY_NAMES.map((b, i) => (
                  <button key={b} className={look.body === i ? "on" : ""} aria-pressed={look.body === i} onClick={() => set({ body: i as Look["body"] })}>
                    {b}
                  </button>
                ))}
              </div>
            </div>
            <div className="vm-field">
              <label>Hair</label>
              <div className="vm-seg" role="group" aria-label="Hair style">
                {STYLES.map((s, i) => (
                  <button key={s} className={look.hair === i ? "on" : ""} aria-pressed={look.hair === i} onClick={() => set({ hair: i as Look["hair"] })}>
                    {s}
                  </button>
                ))}
              </div>
            </div>
            <div className="vm-field">
              <label>Beard</label>
              <div className="vm-seg" role="group" aria-label="Beard">
                <button className={look.beard === 0 ? "on" : ""} aria-pressed={look.beard === 0} onClick={() => set({ beard: 0 })}>
                  Clean-shaven
                </button>
                <button className={look.beard === 1 ? "on" : ""} aria-pressed={look.beard === 1} onClick={() => set({ beard: 1 })}>
                  Bearded
                </button>
              </div>
              <p className="vm-hero-note">Your hood covers your hair and beard.</p>
            </div>
          </>
        )}
        <div className="vm-field">
          <label>{SLOT_LABEL[hero.colourSlot]}</label>
          <div className="vm-swatches" role="group" aria-label={SLOT_LABEL[hero.colourSlot]}>
            {hero.colours.map((c, i) => (
              <button key={c} className={look.coat === i ? "on" : ""} style={{ background: hex(c) }} onClick={() => set({ coat: i })} aria-label={SLOT_LABEL[hero.colourSlot] + " colour " + (i + 1)} aria-pressed={look.coat === i} />
            ))}
          </div>
        </div>
        <div className="vm-hero-two">
          <div className="vm-field">
            <label>Skin</label>
            <div className="vm-swatches small" role="group" aria-label="Skin">
              {SKINS.map((c, i) => (
                <button key={c} className={look.skin === i ? "on" : ""} style={{ background: hex(c) }} onClick={() => set({ skin: i })} aria-label={"skin " + (i + 1)} aria-pressed={look.skin === i} />
              ))}
            </div>
          </div>
          <div className="vm-field">
            <label>Hair colour</label>
            <div className="vm-swatches small" role="group" aria-label="Hair colour">
              {HAIRS.map((c, i) => (
                <button key={c} className={look.hairColor === i ? "on" : ""} style={{ background: hex(c) }} onClick={() => set({ hairColor: i })} aria-label={"hair colour " + (i + 1)} aria-pressed={look.hairColor === i} />
              ))}
            </div>
          </div>
        </div>
        {mode === "new" && (
          <div className="vm-field">
            <label htmlFor="vm-creator-name">Name</label>
            <input
              ref={nameBox}
              id="vm-creator-name"
              value={name}
              maxLength={18}
              placeholder="Name your character"
              enterKeyHint="go"
              onChange={(e) => {
                setName(e.target.value);
                setLocalErr("");
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.nativeEvent.isComposing) void confirm();
              }}
            />
          </div>
        )}
        <p className="vm-hero-note">Appearance only. Everyone levels, fights and wears armour the same way, and you can change it later from your character list.</p>
        <div className="vm-creator-actions" style={{ flexWrap: "wrap" }}>
          {/* with the buttons, which stay in view, so a refusal is never below the fold */}
          {(error || localErr) && (
            <div style={{ flex: "1 0 100%" }}>
              <p className="vm-err" role="alert">{error || localErr}</p>
            </div>
          )}
          <button className="vm-mbtn" onClick={back}>
            Back
          </button>
          <button className="vm-mbtn primary" disabled={busy} aria-label={`${confirmText}${busy ? ", working" : needsName ? ", give your character a name first" : ""}`} onClick={confirm}>
            {busy ? "…" : confirmText}
          </button>
        </div>
      </div>
      <div className="vm-hero-stage">
        <button className="vm-hero-arrow prev" onClick={() => go(-1)} aria-label="Previous hero">
          ‹
        </button>
        <button className="vm-hero-arrow next" onClick={() => go(1)} aria-label="Next hero">
          ›
        </button>
        <div className="vm-hero-light" role="group" aria-label="Preview light">
          {(["day", "dusk"] as const).map((l) => (
            <button key={l} aria-pressed={light === l} onClick={() => setLight(l)}>
              {l === "day" ? "Daylight" : "Dusk"}
            </button>
          ))}
        </div>
        <button className="vm-hero-zoom" onClick={() => zoomTo(zoom > 0.5 ? 0 : 1)} aria-pressed={zoom > 0.5}>
          {zoom > 0.5 ? "Full figure" : "Close-up"}
        </button>
        {mode === "new" && !needsName ? (
          // the hero answers to the name as it is typed
          <div className="vm-hero-hint" style={{ fontSize: 22, letterSpacing: "0.05em", textTransform: "none", color: "var(--gold)" }}>{name.trim()}</div>
        ) : (
        <div className="vm-hero-hint">{window.matchMedia("(pointer: coarse)").matches ? "Drag to turn · pinch to zoom" : "Drag to turn · scroll to zoom · ← → to browse"}</div>
        )}
      </div>
    </div>
  );
}
