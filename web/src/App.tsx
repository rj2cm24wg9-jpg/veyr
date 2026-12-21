import { codes, keyLabel } from "./game/bindings";
import { VIEW_RANGES } from "./game/perspective";
import { useEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { STATION_NAMES, type Station, type ZoneId } from "./game/data/zones";
import { ITEMS, RARITY_COLOR, SET_BONUS, type Kind, type Rarity, type Slot } from "./game/data/items";
import type { GameApi, Hud, Look, Quality } from "./game/Game";
import { LOAD_LIMIT } from "./game/rules";
import { HUNGER_MAX } from "./game/systems/hunger";
import { RANK_NAMES } from "./game/data/marks";
import { STUDY_NAMES } from "./game/data/renown";
import { TALENT_LEVEL_CAP } from "./game/data/talents";
import { BODY_NAMES, COATS as COAT_HEX, HAIRS as HAIR_HEX, HAIR_STYLES, SKINS as SKIN_HEX } from "./game/look";
import { Controls } from "./ui/Controls";
import { Bindings } from "./ui/Bindings";
import { HUD_TEXT_LABEL, HUD_TEXT_SIZES, hudText, setHudText, type HudTextSize } from "./ui/hudText";
import { CraftGlyph, Portrait, QuestTracker } from "./ui/HudParts";
import { clockLabel } from "./ui/hudClock";
import { REF_LAYOUT, useMedia } from "./ui/useMedia";
import { BAG_CATS, bagCategory, inBagCategory, type BagCat } from "./ui/bagCategory";
import { Hotbar } from "./ui/Hotbar";
import { hotbarKey } from "./ui/hotbarKey";
import { countLabel } from "./ui/countLabel";
import { zoneArtUrl } from "./ui/zoneArt";
import { xpFill, xpLabel } from "./ui/xpLabel";
import { compassDist, compassLabel } from "./ui/compassLabel";
import { bagItemLabel } from "./ui/bagItemLabel";
import { ZoneLoading } from "./ui/ZoneLoading";
import { usePanelFocus } from "./ui/usePanelFocus";
import { Homestead } from "./ui/Homestead";
import { Glyph, IconDefs, ItemIcon } from "./ui/icons";
import { Online, PlayerKey, copyText, hasJoinLink } from "./ui/Online";
import { TitleBackdrop } from "./ui/TitleBackdrop";
import { PaintedMap } from "./ui/PaintedMap";
import { Realm } from "./net/realm";

const cssHex = (n: number) => `#${n.toString(16).padStart(6, "0")}`;
const SKINS = SKIN_HEX.map(cssHex);
const HAIRS = HAIR_HEX.map(cssHex);
const COATS = COAT_HEX.map(cssHex);
const STYLES = HAIR_STYLES.map((s) => (s === "bald" ? "Shaved" : s[0].toUpperCase() + s.slice(1)));
const MAX_RANK = RANK_NAMES.length - 1;

function fmtTime(s: number) {
  const m = Math.floor(s / 60);
  const h = Math.floor(m / 60);
  return h ? `${h}h ${m % 60}m` : `${m}m`;
}

export default function App() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const overlay = useRef<HTMLDivElement>(null);
  const [api, setApi] = useState<GameApi | null>(null);
  const [hud, setHud] = useState<Hud | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let alive = true;
    let dispose: (() => void) | null = null;
    import("./game/Game")
      .then(({ mountGame }) => {
        if (!alive || !canvas.current || !overlay.current) return;
        try {
          const g = mountGame(canvas.current, overlay.current);
          let zonePending = false;
          const off = g.subscribe((next) => {
            const ready = zonePending && next.loadingZone === null;
            zonePending = next.loadingZone !== null;
            if (ready) flushSync(() => setHud(next));
            else setHud(next);
          });
          setApi(g);
          dispose = () => {
            off();
            g.dispose();
          };
        } catch (e) {
          setError(String((e as Error)?.message ?? e));
        }
      })
      .catch((e) => setError(String(e)));
    return () => {
      alive = false;
      dispose?.();
    };
  }, []);

  useEffect(() => {
    const stop = (e: Event) => e.preventDefault();
    document.addEventListener("gesturestart", stop);
    document.addEventListener("dblclick", stop);
    const tm = (e: TouchEvent) => {
      if ((e.target as HTMLElement)?.closest?.(".vm-scroll")) return;
      e.preventDefault();
    };
    document.addEventListener("touchmove", tm, { passive: false });
    return () => {
      document.removeEventListener("gesturestart", stop);
      document.removeEventListener("dblclick", stop);
      document.removeEventListener("touchmove", tm);
    };
  }, []);

  const booting = !hud || hud.mode === "loading";
  const loadingZone = error ? null : booting ? "over" : hud.loadingZone;
  return (
    <div className="vm-root">
      <canvas ref={canvas} className="vm-canvas" />
      <div ref={overlay} className="vm-overlay" />
      {error && <div className="vm-error" role="alert">This device could not start WebGL: {error}</div>}
      <IconDefs />
      {api && hud && <Screens api={api} hud={hud} />}
      {loadingZone && <ZoneLoading zone={loadingZone} progress={booting ? hud?.loading : undefined} indeterminate={booting && !hud} />}
      <div className="vm-fade" style={{ opacity: hud?.fade ?? 0 }} />
      {!loadingZone && hud?.mode === "play" && !hud.home?.building && !hud.banner && !hud.tip && !hud.prompt && <div className="vm-rotate">Turn your phone sideways for the best view.</div>}
    </div>
  );
}

const DEFAULT_LOOK: Look = { body: 1, skin: 1, hair: 0, hairColor: 1, coat: 0, beard: 0 };

function Screens({ api, hud }: { api: GameApi; hud: Hud }) {
  const mode = hud.mode;
  const isCreate = mode === "create";
  const isTitle = mode === "title";
  const isSelect = mode === "select";
  const isMenu = isTitle || isSelect;
  // a ?join=CODE link opens straight into online play
  const [screen, setScreen] = useState<"main" | "solo" | "settings" | "online">(() => (hasJoinLink() ? "online" : "main"));
  const onMain = screen === "main";
  const [creating, setCreating] = useState<"solo" | "online">("online");
  const [createErr, setCreateErr] = useState("");
  const toMain = () => setScreen("main");
  const backToList = () => { api.toTitle(); setScreen(creating); };
  // M5: Escape backs out of menu screens. The game's window key handler
  // treats Escape as "close", which is a no-op on the title / character
  // screens, so the menu stack handles it here instead. Skipped while typing
  // in a field, matching the game's own input guard.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== "Escape") return;
      if (/^(INPUT|SELECT|TEXTAREA)$/.test((e.target as HTMLElement)?.tagName)) return;
      if (isCreate) {
        backToList();
      } else if (isMenu && !onMain) {
        if (isSelect) api.toTitle();
        toMain();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [mode, screen, creating, api]);
  // Browser Back returns to the previous menu screen instead of leaving the
  // site (playtest: Back from Settings went to chrome://newtab). The menu is
  // a single page with no routing, so entering a sub-screen from the main
  // menu pushes one history entry; a popstate (Back) steps back to main, or
  // out of the character creator to the character list — the same step the
  // Escape handler above takes. In-app back buttons still set the screen
  // directly; the pushed entry is then consumed silently by the next Back.
  // No entry is pushed for play mode: Back during play is out of scope.
  const prevScreen = useRef(screen);
  // the sub-screen last left for the main menu: its button takes focus again, not Play
  const cameFrom = useRef<typeof screen>("main");
  if (!onMain) cameFrom.current = screen;
  useEffect(() => {
    if (prevScreen.current === "main" && !onMain) {
      try {
        history.pushState({ veyrScreen: screen }, "");
      } catch {
        /* history unavailable (e.g. sandboxed frame): the menu still works */
      }
    }
    prevScreen.current = screen;
  }, [screen]);
  useEffect(() => {
    const onPop = () => {
      if (isCreate) {
        backToList();
      } else {
        if (isSelect) api.toTitle();
        toMain();
      }
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, [mode, creating, api]);
  if (mode === "loading") return null;
  if (isMenu) {
    if (onMain)
      return <Main focus={cameFrom.current} toOnline={() => setScreen("online")} toSingle={() => setScreen("solo")} toSettings={() => setScreen("settings")} />;
    return (
      <>
        {/* the painted key art stays for title screens; the selection screen
            hides it so the live 3D character shows through, as the creator does */}
        {isTitle && <div className="vm-keyart back" aria-hidden="true" />}
        {screen === "settings" ? (
          <Settings hud={hud} api={api} back={toMain} />
        ) : (
          <Online
            key={screen}
            api={api}
            solo={screen === "solo"}
            back={toMain}
            newCharacter={() => {
              setCreating(screen);
              setCreateErr("");
              api.create(DEFAULT_LOOK);
            }}
          />
        )}
      </>
    );
  }
  if (isCreate)
    return (
      <Creator
        api={api}
        title="A new character"
        sub="Your character travels with you between worlds: gear, health and progress."
        confirm="Create"
        error={createErr}
        back={backToList}
        onConfirm={async (name, look) => {
          try {
            const clean = name.trim();
            if (!clean) throw new Error("Give your character a name.");
            const realm = creating === "solo" ? await Realm.openSolo() : await Realm.open();
            if (!realm) throw new Error("Online play is not set up on this build.");
            // duplicate names are forbidden: check the profile list first for
            // immediate feedback; the realm re-checks server-side and is the authority
            const p = await realm.profile();
            if (p.characters.some((c) => c.name.toLowerCase() === clean.toLowerCase())) {
              throw new Error(`You already have a character called ${clean}.`);
            }
            const c = await realm.createCharacter(clean, look);
            try {
              localStorage.setItem("veyrmarch.char", c.id);
            } catch {
              /* ignore */
            }
            backToList();
          } catch (e) {
            setCreateErr(String((e as Error)?.message ?? e));
          }
        }}
      />
    );
  return <Play api={api} hud={hud} />;
}

function Main({ focus, toOnline, toSingle, toSettings }: { focus: "main" | "solo" | "settings" | "online"; toOnline: () => void; toSingle: () => void; toSettings: () => void }) {
  const standalone = typeof window !== "undefined" && (window.matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone);
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent);
  // The landscape note is advice for portrait screens only — it used to show
  // unconditionally, even on a wide landscape viewport where it says nothing
  // useful (playtest). The iOS Add-to-Home-Screen tip stays visible in any
  // orientation, since fullscreen is the point there, not the aspect ratio.
  const [portrait, setPortrait] = useState(() => typeof window !== "undefined" && window.matchMedia("(orientation: portrait)").matches);
  useEffect(() => {
    const mq = window.matchMedia("(orientation: portrait)");
    const onChange = () => setPortrait(mq.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);
  return (
    <div className="vm-title">
      <TitleBackdrop />
      <div className="vm-title-head">
        <div className="vm-wordmark big">VEYRMARCH</div>
        <div className="vm-tagline">The Sealed Continent</div>
      </div>
      <div className="vm-menu">
        <button className="vm-mbtn primary" onClick={toOnline} autoFocus={focus === "main" || focus === "online"}>
          Play
          <small>Your characters and worlds · play with friends</small>
        </button>
        <button className="vm-mbtn" onClick={toSingle} autoFocus={focus === "solo"}>
          Single Player
          <small>Your own world, saved on this device</small>
        </button>
        <button className="vm-mbtn" onClick={toSettings} autoFocus={focus === "settings"}>
          Settings
        </button>
      </div>
      {ios && !standalone ? (
        <div className="vm-title-foot">For full screen: Share → Add to Home Screen. Play in landscape.</div>
      ) : portrait ? (
        <div className="vm-title-foot">Best played in landscape.</div>
      ) : null}
    </div>
  );
}

const VOL_LABEL: Record<keyof Hud["vol"], string> = { master: "Master", music: "Music", ambience: "Ambience", sfx: "Effects" };
const QUALITY_LABEL: Record<Quality, string> = { low: "Low", medium: "Medium", high: "High" };
const CAMERA_RANGE: Record<keyof typeof VIEW_RANGES, [string, number]> = { fov: ["Field of view", 1], sensitivity: ["Look speed", 5], bob: ["Head bob", 5] };

function Settings({ hud, api, back }: { hud: Hud; api: GameApi; back: () => void }) {
  const backRef = usePanelFocus<HTMLButtonElement>();
  return (
    <div className="vm-panel-screen">
      <div className="vm-panel vm-game-menu" role="dialog" aria-modal="true" aria-label="Settings">
        <div className="vm-panel-head">
          <h2>Settings</h2>
          <button ref={backRef} className="vm-icon" onClick={back} aria-label="Back">
            <Glyph name="close" size={22} />
          </button>
        </div>
        <SettingsBody hud={hud} api={api} extra={<PlayerKey />} />
      </div>
    </div>
  );
}

function HudTextField() {
  const [size, setSize] = useState<HudTextSize>(hudText);
  return (
    <div className="vm-field">
      <span className="vm-field-label">HUD text</span>
      <div className="vm-seg" role="group" aria-label="HUD text size">
        {HUD_TEXT_SIZES.map((s) => {
          const on = size === s;
          const onClass = on ? "on" : "";
          return (
          <button key={s} className={onClass} aria-pressed={on} onClick={() => { setHudText(s); setSize(s); }}>
            {HUD_TEXT_LABEL[s]}
          </button>
          );
        })}
      </div>
      <p>Makes the names, numbers and notices on the play screen larger. Menus are unchanged.</p>
    </div>
  );
}

function SettingsBody({ hud, api, extra }: { hud: Hud; api: GameApi; extra?: React.ReactNode }) {
  const muted = hud.muted;
  const musicMuted = hud.musicMuted;
  const view = hud.view;
  const perfHud = hud.perfHud;
  const quality = hud.quality;
  const fps = hud.fps;
  const nowPlaying = hud.nowPlaying;
  const pad = hud.pad;
  const vol = hud.vol;
  const firstPerson = view.first;
  const soundOn = !muted;
  const musicOn = !musicMuted;
  const soundOnClass = [soundOn && "on"].filter(Boolean).join(" ");
  const soundOffClass = [muted && "on"].filter(Boolean).join(" ");
  const musicOnClass = [musicOn && "on"].filter(Boolean).join(" ");
  const musicOffClass = [musicMuted && "on"].filter(Boolean).join(" ");
  const perfClass = [perfHud && "on"].filter(Boolean).join(" ");
  const musicOff = muted || musicMuted || vol.music === 0 || vol.master === 0;
  const gamepadHeading = pad ? "Gamepad (connected)" : "Gamepad";
  const musicStatus = musicOff ? "Music is off." : nowPlaying ? `Now playing: ${nowPlaying}.` : "Music starts with your first tap, click or key.";
  const fpsNote = fps ? `Now ${fps} fps.` : "";
  return (
    <div className="vm-settings vm-scroll">
      {extra}
      <div className="vm-field">
        <span className="vm-field-label">Camera</span>
        <div className="vm-seg" role="group" aria-label="Camera perspective">
          {[false, true].map(first => {
            const on = first === firstPerson;
            const onClass = on ? "on" : "";
            const perspectiveLabel = first ? "First person" : "Third person";
            return (
            <button key={String(first)} aria-pressed={on} className={onClass}
              onClick={() => api.setView({ first })}>{perspectiveLabel}</button>
            );
          })}
        </div>
        <p>Switch in play with {keyLabel(codes("perspective")[0])} or the eye. In first person, click the world for mouse look and press Esc to release. Drag to look on touchscreens.</p>
        {firstPerson && <>
          {(Object.keys(CAMERA_RANGE) as (keyof typeof VIEW_RANGES)[]).map((key) => {
            const [label, step] = CAMERA_RANGE[key];
            const [min, max] = VIEW_RANGES[key];
            const value = view[key];
            const shown = key === "bob" && !value ? "Off" : value + (key === "fov" ? "°" : "%");
            return (
            <label className="vm-vol vm-camera-range" key={key}>
              <span>{label}</span>
              <input type="range" aria-label={label} aria-valuetext={shown} min={min} max={max} step={step} value={value}
                onChange={e => api.setView({ [key]: Number(e.target.value) })} />
              <output>{shown}</output>
            </label>); })}
          <p>Reduced motion on your device turns off head bob and camera shake.</p>
        </>}
      </div>
      <div className="vm-field">
        <span className="vm-field-label">Graphics</span>
        <div className="vm-seg" role="group" aria-label="Graphics quality">
          {(Object.keys(QUALITY_LABEL) as Quality[]).map((q) => {
            const on = quality === q;
            const onClass = on ? "on" : "";
            return (
            <button key={q} className={onClass} aria-pressed={on} onClick={() => api.setQuality(q)}>
              {QUALITY_LABEL[q]}
            </button>
            );
          })}
        </div>
        <p>High adds light shafts and full bloom. Low drops shadows, grass and effects for older phones. {fpsNote}</p>
      </div>
      <div className="vm-field">
        <span className="vm-field-label">Sound</span>
        <div className="vm-seg" role="group" aria-label="Sound">
          <button className={soundOnClass} aria-pressed={soundOn} onClick={() => api.setMuted(false)}>
            On
          </button>
          <button className={soundOffClass} aria-pressed={muted} onClick={() => api.setMuted(true)}>
            Off
          </button>
        </div>
        {(Object.keys(VOL_LABEL) as (keyof Hud["vol"])[]).map((k) => {
          const name = VOL_LABEL[k];
          const pct = Math.round(vol[k] * 100);
          const volLabel = name + " volume";
          const pctText = `${pct}%`;
          return (
          <label className="vm-vol" key={k}>
            <span>{name}</span>
            <input type="range" data-vol={k} aria-label={volLabel} aria-valuetext={pctText} min={0} max={100} step={5} value={pct} onChange={(e) => api.setVolume(k, Number(e.target.value) / 100)} />
          </label>
          );
        })}
        <div className="vm-vol">
          <span>Music</span>
          <div className="vm-seg" role="group" aria-label="Music">
            <button className={musicOnClass} aria-pressed={musicOn} onClick={() => api.setMusicMuted(false)}>
              On
            </button>
            <button className={musicOffClass} aria-pressed={musicMuted} onClick={() => api.setMusicMuted(true)}>
              Off
            </button>
          </div>
        </div>
        <p aria-live="polite">{musicStatus}</p>
      </div>
      <HudTextField />
      <div className="vm-field">
        <span className="vm-field-label">Controls</span>
        <p>
          Touch: left thumb moves (push to the edge to run), right thumb drags the view. Tap the sword for quick strikes, hold it for a heavy blow. Roll with the arrow. Hold the shield to block; block just as a blow lands to parry. The ring button holds the view on one foe; tap it again to let go.
        </p>
        <Bindings />
        <p>{gamepadHeading}: left stick move, right stick look, X or RB attack (hold for heavy), A roll, LB block, Y interact, LT Ember, D-pad up bandage, press the right stick to hold a foe in view, Back bag, Start pause.</p>
      </div>
      <div className="vm-field">
        <span className="vm-field-label">Developer</span>
        <div className="vm-seg" role="group" aria-label="Developer">
          <button className={perfClass} aria-pressed={perfHud} onClick={() => api.setPerfHud(!perfHud)}>
            Performance overlay
          </button>
          <button onClick={() => api.perfLog(60)}>Record 60 s</button>
        </div>
        <p>Shows frame times and renderer counts. Record saves a file of one sample a second.</p>
      </div>
    </div>
  );
}

function Creator({ api, back, onConfirm, title = "The Unmarked", sub = "No class, no mark. The seals do not know you.", confirm = "Wake in Hearthfen", error = "" }: {
  api: GameApi; back: () => void; onConfirm: (name: string, look: Look) => void | Promise<void>; title?: string; sub?: string; confirm?: string; error?: string;
}) {
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [localErr, setLocalErr] = useState("");
  const [look, setLook] = useState<Look>({ ...DEFAULT_LOOK });
  const hasName = name.trim().length > 0;
  const { body, skin, hair, hairColor, coat, beard } = look;
  const cleanShaven = beard === 0;
  const bearded = beard === 1;
  const cleanClass = cleanShaven ? "on" : "";
  const beardedClass = bearded ? "on" : "";
  const shownError = error || localErr;
  const confirmLabel = `${confirm}${busy ? ", working" : !hasName ? ", give your character a name first" : ""}`;
  const confirmText = busy ? "…" : confirm;
  const set = (p: Partial<Look>) => {
    const next = { ...look, ...p };
    setLook(next);
    api.preview(next);
  };
  return (
    <div className="vm-creator">
      <div className="vm-creator-panel vm-scroll" role="dialog" aria-modal="true" aria-label={title}>
        <h2>{title}</h2>
        <p className="vm-sub">{sub}</p>
        <div className="vm-field">
          <label htmlFor="vm-creator-name">Name</label>
          <input id="vm-creator-name" value={name} maxLength={18} placeholder="Name your character" onChange={(e) => setName(e.target.value)} />
        </div>
        <div className="vm-field">
          <span className="vm-field-label">Build</span>
          <div className="vm-seg" role="group" aria-label="Build">
            {BODY_NAMES.map((b, i) => {
              const on = body === i;
              const onClass = on ? "on" : "";
              return (
              <button key={b} className={onClass} aria-pressed={on} onClick={() => set({ body: i as Look["body"] })}>
                {b}
              </button>
              );
            })}
          </div>
        </div>
        <div className="vm-field">
          <span className="vm-field-label">Skin</span>
          <div className="vm-swatches" role="group" aria-label="Skin">
            {SKINS.map((c, i) => {
              const on = skin === i;
              const onClass = on ? "on" : "";
              const swatchLabel = "skin " + (i + 1);
              return (
              <button key={c} className={onClass} style={{ background: c }} onClick={() => set({ skin: i })} aria-label={swatchLabel} aria-pressed={on} />
              );
            })}
          </div>
        </div>
        <div className="vm-field">
          <span className="vm-field-label">Hair</span>
          <div className="vm-seg" role="group" aria-label="Hair style">
            {STYLES.map((s, i) => {
              const on = hair === i;
              const onClass = on ? "on" : "";
              return (
              <button key={s} className={onClass} aria-pressed={on} onClick={() => set({ hair: i as Look["hair"] })}>
                {s}
              </button>
              );
            })}
          </div>
          <div className="vm-swatches" role="group" aria-label="Hair colour">
            {HAIRS.map((c, i) => {
              const on = hairColor === i;
              const onClass = on ? "on" : "";
              const swatchLabel = "hair colour " + (i + 1);
              return (
              <button key={c} className={onClass} style={{ background: c }} onClick={() => set({ hairColor: i })} aria-label={swatchLabel} aria-pressed={on} />
              );
            })}
          </div>
        </div>
        <div className="vm-field">
          <span className="vm-field-label">Beard</span>
          <div className="vm-seg" role="group" aria-label="Beard">
            <button className={cleanClass} aria-pressed={cleanShaven} onClick={() => set({ beard: 0 })}>
              Clean-shaven
            </button>
            <button className={beardedClass} aria-pressed={bearded} onClick={() => set({ beard: 1 })}>
              Bearded
            </button>
          </div>
        </div>
        <div className="vm-field">
          <span className="vm-field-label">Coat</span>
          <div className="vm-swatches" role="group" aria-label="Coat">
            {COATS.map((c, i) => {
              const on = coat === i;
              const onClass = on ? "on" : "";
              const swatchLabel = "coat " + (i + 1);
              return (
              <button key={c} className={onClass} style={{ background: c }} onClick={() => set({ coat: i })} aria-label={swatchLabel} aria-pressed={on} />
              );
            })}
          </div>
        </div>
        <div className="vm-creator-actions">
          <button className="vm-mbtn" onClick={back}>
            Back
          </button>
          <button
            className="vm-mbtn primary"
            disabled={busy || !hasName}
            aria-label={confirmLabel}
            onClick={async () => {
              if (!hasName) {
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
            }}
          >
            {confirmText}
          </button>
        </div>
        {shownError && <p className="vm-err" role="alert">{shownError}</p>}
      </div>
    </div>
  );
}

function Compass({ hud }: { hud: Hud }) {
  const span = Math.PI * 0.9;
  const halfSpan = span / 2;
  const left = (v: number) => `${50 + (v / span) * 100}%`;
  const { bearing, camYaw, dist } = hud;
  const marks = useMemo(() => ["N", "NE", "E", "SE", "S", "SW", "W", "NW"].map((l, i) => [l, i < 5 ? (i * Math.PI) / 4 : ((i - 8) * Math.PI) / 4, l.length > 1 ? "minor" : l === "N" ? "north" : ""] as const), []);
  const objectiveClass = ["vm-cobj", bearing !== null && Math.abs(bearing) > halfSpan && "edge"].filter(Boolean).join(" ");
  return (
    <div className="vm-compass" role="img" aria-label={compassLabel(bearing, dist)}>
      {marks.map(([l, a, cls]) => {
        const rel = Math.atan2(Math.sin(a - camYaw), Math.cos(a - camYaw));
        if (Math.abs(rel) > halfSpan) return null;
        const markClass = ["vm-cmark", cls].filter(Boolean).join(" ");
        return (
          <span key={l} className={markClass} style={{ left: left(rel) }}>
            {l}
          </span>
        );
      })}
      {bearing !== null && (
        <span className={objectiveClass} style={{ left: left(Math.max(-halfSpan, Math.min(halfSpan, bearing))) }}>
          ◆<small>{compassDist(dist)}</small>
        </span>
      )}
    </div>
  );
}

// Blip kinds Game's radar() emits: mob, elite, boss, animal, npc,
// shrine, portal, friend, objective, glint.
type BlipKind = "m" | "e" | "b" | "a" | "n" | "s" | "p" | "f" | "o" | "g";
const RADAR_COLOR: Record<BlipKind, string> = { m: "#d8473a", e: "#ff8a3a", b: "#ff3a2a", a: "#b9a98a", n: "#e7c35a", s: "#7fc4e8", p: "#c9b8ff", f: "#7fe08a", o: "#ffd66a", g: "#fff3c4" };

/** A round minimap that turns with the camera: foes, people, shrines, roads out and the goal. */
function Minimap({ hud, onOpen }: { hud: Hud; onOpen: () => void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const radar = hud.radar;
  const camYaw = hud.camYaw;
  useEffect(() => {
    const cv = ref.current;
    if (!cv || !radar) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const size = cv.clientWidth || 120;
    const scaled = size * dpr;
    if (cv.width !== scaled) cv.width = cv.height = scaled;
    const g = cv.getContext("2d");
    if (!g) return;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, size, size);
    const c = size / 2;
    const inner = c - 7;
    const ring = c - 1.5;
    const tick = c - 8;
    const k = inner / radar.r;
    g.beginPath();
    g.arc(c, c, ring, 0, Math.PI * 2);
    g.fillStyle = "rgba(18,15,12,0.62)";
    g.fill();
    g.strokeStyle = "rgba(231,220,200,0.08)";
    g.lineWidth = 1;
    for (const f of [0.33, 0.66]) {
      g.beginPath();
      g.arc(c, c, inner * f, 0, Math.PI * 2);
      g.stroke();
    }
    // north tick
    const na = camYaw;
    g.fillStyle = "rgba(231,220,200,0.75)";
    g.font = "bold 9px Georgia, serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText("N", c - Math.sin(na) * tick, c - Math.cos(na) * tick);
    for (const [x, y, t] of radar.pts) {
      const px = c + x * k;
      const py = c - y * k;
      g.fillStyle = RADAR_COLOR[t as BlipKind] ?? "#fff";
      g.beginPath();
      if (t === "o") {
        g.moveTo(px, py - 5);
        g.lineTo(px + 4, py);
        g.lineTo(px, py + 5);
        g.lineTo(px - 4, py);
        g.closePath();
      } else if (t === "g") {
        // Seeker's Eye: a four-point glint
        g.moveTo(px, py - 4.5);
        g.lineTo(px + 1.3, py - 1.3);
        g.lineTo(px + 4.5, py);
        g.lineTo(px + 1.3, py + 1.3);
        g.lineTo(px, py + 4.5);
        g.lineTo(px - 1.3, py + 1.3);
        g.lineTo(px - 4.5, py);
        g.lineTo(px - 1.3, py - 1.3);
        g.closePath();
      } else if (t === "s" || t === "p") g.rect(px - 2.5, py - 2.5, 5, 5);
      else g.arc(px, py, t === "b" ? 4.5 : t === "e" ? 3.4 : t === "a" ? 1.8 : 2.5, 0, Math.PI * 2);
      g.fill();
    }
    // the player: an arrow pointing where the camera looks
    g.fillStyle = "#f4ead8";
    g.beginPath();
    g.moveTo(c, c - 6);
    g.lineTo(c + 4.5, c + 4.5);
    g.lineTo(c, c + 2);
    g.lineTo(c - 4.5, c + 4.5);
    g.closePath();
    g.fill();
    g.strokeStyle = "rgba(215,164,65,0.55)";
    g.lineWidth = 1.5;
    g.beginPath();
    g.arc(c, c, ring, 0, Math.PI * 2);
    g.stroke();
  }, [radar, camYaw]);
  if (!radar) return null;
  const clock = clockLabel(hud.hour, hud.online && !hud.online.solo ? hud.online.day : 0);
  const place = hud.place;
  const buttonClass = ["vm-minimap-button", hud.prompt && "is-prompt"].filter(Boolean).join(" ");
  const buttonLabel = `Minimap${place ? `, ${place}` : ""}, ${clock}. Open the map`;
  return (
    <button type="button" className={buttonClass} aria-label={buttonLabel} onClick={onOpen}>
      <canvas ref={ref} className="vm-minimap" aria-hidden="true" />
      {place && <span className="vm-mini-place" aria-hidden="true">{place}</span>}
      <span className="vm-mini-clock" aria-hidden="true">{clock}</span>
    </button>
  );
}

const HUNGER_LABEL: Record<Hud["hungerState"], string> = { well_fed: "Well fed", satisfied: "Satisfied", hungry: "Hungry", starving: "Starving" };

function Bar({ v, max, kind, label, aria }: { v: number; max: number; kind: string; label: string; aria?: string }) {
  const name = aria ?? label;
  const shown = Math.max(0, Math.min(max, Math.ceil(v)));
  const barClass = ["vm-vbar", kind].filter(Boolean).join(" ");
  const fillWidth = `${Math.max(0, Math.min(100, (v / max) * 100))}%`;
  return (
    <div className={barClass} role="meter" aria-label={name} aria-valuenow={shown} aria-valuemin={0} aria-valuemax={max} title={name}>
      <i style={{ width: fillWidth }} />
      <span className="vm-vbar-tag">{label}</span>
      <span className="vm-vbar-num">{shown}/{max}</span>
    </div>
  );
}

// Crown balance readout (HUD, bag, shop): coin icon plus number,
// announced as crowns. The label is computed once for aria-label
// and title.
function Crowns({ n, size = 20, big = false, iconFirst = false }: { n: number; size?: number; big?: boolean; iconFirst?: boolean }) {
  const label = countLabel(n, "crown");
  const crownClass = ["vm-crowns", big && "big"].filter(Boolean).join(" ");
  const icon = <ItemIcon id="coin_crown" size={size} />;
  return (
    <span className={crownClass} role="img" aria-label={label} title={label}>
      {iconFirst ? <>{icon} {n}</> : <>{n}{icon}</>}
    </span>
  );
}

export function Play({ api, hud }: { api: GameApi; hud: Hud }) {
  const [toast, setToast] = useState("");
  const [title, setTitle] = useState<{ a: string; b: string; at: number; boss: boolean } | null>(null);
  const { toast: toastText, toastId } = hud;
  useEffect(() => {
    if (!toastText) return;
    setToast(toastText);
    const t = setTimeout(() => setToast(""), 3200);
    return () => clearTimeout(t);
  }, [toastId, toastText]);
  const { place: placeName, placeSub, placeAt, placeBoss } = hud;
  useEffect(() => {
    if (!placeAt) return;
    setTitle({ a: placeName, b: placeSub, at: placeAt, boss: placeBoss });
    const t = setTimeout(() => setTitle(null), placeBoss ? 3600 : 4200);
    return () => clearTimeout(t);
  }, [placeAt, placeName, placeSub, placeBoss]);
  const [hint, setHint] = useState(() => {
    try {
      return localStorage.getItem("veyrmarch.hint") !== "1";
    } catch {
      return true;
    }
  });
  const closeHint = () => {
    setHint(false);
    try {
      localStorage.setItem("veyrmarch.hint", "1");
    } catch {
      /* private mode */
    }
  };
  const mode = hud.mode;
  useEffect(() => {
    if (!hint || mode !== "play") return;
    const t = setTimeout(closeHint, 12000);
    return () => clearTimeout(t);
  }, [hint, mode]);
  const hurt = performance.now() - hud.hurtAt < 500;
  const { hp, maxHp, stam, maxStam, ember, mana, maxMana } = hud;
  const low = hp / maxHp < 0.3;
  const vignetteClass = ["vm-vignette", hurt && "hurt", low && "low"].filter(Boolean).join(" ");
  const showControls = mode === "play";
  const hasParty = !!hud.online && !hud.online.solo;
  const partyClass = hasParty ? " has-party" : "";
  const home = hud.home;
  const building = !!home?.building;
  const topClass = ["vm-top", hasParty && "has-party", building && "is-building"].filter(Boolean).join(" ");
  const toastClass = ["vm-toast", building && "vm-build-toast"].filter(Boolean).join(" ");
  const tip = hud.tip;
  const banner = hud.banner;
  const hungerState = hud.hungerState;
  const hungerKind = `food ${hungerState}`;
  const hungerAria = `Hunger: ${HUNGER_LABEL[hungerState]}`;
  const ref = useMedia(REF_LAYOUT);
  const objective = hud.objective;
  const boss = hud.boss;
  const tracker = objective ? <QuestTracker title={objective} sub={hud.objectiveSub} /> : null;
  const { xp: xpNow, xpLo, xpHi } = hud;
  const xp = xpLabel(xpNow, xpLo, xpHi);
  const { title: xpTitle, num: xpNum } = xp;
  const levelNote = `Lv ${hud.level}`;
  const xpWidth = `${xpFill(xpNow, xpLo, xpHi)}%`;
  const { name: hudName, weapon: hudWeapon, weaponId: hudWeaponId, crowns: hudCrowns } = hud;
  return (
    <>
      <div className={vignetteClass} />
      {showControls && <Controls api={api} hud={hud} />}
      {showControls && !building && !home?.chest && <Hotbar api={api} hud={hud} />}
      {showControls && home && <Homestead api={api} home={home} pad={hud.pad} />}
      <div className="vm-hud">
        <div className="vm-vitals">
          <div className="vm-id">
            <Portrait />
            <div className="vm-name">
              <span className="vm-name-text">{hudName}</span>
              <span className="vm-lvl">{levelNote}</span>
            </div>
          </div>
          <Bar v={hp} max={maxHp} kind="hp" label="HP" aria="Health" />
          <Bar v={stam} max={maxStam} kind="stam" label="ST" aria="Stamina" />
          <Bar v={hud.hunger} max={HUNGER_MAX} kind={hungerKind} label="FD" aria={hungerAria} />
          {ember && <Bar v={mana} max={maxMana} kind="mana" label="EM" aria="Ember" />}
          <div className="vm-xp-row" role="img" title={xpTitle} aria-label={xpTitle}>
            <span>XP</span>
            <div className="vm-xp">
              <i style={{ width: xpWidth }} />
            </div>
            <span className="vm-xp-num">{xpNum}</span>
          </div>
          <div className="vm-weapon">
            <ItemIcon id={hudWeaponId} size={22} />
            <span>{hudWeapon}</span>
            <Crowns n={hudCrowns} size={16} />
          </div>
          {hasParty && <Party hud={hud} />}
          {ref && !boss && tracker}
        </div>
        {boss ? (
          <div className={`vm-boss${partyClass}`}>
            <div className="vm-boss-name">{boss.name}</div>
            <div className="vm-boss-bar">
              <i style={{ width: `${(boss.hp / boss.max) * 100}%` }} />
              <span className="pip" style={{ left: "66%" }} />
              <span className="pip" style={{ left: "33%" }} />
            </div>
            <div className="vm-boss-phase">{boss.phaseName}</div>
          </div>
        ) : (
          <div className={topClass}>
            <Compass hud={hud} />
            {!ref && tracker}
            {title && !title.boss && title.a && (
              <div className="vm-place" key={title.at} role="status">
                <b>{title.a}</b>
                {title.b && <span>{title.b}</span>}
              </div>
            )}
          </div>
        )}
        <div className="vm-topright">
          {(showControls || mode === "map") && (
            <button className="vm-icon vm-map-opener" onClick={() => api.map()} aria-label="Open map">
              <Glyph name="map" size={24} />
            </button>
          )}
          {hud.online && (
            <button className="vm-icon" onClick={() => api.journal()} aria-label="Journal">
              <Glyph name="book" size={24} />
            </button>
          )}
          {showControls && (
            <button className="vm-icon vm-nav-craft" onClick={() => { bagTabHint.current = "craft"; api.press("bag"); }} aria-label="Crafting">
              <CraftGlyph size={24} />
            </button>
          )}
          <button className="vm-icon" onClick={() => api.press("bag")} aria-label="Bag">
            <Glyph name="bag" size={24} />
          </button>
          <button className="vm-icon" onClick={() => api.press("pause")} aria-label="Menu">
            <Glyph name="menu" size={24} />
          </button>
        </div>
        {!boss && <Minimap hud={hud} onOpen={() => api.map()} />}
      </div>
      {tip && showControls && (
        <div className="vm-tip" key={tip.at} role="status">
          <b>Hint</b>
          {tip.text}
        </div>
      )}
      {hud.bossLine && (
        <div className="vm-bossline" key={hud.bossLine.at}>
          “{hud.bossLine.text}”
        </div>
      )}
      {title && title.boss && (
        <div className="vm-region" key={title.at}>
          <span className="vm-region-art" style={{ backgroundImage: `url(${zoneArtUrl(hud.zone)})` }} />
          <div>{title.a}</div>
          <small>{title.b}</small>
        </div>
      )}
      {toast && showControls && (
        <div className={toastClass} key={toastId} role="status">
          {toast}
        </div>
      )}
      {hint && showControls && (
        <div className="vm-hint-overlay" role="dialog" aria-label="How to play" onPointerDown={closeHint}>
          <div className="vm-hint-left">
            <b>Move</b>
            <span>Left thumb anywhere. Push to the edge to run.</span>
          </div>
          <div className="vm-hint-mid">
            <b>Look</b>
            <span>Drag with your right thumb. Tap the eye to change view.</span>
          </div>
          <div className="vm-hint-right">
            <span><Glyph name="sword" size={18} /> Tap to strike, hold for a heavy blow</span>
            <span><Glyph name="dodge" size={18} /> Roll through attacks</span>
            <span><Glyph name="shield" size={18} /> Hold to block; time it to parry</span>
            <span><Glyph name="hand" size={18} /> Gold button: talk, gather, enter</span>
          </div>
          <div className="vm-hint-tap">Tap to begin</div>
        </div>
      )}
      {mode === "bag" && <Bag api={api} hud={hud} />}
      {mode === "talk" && hud.talk && <Talk api={api} hud={hud} />}
      {mode === "shop" && hud.shop && <Shop api={api} hud={hud} />}
      {mode === "journal" && <Journal api={api} hud={hud} />}
      {mode === "map" && hud.map && <TravelMap api={api} hud={hud} />}
      {banner && mode !== "title" && (
        <div className="vm-banner" key={banner.at} role="status">
          <div>{banner.title}</div>
          <small>{banner.sub}</small>
        </div>
      )}
      {mode === "dead" && hud.death && <DeathScreen api={api} hud={hud} />}
      {mode === "reward" && hud.reward && <Reward api={api} hud={hud} />}
      {mode === "end" && <Ending api={api} hud={hud} />}
      {mode === "pause" && <PausePanel api={api} hud={hud} />}
    </>
  );
}

/** Pause menu. Its own component so it mounts on open and unmounts on
 * close, letting Resume take focus and hand it back to the opener. */
function PausePanel({ api, hud }: { api: GameApi; hud: Hud }) {
  const resumeRef = usePanelFocus<HTMLButtonElement>();
  return (
    <div className="vm-panel-screen">
      <div className="vm-panel vm-game-menu" role="dialog" aria-modal="true" aria-label="Paused">
        <div className="vm-panel-art" style={{ backgroundImage: `url(${zoneArtUrl(hud.zone)})` }} />
        <div className="vm-panel-head">
          <h2>Paused</h2>
        </div>
        {hud.online && !hud.online.solo && <WorldCodeRow hud={hud} />}
        <SettingsBody hud={hud} api={api} />
        <div className="vm-row vm-menu-actions">
          <button ref={resumeRef} className="vm-mbtn primary" onClick={() => api.press("resume")}>
            Resume
          </button>
          {hud.online && (
            <button className="vm-mbtn" onClick={() => api.journal()}>
              Journal
            </button>
          )}
          <button className="vm-mbtn" onClick={() => api.toTitle()}>
            Characters
          </button>
          <button className="vm-mbtn" onClick={() => api.toTitle()}>
            {hud.online && !hud.online.solo ? "Leave world" : "Save and quit"}
          </button>
        </div>
      </div>
    </div>
  );
}

/** Other players in the world: name, health, where they are. */
function Party({ hud }: { hud: Hud }) {
  const o = hud.online!;
  const others = o.players.filter((p) => !p.me);
  const alone = others.length === 0;
  return (
    <div className="vm-party">
      <div className="vm-party-head">
        <span>{o.world}</span>
        <em>{o.status === "connected" ? o.code : "Reconnecting…"}</em>
      </div>
      {alone && <div className="vm-party-empty">Alone here. Share code {o.code}.</div>}
      {others.map((p, i) => {
        const { name, dead, away, zone, hp, max } = p;
        const where = away ? "away" : dead ? "down" : zone;
        const health = Math.max(0, Math.min(100, (hp / max) * 100));
        return (
        <div key={i} className={`vm-party-row ${dead ? "down" : ""} ${away ? "away" : ""}`} role="img" aria-label={`${name}, ${where}, health ${hp} of ${max}`}>
          <span>{name}</span>
          <small>{where}</small>
          <i>
            <b style={{ width: `${health}%` }} />
          </i>
        </div>
        );
      })}
    </div>
  );
}

function WorldCodeRow({ hud }: { hud: Hud }) {
  const o = hud.online!;
  const [copied, setCopied] = useState(false);
  return (
    <div className="vm-coderow">
      <div>
        <label>{o.world} · Day {o.day}</label>
        <b>{o.code}</b>
      </div>
      <button className="vm-mbtn small" aria-label={copied ? `Copied world code ${o.code}` : `Copy world code ${o.code}`} onClick={async () => setCopied(await copyText(o.code))}>
        {copied ? "Copied" : "Copy code"}
      </button>
    </div>
  );
}

/** Set by the HUD's crafting button just before it opens the bag, so the bag opens on that tab; read once. */
const bagTabHint: { current: "bag" | "craft" | "gear" | null } = { current: null };
/** The Journal tab to open next (the backpack's Skills tab opens the Journal at Talents). */
const journalTabHint: { current: "talents" | null } = { current: null };
const KIND_LABEL: Record<Kind, string> = { weapon: "Weapon", armour: "Armour", consumable: "Consumable", mat: "Material", key: "Quest item", trinket: "Trinket", coin: "Currency" };

function Bag({ api, hud }: { api: GameApi; hud: Hud }) {
  const station = hud.station;
  const atStation = station !== "hand";
  const [tab, setTab] = useState<"bag" | "craft" | "gear">(() => {
    const hint = bagTabHint.current;
    bagTabHint.current = null;
    return hint ?? (atStation ? "craft" : "bag");
  });
  const [sel, setSel] = useState<string | null>(null);
  const [cat, setCat] = useState<BagCat>("all");
  const closeRef = usePanelFocus<HTMLButtonElement>();
  const all = hud.items;
  const items: typeof all = [];
  const shown: typeof all = [];
  const catCounts = new Map<BagCat, number>();
  const wornBySlot = new Map<string, (typeof all)[number]>();
  const setCounts = new Map<string, number>();
  let selected: (typeof all)[number] | null = null;
  for (const i of all) {
    const { equipped, slot, set, id, kind, uid } = i;
    if (equipped) {
      if (!wornBySlot.has(slot)) wornBySlot.set(slot, i);
      if (set) setCounts.set(set, (setCounts.get(set) ?? 0) + 1);
    }
    if (id === "arm_cloth") continue;
    items.push(i);
    if (inBagCategory(cat, kind, id)) shown.push(i);
    const c = bagCategory(kind, id);
    catCounts.set(c, (catCounts.get(c) ?? 0) + 1);
    if (!selected && uid === sel) selected = i;
  }
  const itemCount = items.length;
  const shownCount = shown.length;
  const emptyNote = itemCount === 0 ? "Empty. Gather flint and wood in the forest." : "Nothing of this kind.";
  /** Hotbar assignment for the item in the detail panel: only weapons, tools and consumables may go on the bar. */
  const selKind = selected?.kind;
  const selConsumable = selKind === "consumable";
  const usable = selKind === "weapon" || selConsumable;
  const selFood = selected?.food ?? 0;
  const selRaw = selected?.raw ?? false;
  const edible = selFood > 0;
  const useVerb = edible ? (selRaw ? "Eat raw" : "Eat") : "Use";
  const rawNote = selRaw ? " (raw: cook it for far more)" : "";
  const foodNote = `Food: fills hunger by ${selFood}${rawNote}`;
  const selRarity = selected?.rarity;
  const rarityColor = selRarity ? RARITY_COLOR[selRarity as Rarity] : undefined;
  const detailBorderColor = selRarity !== "common" ? rarityColor : undefined;
  const selName = selected?.name;
  const selDmg = selected?.dmg ?? 0;
  const selDef = selected?.def ?? 0;
  const selEquipped = selected?.equipped ?? false;
  const selDesc = selected?.desc;
  const selModText = selected?.modText;
  const selPassive = selected?.passive;
  const selEnchants = selected?.enchants ?? [];
  const selId = selected?.id ?? "";
  const selUid = selected?.uid ?? "";
  const selTier = selected?.tier;
  const selCount = selected?.count;
  const selSlot = selected?.slot;
  const rarityNote = `${selRarity} · tier ${selTier}`;
  const kindLabel = KIND_LABEL[selKind as Kind] ?? selKind;
  const useLabel = `${useVerb} ${selName}`;
  const equipLabel = `Equip ${selName}`;
  const hotbarSlots = hud.hotbar.slots;
  const assignedSlot = selId ? hotbarSlots.findIndex((s) => s.id === selId) : -1;
  const assigned = assignedSlot >= 0;
  const assignedNote = assigned ? ` (now in slot ${hotbarKey(assignedSlot)})` : "";
  const hotbarNote = `Hotbar — tap a slot to put this item there${assignedNote}.`;
  const main = wornBySlot.get("main");
  const sets = Object.entries(SET_BONUS).filter(([k, { pieces }]) => (setCounts.get(k) ?? 0) >= pieces);
  const setNotes = sets.map(([k, { name, text }]) => ({ k, note: `${name}: ${text}` }));
  const selSet = selected?.set;
  const setBonus = selSet ? SET_BONUS[selSet] : undefined;
  const setBonusNote = setBonus ? `Set: ${setBonus.name}, ${setBonus.pieces} pieces. ${setBonus.text}` : "";
  const load = hud.load;
  const hasLoad = load !== null;
  const overloaded = hasLoad && load > LOAD_LIMIT;
  const weightClass = ["vm-weight", overloaded && "over"].filter(Boolean).join(" ");
  const loadWidth = hasLoad ? `${Math.min(100, (load / LOAD_LIMIT) * 100)}%` : "0%";
  const overloadedNote = overloaded ? " · Overloaded" : "";
  const loadFrac = hasLoad ? `${load}/${LOAD_LIMIT}` : "";
  const hungerState = hud.hungerState;
  const hungerClass = ["vm-hunger-stat", hungerState].filter(Boolean).join(" ");
  const { hunger, crowns, level, xp, xpLo, xpHi, hp, maxHp, stam, maxStam, defence } = hud;
  const hungerNote = `Hunger ${HUNGER_LABEL[hungerState]} · ${hunger}/${HUNGER_MAX}`;
  const levelStat = `Level ${level} · ${xpLabel(xp, xpLo, xpHi).title}`;
  const healthStat = `Health ${hp}/${maxHp}`;
  const staminaStat = `Stamina ${Math.max(0, Math.min(maxStam, Math.ceil(stam)))}/${maxStam}`;
  const foodStat = `Food ${hunger}/${HUNGER_MAX}`;
  const damageStat = `Damage ${main?.dmg ?? ITEMS.wpn_fists.damage} · Defence ${defence}`;
  const carryStat = `Carry weight ${loadFrac}`;
  const crownsStat = countLabel(crowns, "Crown");
  const waystoneNote = hud.waystoneNote;
  const crafts = hud.crafts;
  const craftsHidden = hud.craftsHidden;
  const hiddenNote = `${countLabel(craftsHidden, "recipe")} undiscovered. Find new materials to reveal them.`;
  const onBag = tab === "bag";
  const onCraft = tab === "craft";
  const onGear = tab === "gear";
  const bagClass = onBag ? "on" : "";
  const craftClass = onCraft ? "on" : "";
  const gearClass = onGear ? "on" : "";
  const panelLabel = onCraft ? "Crafting" : onGear ? "Equipment" : "Backpack";
  const stationNote = atStation ? `· ${STATION_NAMES[station]}` : "";
  /** Skills, Journal and Map are their own screens: the tab closes the bag and opens them. */
  const leaveTo = (to: "skills" | "journal" | "map") => {
    api.press("close");
    if (to === "map") api.map();
    else {
      journalTabHint.current = to === "skills" ? "talents" : null;
      api.journal();
    }
  };
  const stats = (
    <div className="vm-stats">
      <span>{levelStat}</span>
      <span>{healthStat}</span>
      <span>{staminaStat}</span>
      <span>{foodStat}</span>
      <span>{damageStat}</span>
      {hasLoad && <span>{carryStat}</span>}
      <span>{crownsStat}</span>
      {setNotes.map(({ k, note }) => (
        <span key={k} className="vm-setbonus">{note}</span>
      ))}
    </div>
  );
  return (
    <div className="vm-panel-screen">
      <div className="vm-panel bag vm-game-menu" role="dialog" aria-modal="true" aria-label={panelLabel}>
        <div className="vm-panel-head">
          <div className="vm-tabs vm-pack-tabs" role="group" aria-label="Backpack sections">
            <button className={bagClass} aria-pressed={onBag} onClick={() => setTab("bag")}>
              <Glyph name="bag" size={18} /><span className="vm-tab-label">Backpack</span>
            </button>
            <button className={craftClass} aria-pressed={onCraft} onClick={() => setTab("craft")}>
              <CraftGlyph size={18} /><span className="vm-tab-label">Craft {stationNote && <em>{stationNote}</em>}</span>
            </button>
            <button className={gearClass} aria-pressed={onGear} onClick={() => setTab("gear")}>
              <Glyph name="shield" size={18} /><span className="vm-tab-label">Equipment</span>
            </button>
            <button onClick={() => leaveTo("skills")}><Glyph name="flame" size={18} /><span className="vm-tab-label">Skills</span></button>
            <button onClick={() => leaveTo("journal")}><Glyph name="book" size={18} /><span className="vm-tab-label">Journal</span></button>
            <button onClick={() => leaveTo("map")}><Glyph name="map" size={18} /><span className="vm-tab-label">Map</span></button>
          </div>
          <button ref={closeRef} className="vm-icon" onClick={() => api.press("close")} aria-label="Close">
            <Glyph name="close" size={22} />
          </button>
        </div>
        {waystoneNote && <p className="vm-sub" role="status">{waystoneNote}</p>}
        {onBag ? (
          <>
            <div className="vm-bag vm-pack">
              <div className="vm-bag-cats vm-scroll" role="group" aria-label="Item categories">
                {BAG_CATS.map(([c, label, icon]) => {
                  const n = c === "all" ? itemCount : catCounts.get(c) ?? 0;
                  const on = cat === c;
                  const catClass = on ? "on" : "";
                  const catLabel = `${label}, ${countLabel(n, "item")}`;
                  return (
                    <button key={c} type="button" className={catClass} aria-pressed={on} aria-label={catLabel} onClick={() => setCat(c)}>
                      {icon ? <ItemIcon id={icon} size={22} /> : <Glyph name="bag" size={20} />}
                      <span>{label}</span>
                      <em>{n}</em>
                    </button>
                  );
                })}
              </div>
              <div className="vm-grid vm-scroll">
                {shownCount === 0 && <p className="vm-sub vm-grid-note">{emptyNote}</p>}
                {shown.map((i) => {
                  const { uid, id, count, equipped, rarity } = i;
                  const on = sel === uid;
                  const rowClass = ["vm-item", on && "on", equipped && "eq"].filter(Boolean).join(" ");
                  const borderColor = rarity !== "common" ? RARITY_COLOR[rarity as Rarity] : undefined;
                  return (
                  <button key={uid} className={rowClass} aria-label={bagItemLabel(i)} aria-pressed={on} style={{ borderColor }} onClick={() => setSel(uid)}>
                    <ItemIcon id={id} size={38} />
                    {count > 1 && <b>{count}</b>}
                    {equipped && <em>E</em>}
                  </button>
                  );
                })}
                {Array.from({ length: Math.max(0, 30 - shownCount) }, (_, k) => (
                  <div key={`e${k}`} className="vm-item vm-item-empty" aria-hidden />
                ))}
              </div>
              <div className="vm-detail vm-scroll">
                {selected ? (
                  <>
                    <div className="vm-detail-head">
                      <div className="vm-detail-art" style={{ borderColor: detailBorderColor }}>
                        <ItemIcon id={selId} size={84} />
                      </div>
                      <div>
                        <h3 style={{ color: rarityColor }}>{selName}</h3>
                        <p className="vm-rarity">{rarityNote}</p>
                      </div>
                    </div>
                    {selDesc && <p className="vm-detail-desc">{selDesc}</p>}
                    <dl className="vm-detail-stats">
                      <dt>Type</dt><dd>{kindLabel}</dd>
                      {selDmg > 0 && <><dt>Damage</dt><dd>{selDmg}</dd></>}
                      {selDef > 0 && <><dt>Defence</dt><dd>{selDef}</dd></>}
                      <dt>Quantity</dt><dd>{selCount}</dd>
                      {selEquipped && <><dt>Status</dt><dd>Equipped</dd></>}
                    </dl>
                    {selModText && <p className="vm-passive">{selModText}</p>}
                    {selPassive && <p className="vm-passive">{selPassive}</p>}
                    {setBonus && <p className="vm-sub">{setBonusNote}</p>}
                    {edible && <p className="vm-sub">{foodNote}</p>}
                    <div className="vm-detail-actions">
                      {(selConsumable || selRaw) && (
                        <button className="vm-mbtn primary small" aria-label={useLabel} onClick={() => api.use(selUid)}>
                          {useVerb}
                        </button>
                      )}
                      {selSlot !== "none" && !selEquipped && (
                        <button className="vm-mbtn primary small" aria-label={equipLabel} onClick={() => api.equip(selUid)}>
                          Equip
                        </button>
                      )}
                    </div>
                    <div className="vm-hot-assign">
                      <p className="vm-sub">{hotbarNote}</p>
                      <div className="vm-hot-pick" role="group" aria-label="Assign to hotbar slot">
                        {hotbarSlots.map((s, i) => {
                          const { id: slotId, name: slotName, kind: slotKind } = s;
                          const here = assignedSlot === i;
                          const filled = !!slotId;
                          const k = hotbarKey(i);
                          const slotClass = ["vm-hot-pick-slot", filled && "is-filled", here && "is-here", slotKind === "consumable" && "is-consumable"].filter(Boolean).join(" ");
                          const assignLabel = (here ? `Remove ${selName} from hotbar slot ${k}` : `Put ${selName} in hotbar slot ${k}${filled ? ` (now ${slotName})` : ""}`) + `${usable ? "" : ", only weapons, tools and consumables go on the hotbar"}`;
                          const pickTitle = here ? "Tap again to remove" : filled ? slotName : `Slot ${k}`;
                          return (
                          <button key={i} type="button"
                            className={slotClass}
                            disabled={!usable}
                            aria-label={assignLabel}
                            title={pickTitle}
                            onClick={() => (here ? api.hotbarClear(i) : api.hotbarAssign(i, selId))}>
                            <span className="vm-hot-pick-key">{k}</span>
                            {filled ? <ItemIcon id={slotId} size={26} /> : <span className="vm-hot-pick-empty">—</span>}
                          </button>
                          );
                        })}
                      </div>
                      {assigned && <p className="vm-sub">Tap its slot again to take it off the hotbar.</p>}
                      {!usable && <p className="vm-sub">Only weapons, tools and consumables go on the hotbar.</p>}
                    </div>
                    {selEnchants.length > 0 && (
                      <div className="vm-enchants">
                        <p className="vm-sub">The enchanter can set one rune (it replaces any other):</p>
                        {selEnchants.map((e) => {
                          const { id, name: runeName, text, cost, ok } = e;
                          const rowClass = ["vm-enchant", ok && "ok"].filter(Boolean).join(" ");
                          const setLabel = `Set ${runeName} on ${selName}: ${cost}${ok ? "" : ", not enough materials"}`;
                          return (
                          <div key={id} className={rowClass}>
                            <div>
                              <b>{runeName}</b> <span>{text}</span>
                              <em>{cost}</em>
                            </div>
                            <button className="vm-mbtn small primary" disabled={!ok} aria-label={setLabel} onClick={() => api.enchant(selUid, id)}>
                              Set
                            </button>
                          </div>
                          );
                        })}
                      </div>
                    )}
                  </>
                ) : (
                  <p className="vm-sub">Select an item to see it here.</p>
                )}
              </div>
            </div>
            <div className="vm-bag-foot">
              {hasLoad && (
                <span className={weightClass}>
                  <b>Carry weight</b> {loadFrac}{overloadedNote}
                  <i style={{ width: loadWidth }} />
                </span>
              )}
              <span className={hungerClass}>{hungerNote}</span>
              {hud.homeTravel && (hud.online?.solo
                ? <button className="vm-mbtn small" onClick={api.recall}>Home Stone · Recall</button>
                : <span>Home Stone · Single Player only</span>)}
              <Crowns n={crowns} iconFirst />
            </div>
          </>
        ) : onGear ? (
          <div className="vm-gear-tab vm-scroll">
            <div className="vm-slots">
              {SLOTS.map(([slot, label]) => {
                const it = wornBySlot.get(slot);
                const uid = it?.uid;
                const isMain = slot === "main";
                const filled = !!it;
                const on = filled && sel === uid;
                const name = it?.name ?? (isMain ? "Fists" : "Empty");
                const iconId = it?.id ?? (isMain ? "wpn_fists" : null);
                const slotLabel = `${label}: ${name}`;
                const slotClass = ["vm-gslot", on && "on"].filter(Boolean).join(" ");
                const slotTitle = filled ? slotLabel : label;
                return (
                  <button key={slot} className={slotClass} disabled={!filled} aria-pressed={on} aria-label={slotLabel} onClick={() => filled && (setSel(uid!), setTab("bag"))} title={slotTitle}>
                    <span className="vm-gslot-label">{label}</span>
                    {iconId ? <ItemIcon id={iconId} size={36} /> : <div className="vm-empty" />}
                    <span>{name}</span>
                  </button>
                );
              })}
            </div>
            {stats}
          </div>
        ) : (
          <div className="vm-crafts vm-scroll">
            {hud.stationUpgrades.map((station) => {
              const { key, name: stationName, cost, ok } = station;
              const upgradeLabel = `Upgrade ${stationName} to Tier 2: ${cost}${ok ? "" : hud.home?.busy ? ", busy" : ", not enough materials"}`;
              const stationTitle = `${stationName} · Tier 1`;
              return (
              <div key={key} className="vm-craft">
                <div className="vm-craft-text"><b>{stationTitle}</b><span>{cost}</span></div>
                <button className="vm-mbtn small" disabled={!ok} aria-label={upgradeLabel} onClick={() => api.upgradeStation(key)}>Upgrade to Tier 2</button>
              </div>
              );
            })}
            {crafts.map((c) => {
              const { id, out, name, have, can, ok, locked, level, station: stationId, stationNeed, stationLock } = c;
              const station = stationNeed ?? STATION_NAMES[stationId as Station] ?? stationId;
              const lockNote = stationLock ?? (locked ? `Unlocks at level ${level}` : null);
              const rowClass = ["vm-craft", locked ? "locked" : ok && "ok"].filter(Boolean).join(" ");
              const needClass = [!can && "need"].filter(Boolean).join(" ");
              const craftLabel = `Craft ${name}: ${have}${lockNote ? `. ${lockNote}` : ok ? "" : !can ? `. Needs ${station}` : ". Not enough materials"}`;
              return (
              <div key={id} className={rowClass}>
                <ItemIcon id={out} size={40} />
                <div className="vm-craft-text">
                  <b>{name}</b>
                  <span>{have}</span>
                  <em className={needClass}>{station}</em>
                  {lockNote && <em className="need">{lockNote}</em>}
                </div>
                {!locked && <button className="vm-mbtn small primary" disabled={!ok} aria-label={craftLabel} onClick={() => api.craft(id)}>
                  Craft
                </button>}
              </div>
              );
            })}
            {crafts.length === 0 && <p className="vm-sub">Your crafting book is empty. Gather materials: a recipe appears once you hold everything it needs.</p>}
            {craftsHidden > 0 && <p className="vm-sub vm-craft-hidden">{hiddenNote}</p>}
          </div>
        )}
      </div>
    </div>
  );
}

const SLOT_LABEL: Record<Exclude<Slot, "none">, string> = { main: "Main", off: "Off", head: "Head", chest: "Chest", hands: "Hands", legs: "Legs", feet: "Feet", trinket: "Trinket" };
const SLOTS = Object.entries(SLOT_LABEL) as [Exclude<Slot, "none">, string][];

function Shop({ api, hud }: { api: GameApi; hud: Hud }) {
  const { name, buys, stock, sell } = hud.shop!;
  const { crowns } = hud;
  const [tab, setTab] = useState<"buy" | "sell">("buy");
  const onBuy = tab === "buy";
  const onSell = tab === "sell";
  const buyClass = onBuy ? "on" : "";
  const sellClass = onSell ? "on" : "";
  const tabsLabel = buys ? "Buy or sell" : "Buy";
  const closeRef = usePanelFocus<HTMLButtonElement>();
  return (
    <div className="vm-panel-screen">
      <div className="vm-panel bag" role="dialog" aria-modal="true" aria-label={name}>
        <div className="vm-panel-head">
          <div className="vm-tabs" role="group" aria-label={tabsLabel}>
            <button className={buyClass} aria-pressed={onBuy} onClick={() => setTab("buy")}>
              Buy
            </button>
            {buys && (
              <button className={sellClass} aria-pressed={onSell} onClick={() => setTab("sell")}>
                Sell
              </button>
            )}
          </div>
          <h2 className="vm-shopname">{name}</h2>
          <Crowns n={crowns} big />
          <button ref={closeRef} className="vm-icon" onClick={() => api.press("close")} aria-label="Close">
            <Glyph name="close" size={22} />
          </button>
        </div>
        <div className="vm-crafts vm-scroll">
          {onBuy
            ? stock.length === 0
              ? <p className="vm-sub">Nothing for sale here.</p>
              : stock.map((it) => {
                const { id, name: itemName, ok, price: cost } = it;
                const price = countLabel(cost, "crown");
                const rowClass = ["vm-craft", ok && "ok"].filter(Boolean).join(" ");
                const buyLabel = `Buy ${itemName} for ${price}${cost > crowns ? ", not enough crowns" : ""}`;
                return (
                <div key={id} className={rowClass}>
                  <ItemIcon id={id} size={40} />
                  <div className="vm-craft-text">
                    <b>{itemName}</b>
                    <span>{price}</span>
                  </div>
                  <button className="vm-mbtn small primary" disabled={!ok} aria-label={buyLabel} onClick={() => api.buy(id, 1)}>
                    Buy
                  </button>
                </div>
                );
              })
            : sell.length === 0
              ? <p className="vm-sub">Nothing they want. Equipped and soulbound things stay with you.</p>
              : sell.map((it) => {
                  const { uid, id, name: itemName, count, price: cost } = it;
                  const price = countLabel(cost, "crown");
                  const many = count > 1;
                  const sellLabel = `Sell one ${itemName} for ${price}`;
                  const sellAllLabel = `Sell all ${count} ${itemName} for ${countLabel(cost * count, "crown")}`;
                  const countNote = many ? ` ×${count}` : "";
                  const priceNote = `${price} each`;
                  return (
                  <div key={uid} className="vm-craft ok">
                    <ItemIcon id={id} size={40} />
                    <div className="vm-craft-text">
                      <b>{itemName}{countNote}</b>
                      <span>{priceNote}</span>
                    </div>
                    <button className="vm-mbtn small" aria-label={sellLabel} onClick={() => api.sell(uid, 1)}>
                      Sell
                    </button>
                    {many && (
                      <button className="vm-mbtn small" aria-label={sellAllLabel} onClick={() => api.sell(uid, count)}>
                        All
                      </button>
                    )}
                  </div>
                  );
                })}
        </div>
      </div>
    </div>
  );
}

function TravelMap({ api, hud }: { api: GameApi; hud: Hud }) {
  const m = hud.map!;
  const { here: atShrine, chart, shrines: allShrines } = m;
  const travelNote = hud.waystoneNote || (atShrine ? "Travel to a waystone or shrine you have found, or close to stay." : "Rest at a shrine to travel.");
  const panel = useRef<HTMLDivElement>(null);
  const close = usePanelFocus<HTMLButtonElement>();
  const byZone = new Map<string, typeof allShrines>();
  for (const s of allShrines) {
    const list = byZone.get(s.zoneName);
    if (list) list.push(s);
    else byZone.set(s.zoneName, [s]);
  }
  return (
    <div className="vm-panel-screen vm-map-screen">
      <div className="vm-panel wide vm-map-panel" ref={panel} role="dialog" aria-modal="true" aria-labelledby="vm-map-heading"
        onKeyDown={(event) => {
          if (event.key !== "Tab") return;
          const { shiftKey: shift, target } = event;
          const stops = panel.current?.querySelectorAll<HTMLButtonElement>("button:not(:disabled)");
          if (!stops?.length) return;
          const first = stops[0];
          const last = stops[stops.length - 1];
          if (shift ? target === first : target === last) {
            event.preventDefault();
            (shift ? last : first).focus();
          }
        }}>
        <div className="vm-panel-head">
          <h2 id="vm-map-heading">Map</h2>
          <button ref={close} className="vm-icon" onClick={() => api.press("close")} aria-label="Close">
            <Glyph name="close" size={22} />
          </button>
        </div>
        <p className="vm-sub" role="status">{travelNote}</p>
        <div className="vm-journal vm-scroll">
          <PaintedMap chart={chart} />
          <h3 className="vm-chart-name">Shrines</h3>
          {[...byZone].map(([zn, shrines]) => (
            <div key={zn}>
              <h3 className="vm-zone-head" style={{ backgroundImage: `linear-gradient(90deg, rgba(20,17,14,.92) 0%, rgba(20,17,14,.35) 60%, rgba(20,17,14,.1)), url(${zoneArtUrl(shrines[0].zone as ZoneId)})` }}>
                {zn}
              </h3>
              {shrines.map((s) => {
                const { id, name, zoneName, known, here } = s;
                const place = `${name}, ${zoneName}`;
                const status = here ? "You are here" : known ? "Found" : "Not found yet";
                const rowClass = ["vm-craft", known && "ok"].filter(Boolean).join(" ");
                const travelLabel = here ? `${place}: you are here` : !known ? `${place}: not found yet` : !atShrine ? `Travel to ${place}: rest at a shrine to travel` : `Travel to ${place}`;
                return (
                  <div key={id} className={rowClass}>
                    <div className="vm-craft-text">
                      <b>{name}</b>
                      <span>{status}</span>
                    </div>
                    <button className="vm-mbtn small primary" disabled={!known || here || !atShrine} aria-label={travelLabel} onClick={() => api.travel(id)}>
                      Travel
                    </button>
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function Journal({ api, hud }: { api: GameApi; hud: Hud }) {
  const entries = hud.journal;
  const live: typeof entries = [];
  const done: typeof entries = [];
  for (const j of entries) (j.done ? done : live).push(j);
  const [tab, setTab] = useState<"quests" | "marks" | "places" | "beasts" | "deeds" | "talents" | "disciplines" | "bounties">(() => {
    const hint = journalTabHint.current;
    journalTabHint.current = null;
    return hint ?? "quests";
  });
  const closeRef = usePanelFocus<HTMLButtonElement>();
  const codex = hud.codex;
  const { focusFree, talentFree } = hud;
  const hasFocusFree = focusFree > 0;
  const hasTalentFree = talentFree > 0;
  const bounties = codex?.bounties ?? [];
  const finds = codex?.finds;
  const tal = codex?.talents;
  const dis = codex?.disciplines;
  const slots = dis?.slots ?? 0;
  const used = dis?.used ?? 0;
  const nextSlot = dis?.nextSlot ?? 0;
  const focusFull = dis ? used >= slots : false;
  const free = tal?.free ?? 0;
  const marks = codex?.marks ?? [];
  const beasts = codex?.beasts ?? [];
  const places = codex?.places ?? [];
  const deeds = codex?.deeds ?? [];
  const card = codex?.card;
  const marksRanks = marks.reduce((n, m) => n + m.rank, 0);
  const placesFound = places.filter((p) => p.found).length;
  const beastsSlain = beasts.filter((b) => b.kills > 0).length;
  const bountiesPaid = bounties.filter((b) => b.paid).length;
  const bountyCount = bounties.length;
  const deedsDone = deeds.filter((d) => d.done).length;
  const liveCount = live.length;
  const doneCount = done.length;
  const hasDone = doneCount > 0;
  const marksMax = marks.length * MAX_RANK;
  const placesCount = places.length;
  const beastsCount = beasts.length;
  const deedsCount = deeds.length;
  const onQuests = tab === "quests";
  const onMarks = tab === "marks";
  const onPlaces = tab === "places";
  const onBeasts = tab === "beasts";
  const onBounties = tab === "bounties";
  const onDisciplines = tab === "disciplines";
  const onTalents = tab === "talents";
  const onDeeds = tab === "deeds";
  const questsClass = onQuests ? "on" : "";
  const marksClass = onMarks ? "on" : "";
  const placesClass = onPlaces ? "on" : "";
  const beastsClass = onBeasts ? "on" : "";
  const bountiesClass = onBounties ? "on" : "";
  const disciplinesClass = onDisciplines ? "on" : "";
  const talentsClass = onTalents ? "on" : "";
  const deedsClass = onDeeds ? "on" : "";
  const questsLabel = `Quests, ${liveCount} active`;
  const marksLabel = `Marks, ${marksRanks} of ${marksMax} ranks earned`;
  const marksBadge = `${marksRanks}/${marksMax}`;
  const placesLabel = `Places, ${placesFound} of ${placesCount} places found`;
  const placesBadge = `${placesFound}/${placesCount}`;
  const beastsLabel = `Bestiary, ${beastsSlain} of ${beastsCount} beasts slain`;
  const beastsBadge = `${beastsSlain}/${beastsCount}`;
  const bountiesLabel = `Bounties, ${bountiesPaid} of ${bountyCount} bounties paid`;
  const bountiesBadge = `${bountiesPaid}/${bountyCount}`;
  const findsNote = finds ? `Off the roads: ${countLabel(finds.caches, "hidden cache")} opened, ${countLabel(finds.stones, "rune stone")} read.` : "";
  const bountyIntro = `${bountyCount} ${bountyCount === 1 ? "bounty stands" : "bounties stand"} on the board. Kill what is asked, then claim the pay here. A new board goes up when all are paid.`;
  const disciplinesLabel = `Disciplines${hasFocusFree ? `, ${focusFree} focus free` : ""}`;
  const disciplinesIntro = `No classes. A Technique opens when your level allows it and a Mark proves you already fight that way. Every open Technique is yours for good; hold ${slots === 1 ? "one" : slots} in focus at a time and change your mind whenever no fight is on.${nextSlot > 0 ? ` Another focus slot opens at level ${nextSlot}.` : ""}`;
  const talentsLabel = `Talents${hasTalentFree ? `, ${countLabel(talentFree, "point")} to spend` : ""}`;
  const talentsIntro = `${free > 0 ? `${countLabel(free, "point")} to spend. ` : "No points to spend. "}One point comes with each level up to ${TALENT_LEVEL_CAP}. There are more ranks than points, so choose.`;
  const deedsLabel = `Deeds, ${deedsDone} of ${deedsCount} deeds done`;
  const deedsBadge = `${deedsDone}/${deedsCount}`;
  const focusBadge = hasFocusFree ? <em>{focusFree}</em> : null;
  const talentBadge = hasTalentFree ? <em>{talentFree}</em> : null;
  return (
    <div className="vm-panel-screen">
      <div className="vm-panel wide vm-game-menu" role="dialog" aria-modal="true" aria-label="Journal">
        <div className="vm-panel-head">
          <h2>Journal</h2>
          <button ref={closeRef} className="vm-icon" onClick={() => api.press("close")} aria-label="Close">
            <Glyph name="close" size={22} />
          </button>
        </div>
        <div className="vm-tabs" role="group" aria-label="Journal sections">
          <button className={questsClass} aria-pressed={onQuests} aria-label={questsLabel} onClick={() => setTab("quests")}>
            Quests <em>{liveCount}</em>
          </button>
          <button className={marksClass} aria-pressed={onMarks} aria-label={marksLabel} onClick={() => setTab("marks")}>
            Marks <em>{marksBadge}</em>
          </button>
          <button className={placesClass} aria-pressed={onPlaces} aria-label={placesLabel} onClick={() => setTab("places")}>
            Places <em>{placesBadge}</em>
          </button>
          <button className={beastsClass} aria-pressed={onBeasts} aria-label={beastsLabel} onClick={() => setTab("beasts")}>
            Bestiary <em>{beastsBadge}</em>
          </button>
          {bountyCount > 0 && (
            <button className={bountiesClass} aria-pressed={onBounties} aria-label={bountiesLabel} onClick={() => setTab("bounties")}>
              Bounties <em>{bountiesBadge}</em>
            </button>
          )}
          <button className={disciplinesClass} aria-pressed={onDisciplines} aria-label={disciplinesLabel} onClick={() => setTab("disciplines")}>
            Disciplines {focusBadge}
          </button>
          <button className={talentsClass} aria-pressed={onTalents} aria-label={talentsLabel} onClick={() => setTab("talents")}>
            Talents {talentBadge}
          </button>
          <button className={deedsClass} aria-pressed={onDeeds} aria-label={deedsLabel} onClick={() => setTab("deeds")}>
            Deeds <em>{deedsBadge}</em>
          </button>
        </div>
        {onBounties && (
          <div className="vm-journal vm-scroll">
            <p className="vm-sub">{bountyIntro}</p>
            {bounties.map((b) => {
              const { id, name, paid, n, of, text, reward } = b;
              const claimable = !paid && n >= of;
              const rowClass = ["vm-quest", paid ? "done" : "main"].filter(Boolean).join(" ");
              const tally = paid ? "Paid" : `${n}/${of}`;
              const claimLabel = `Claim ${name}: pays ${reward}`;
              return (
              <div key={id} className={rowClass}>
                <b>
                  {name}
                  <em>{tally}</em>
                </b>
                <span>{text}</span>
                <small>Pays {reward}</small>
                {claimable && (
                  <button className="vm-mbtn small primary vm-claim" aria-label={claimLabel} onClick={() => api.claimBounty(id)}>
                    Claim
                  </button>
                )}
              </div>
              );
            })}
            {finds && <p className="vm-sub">{findsNote}</p>}
          </div>
        )}
        {onDisciplines && dis && (
          <div className="vm-journal vm-scroll">
            <p className="vm-sub">{disciplinesIntro}</p>
            <p className="vm-sub vm-focus-count">
              In focus: <b>{used}/{slots}</b>
            </p>
            <div className="vm-talents">
              {dis.list.map((d) => {
                const { id: treeId, name: treeName, sub: treeSub, open: treeOpen, techniques } = d;
                const treeClass = ["vm-tree", !treeOpen && "shut"].filter(Boolean).join(" ");
                return (
                <div key={treeId} className={treeClass}>
                  <h3>{treeName}</h3>
                  <small>{treeSub}</small>
                  {techniques.map((t) => {
                    const { id, name, focused, open, needs, text } = t;
                    const closed = !open;
                    const blocked = !focused && focusFull;
                    const focusLabel = focused ? `Take ${name} out of focus` : `Put ${name} in focus`;
                    const techniqueLabel = closed ? `${name}, closed. Needs: ${needs}` : blocked ? `Put ${name} in focus, every slot is full` : focusLabel;
                    const needsNote = closed ? `Needs: ${needs}` : "";
                    const fullNote = open && blocked ? "Every slot is full. Take one out of focus first." : "";
                    const state = focused ? "In focus" : open ? "Open" : "Closed";
                    const rowClass = ["vm-talent", "vm-technique", focused && "has", closed && "locked"].filter(Boolean).join(" ");
                    return (
                    <button
                      key={id}
                      className={rowClass}
                      disabled={closed || blocked}
                      aria-pressed={focused}
                      aria-label={techniqueLabel}
                      onClick={() => api.focus(id)}
                    >
                      <b>
                        {name}
                        <em>{state}</em>
                      </b>
                      <span>{text}</span>
                      {closed && <small>{needsNote}</small>}
                      {open && blocked && <small>{fullNote}</small>}
                    </button>
                    );
                  })}
                </div>
                );
              })}
            </div>
          </div>
        )}
        {onTalents && tal && (
          <div className="vm-journal vm-scroll">
            <p className="vm-sub">{talentsIntro}</p>
            <div className="vm-talents">
              {tal.trees.map((t) => {
                const { id: treeId, name: treeName, sub: treeSub, list } = t;
                return (
                <div key={treeId} className="vm-tree">
                  <h3>{treeName}</h3>
                  <small>{treeSub}</small>
                  {list.map((d) => {
                    const { id, name, rank: r, max, text, next } = d;
                    const rank = `${name}, rank ${r} of ${max}`;
                    const known = r > 0;
                    const verb = known ? "Raise" : "Learn";
                    const maxed = r >= max;
                    const noPoints = free <= 0;
                    const rowClass = ["vm-talent", known && "has"].filter(Boolean).join(" ");
                    const learnLabel = maxed ? `${rank}, maxed` : noPoints ? `${verb} ${rank}, no points to spend` : `${verb} ${rank}`;
                    const nextNote = next ? `Next: ${next}` : "";
                    return (
                    <button key={id} className={rowClass} disabled={noPoints || maxed} aria-label={learnLabel} onClick={() => api.learn(id)}>
                      <b>
                        {name}
                        <em>{r}/{max}</em>
                      </b>
                      <span>{text}</span>
                      {next && !noPoints && <small>{nextNote}</small>}
                    </button>
                    );
                  })}
                </div>
                );
              })}
            </div>
          </div>
        )}
        {onMarks && (
          <div className="vm-journal vm-scroll">
            <p className="vm-sub">The March has no classes. What you do, often enough, leaves a mark.</p>
            {card && (
              <div className="vm-card">
                <b>{hud.name}</b>
                <em>{card.title}</em>
                <div className="vm-card-grid">
                  {card.lines.map(([k, v]) => (
                    <span key={k}>
                      <small>{k}</small>
                      {v}
                    </span>
                  ))}
                </div>
              </div>
            )}
            {marks.map((m) => {
              const { id, name, rank, boon, how, have, need, next } = m;
              const marked = rank > 0;
              const maxed = rank >= MAX_RANK;
              const progress = `${have}/${need}`;
              const rowClass = ["vm-quest", "vm-mark", marked && "main"].filter(Boolean).join(" ");
              const markWidth = `${Math.min(100, (have / need) * 100)}%`;
              const rankText = marked ? "Rank " + RANK_NAMES[rank] : "Unmarked";
              const detailText = marked ? boon : how;
              const progressNote = `${progress} · ${marked ? how + " " : ""}Next: ${next}`;
              return (
              <div key={id} className={rowClass}>
                <b>
                  {name}
                  <em>{rankText}</em>
                </b>
                <span>{detailText}</span>
                {maxed ? (
                  <small>Fully marked.</small>
                ) : (
                  <>
                    <div className="vm-mark-bar">
                      <i style={{ width: markWidth }} />
                    </div>
                    <small>{progressNote}</small>
                  </>
                )}
              </div>
              );
            })}
          </div>
        )}
        {onPlaces && (
          <div className="vm-journal vm-scroll">
            <p className="vm-sub">Hidden places. People will tell you where to look, if you stop and talk.</p>
            {places.map((p) => {
              const { id, name, found, heard, line } = p;
              const known = heard || found;
              const rowClass = ["vm-quest", found ? "main" : known ? "" : "done"].filter(Boolean).join(" ");
              const detail = heard ? line : found ? "Found without being told." : "No one has told you of this yet.";
              return (
              <div key={id} className={rowClass}>
                <b>
                  {known ? name : <span role="img" aria-label="Unknown place">? ? ?</span>}
                  {found && <em>Found</em>}
                </b>
                <span>{detail}</span>
              </div>
              );
            })}
          </div>
        )}
        {onBeasts && (
          <div className="vm-journal vm-scroll">
            {beasts.map((b) => {
              const { id, name, boss, seen, kills, rank, lore, notes, where, next } = b;
              const slain = kills > 0;
              const unknown = !seen;
              const statusText = slain ? lore : unknown ? "Not yet met." : "Seen, not yet beaten. Kill one to learn its ways.";
              const whereNote = next ? `${where} · ${next}` : where;
              return (
              <div key={id} className={`vm-quest ${boss ? "main" : ""} ${unknown ? "done" : ""}`}>
                <b>
                  {unknown ? <span role="img" aria-label="Unknown beast">? ? ?</span> : name}
                  {slain && (
                    <em>
                      {STUDY_NAMES[rank]} ×{kills}
                    </em>
                  )}
                </b>
                <span>{statusText}</span>
                {notes.map((n) => (
                  <span key={n}>{n}</span>
                ))}
                {!unknown && <small>{whereNote}</small>}
              </div>
              );
            })}
          </div>
        )}
        {onDeeds && (
          <div className="vm-journal vm-scroll">
            {deeds.map((d) => {
              const { id, name, text, done } = d;
              const rowClass = ["vm-quest", done ? "main" : "done"].filter(Boolean).join(" ");
              return (
              <div key={id} className={rowClass}>
                <b>
                  {name}
                  {done && <em>Done</em>}
                </b>
                <span>{text}</span>
              </div>
              );
            })}
          </div>
        )}
        {onQuests && <div className="vm-journal vm-scroll">
          {liveCount === 0 && <p className="vm-sub">No open quests. People in towns have work; talk to them.</p>}
          {live.map((j) => {
            const { id, main, tracked, name, shared, step, progress, sub, stepN, steps } = j;
            const followVerb = tracked ? "Stop following" : "Follow";
            const followText = tracked ? "Following" : "Follow";
            const followLabel = `${followVerb} ${name}`;
            const rowClass = ["vm-quest", main && "main", tracked && "tracked"].filter(Boolean).join(" ");
            const sharedBadge = shared ? <em> · Party mission</em> : null;
            const progressBadge = progress ? <em>{progress}</em> : null;
            const stepNote = `${sub} · step ${stepN} of ${steps}`;
            return (
            <div key={id} className={rowClass}>
              <button className="vm-quest-follow" aria-pressed={tracked} aria-label={followLabel} onClick={() => api.follow(id)}>{followText}</button>
              <b>{name}{sharedBadge}</b>
              <span>
                {step} {progressBadge}
              </span>
              <small>{stepNote}</small>
            </div>
            );
          })}
          {hasDone && <h3>Done</h3>}
          {done.map((j) => {
            const { id, name } = j;
            return (
            <div key={id} className="vm-quest done">
              <b>{name}</b>
            </div>
            );
          })}
        </div>}
      </div>
    </div>
  );
}

function Talk({ api, hud }: { api: GameApi; hud: Hud }) {
  const { name, role, text, shop, more, trades } = hud.talk!;
  const textLen = text.length;
  const [shown, setShown] = useState(0);
  useEffect(() => {
    setShown(0);
    const id = setInterval(() => setShown((n) => (n >= textLen ? n : n + 2)), 16);
    return () => clearInterval(id);
  }, [text, textLen]);
  const done = shown >= textLen;
  const advance = () => (done ? api.press("talk") : setShown(textLen));
  const showShop = shop && done && !more;
  const showTrades = trades.length > 0 && done;
  const tapHint = done ? (more ? "Tap to continue" : "Tap to close") : "";
  const talkLabel = name ? `Talking with ${name}` : "Conversation";
  const shopTradeLabel = name ? `Trade with ${name}` : "Trade";
  return (
    <div className="vm-talk-wrap" onPointerDown={advance}>
      <div className="vm-talk" role="dialog" aria-label={talkLabel} onPointerDown={(e) => e.stopPropagation()} onClick={advance}>
        {name && (
          <div className="vm-talk-name">
            {name}
            {role && <small>{role}</small>}
          </div>
        )}
        <p role="img" aria-label={text}><span aria-hidden="true">{text.slice(0, shown)}</span></p>
        {showShop && (
          <div className="vm-trades" onClick={(e) => e.stopPropagation()}>
            <button className="vm-mbtn small primary" aria-label={shopTradeLabel} onClick={() => api.openShop(shop!)}>
              Trade
            </button>
          </div>
        )}
        {showTrades && (
          <div className="vm-trades" onClick={(e) => e.stopPropagation()}>
            {trades.map((tr) => {
              const { id, ok, label } = tr;
              const tradeLabel = `${label}${ok ? "" : ", not enough materials"}`;
              return (
              <button key={id} className="vm-mbtn small" disabled={!ok} aria-label={tradeLabel} onClick={() => api.trade(id)}>
                {label}
              </button>
              );
            })}
          </div>
        )}
        <div className="vm-talk-more">{tapHint}</div>
      </div>
    </div>
  );
}

function Reward({ api, hud }: { api: GameApi; hud: Hud }) {
  const primaryRef = usePanelFocus<HTMLButtonElement>();
  return (
    <div className="vm-reward">
      <div className="vm-reward-title">{hud.rewardText?.title ?? "Victory"}</div>
      <div className="vm-reward-sub">{hud.rewardText?.sub ?? ""}</div>
      <div className="vm-reward-items">
        {hud.reward!.map((r, i) => (
          <div className="vm-reward-card" key={r.id} style={{ animationDelay: `${0.3 + i * 0.35}s` }}>
            <ItemIcon id={r.id} size={64} />
            <b>{r.name}</b>
            <span>{r.desc}</span>
          </div>
        ))}
      </div>
      {hud.rewardText?.seal && <div className="vm-seal">{hud.rewardText.seal}</div>}
      <button ref={primaryRef} className="vm-mbtn primary" onClick={() => api.press("rewardClose")}>
        Take them
      </button>
    </div>
  );
}

function DeathScreen({ api, hud }: { api: GameApi; hud: Hud }) {
  const wakeRef = usePanelFocus<HTMLButtonElement>();
  const d = hud.death!;
  const hasAlly = !!(hud.online && hud.online.players.some((p) => !p.me && !p.away && !p.dead));
  const pad = hud.pad;
  const buried = d.buried;
  const { have: buriedHave, need: buriedNeed, rank: buriedRankNo, boon: buriedBoon } = buried;
  const buriedPct = Math.min(100, (buriedHave / Math.max(1, buriedNeed)) * 100);
  const buriedRank = RANK_NAMES[buriedRankNo] || "";
  const waking = d.waking;
  const deadClass = ["vm-dead", hasAlly && "online", waking && "waking"].filter(Boolean).join(" ");
  const keyClass = ["vm-dead-key", pad && "pad"].filter(Boolean).join(" ");
  const wakeText = waking ? "Waking…" : "Wake";
  const wakeKey = pad ? "A" : "E / Enter";

  return (
    <div
      className={deadClass}
      role="dialog"
      aria-modal="true"
      aria-labelledby="vm-dead-title"
    >
      <div className="vm-dead-card">
        <div className="vm-dead-art" style={{ backgroundImage: `url(${zoneArtUrl(hud.zone)})` }} aria-hidden="true" />
        <div className="vm-dead-head">
          <div className="vm-dead-zone">{d.fellIn}</div>
          <h2 id="vm-dead-title" className="vm-dead-title">You fell</h2>
          <p className="vm-dead-cause">
            {d.killer ? `Felled by ${d.killer}.` : "The forest keeps what it takes. Not you. Not yet."}
          </p>
        </div>

        <div className="vm-dead-grid">
          <div className="vm-dead-box" data-death-box="wake">
            <span className="vm-dead-label">Waking at</span>
            <b>{d.wakePlace}</b>
            <small>{d.wakeRegion}</small>
          </div>

          <div className="vm-dead-box" data-death-box="kept">
            <span className="vm-dead-label">Kept</span>
            <b>Nothing lost</b>
            <small>Gear, crowns, XP and quests stay with you.</small>
            <div className="vm-dead-mark">
              <div className="vm-dead-mark-head">
                <span>Much-Buried{buriedRank ? ` ${buriedRank}` : ""}</span>
                <em>{buriedRankNo >= MAX_RANK ? countLabel(d.falls, "fall") : `${buriedHave} / ${buriedNeed}`}</em>
              </div>
              <div className="vm-mark-bar" aria-hidden="true">
                <i style={{ width: `${buriedPct}%` }} />
              </div>
              {buriedBoon && <small className="vm-dead-boon">{buriedBoon}</small>}
            </div>
          </div>
        </div>

        {hasAlly && (
          <p className="vm-dead-ally">
            A companion can reach you and pull you up, or you can wake now.
          </p>
        )}

        <div className="vm-dead-actions">
          <button
            ref={wakeRef}
            type="button"
            className="vm-mbtn primary vm-dead-wake"
            disabled={waking}
            onClick={() => api.press("wake")}
          >
            <span>{wakeText}</span>
            {!waking && (
              <kbd className={keyClass} aria-hidden="true">
                {wakeKey}
              </kbd>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}

function Ending({ api, hud }: { api: GameApi; hud: Hud }) {
  const primaryRef = usePanelFocus<HTMLButtonElement>();
  const graveKing = hud.ending === "graveking";
  const stats = hud.stats;
  return (
    <div className="vm-panel-screen">
      <div className="vm-panel ending" role="dialog" aria-modal="true" aria-label={graveKing ? "The Grave King has fallen" : "To be continued"}>
        <div className="vm-wordmark">{graveKing ? "THE GRAVE KING HAS FALLEN" : "TO BE CONTINUED"}</div>
        {graveKing ? (
          <p>The salt road waits.</p>
        ) : (
          <p>
            Finlay kneels in the black rain and does not get up. The Keep is quiet for the first time since the March. Somewhere past the Mire a seal you have never
            seen shifts, and the continent learns your name whether it likes it or not.
          </p>
        )}
        <div className="vm-endstats">
          <div>
            <b>{fmtTime(stats.time)}</b>
            <span>played</span>
          </div>
          <div>
            <b>{hud.level}</b>
            <span>level</span>
          </div>
          <div>
            <b>{stats.kills}</b>
            <span>{stats.kills === 1 ? "foe" : "foes"}</span>
          </div>
          <div>
            <b>{stats.deaths}</b>
            <span>{stats.deaths === 1 ? "fall" : "falls"}</span>
          </div>
        </div>
        <p className="vm-sub">
          The end of this chapter of VEYRMARCH. Your character, gear and world are saved{graveKing ? "." : "; the Frostlands, the Wasteland and the Tear come next."}
        </p>
        <div className="vm-row">
          <button ref={primaryRef} className="vm-mbtn primary" onClick={() => api.press("endClose")}>
            Keep exploring
          </button>
          <button className="vm-mbtn" onClick={() => api.toTitle()}>
            Title
          </button>
        </div>
      </div>
    </div>
  );
}
