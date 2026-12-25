import { MealCard } from "./ui/MealCard";
import { Earthworks } from "./ui/Earthworks";
import { codes, keyLabel } from "./game/bindings";
import { VIEW_RANGES } from "./game/perspective";
import { Children, cloneElement, isValidElement, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { STATION_NAMES, type ZoneId } from "./game/data/zones";
import { ITEMS, RARITY_COLOR, SET_BONUS, type Kind, type Rarity, type Slot } from "./game/data/items";
import { tierOf } from "./game/engine/gfx.ts";
import { GraphicsDetail } from "./ui/GraphicsDetail";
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
import { Crafting } from "./ui/Crafting";
import { Hotbar } from "./ui/Hotbar";
import { hotbarKey } from "./ui/hotbarKey";
import { countLabel } from "./ui/countLabel";
import { shopBuyLabel } from "./ui/shopBuyLabel";
import { finishedQuestMark } from "./ui/finishedQuestMark";
import { zoneArtUrl } from "./ui/zoneArt";
import { xpFill, xpLabel, xpNearLevel } from "./ui/xpLabel";
import { emberSpent } from "./ui/emberSpent";
import { staminaWinded } from "./ui/staminaWinded";
import { healthLow } from "./ui/healthLow";
import { bossFinishing } from "./ui/bossFinishing";
import { compassLabel } from "./ui/compassLabel";
import { compassNear } from "./ui/compassNear";
import { bagItemLabel } from "./ui/bagItemLabel";
import { GearCompare } from "./ui/GearCompare";
import { gearCompare } from "./ui/gearCompare";
import { ItemTip, Pips, tipAt, walkGrid, type PackTip } from "./ui/packGrid";
import { ZoneLoading } from "./ui/ZoneLoading";
import { usePanelFocus } from "./ui/usePanelFocus";
import { PadLayer } from "./ui/PadLayer";
import { PlatformSelect } from "./ui/PlatformSelect";
import { PadSettingsField, PlatformSettings } from "./ui/PlatformSettings";
import { PadButton, PadGlyph } from "./ui/PadGlyph";
import { usePlatform, usePlatformLayout } from "./input/usePad";
import { Homestead } from "./ui/Homestead";
import { CapTalk } from "./ui/CapTalk";
import { FirstLoopOr } from "./ui/FirstLoop";
import { NoticeboardOr, NoticeboardPrompt } from "./ui/Noticeboard";
import { Glyph, IconDefs, ItemIcon } from "./ui/icons";
import { Online, PlayerKey, copyText, hasJoinLink, hasScannedKey } from "./ui/Online";
import Credits from "./ui/Credits";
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

  const platform = usePlatform();
  usePlatformLayout(hud?.mode);
  const booting = !hud || hud.mode === "loading";
  const loadingZone = error ? null : booting ? "over" : hud.loadingZone;
  return (
    <div className="vm-root">
      <canvas ref={canvas} className="vm-canvas" />
      <div ref={overlay} className="vm-overlay" />
      {error && <div className="vm-error" role="alert">This device could not start WebGL: {error}</div>}
      <IconDefs />
      {api && hud && <Screens api={api} hud={hud} />}
      {api && !platform && hud?.mode === "title" && <PlatformSelect api={api} />}
      <PadLayer api={api} hud={hud} open={(what) => {
        if (what === "journal") return api?.journal();
        bagTabHint.current = what;
        api?.press("bag");
      }} />
      {loadingZone && <ZoneLoading zone={loadingZone} progress={booting ? hud?.loading : undefined} indeterminate={booting && !hud} />}
      <div className="vm-fade" style={{ opacity: hud?.fade ?? 0 }} />
      {!loadingZone && hud?.mode === "play" && !hud.home?.building && !hud.banner && !hud.tip && !hud.prompt && <div className="vm-rotate">Turn your phone sideways for the best view.</div>}
    </div>
  );
}

const DEFAULT_LOOK: Look = { body: 1, skin: 1, hair: 0, hairColor: 1, coat: 0, beard: 0 };

function Screens({ api, hud }: { api: GameApi; hud: Hud }) {
  const mode = hud.mode;
  // a ?join=CODE link opens straight into online play
  const [screen, setScreen] = useState<"main" | "solo" | "settings" | "online" | "credits">(() => (hasScannedKey() ? "settings" : hasJoinLink() ? "online" : "main"));
  const [creating, setCreating] = useState<"solo" | "online">("online");
  const [createErr, setCreateErr] = useState("");
  // the Credits panel opened over Settings on the title screen
  const [creditsUp, setCreditsUp] = useState(false);
  // M5: Escape backs out of menu screens. The game's window key handler
  // treats Escape as "close", which is a no-op on the title / character
  // screens, so the menu stack handles it here instead. Skipped while typing
  // in a field, matching the game's own input guard.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== "Escape") return;
      if (/^(INPUT|SELECT|TEXTAREA)$/.test((e.target as HTMLElement)?.tagName)) return;
      if (mode === "create") {
        api.toTitle();
        setScreen(creating);
      } else if ((mode === "title" || mode === "select") && screen !== "main") {
        if (mode === "select") api.toTitle();
        setScreen("main");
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
  if (screen !== "main") cameFrom.current = screen;
  useEffect(() => {
    if (prevScreen.current === "main" && screen !== "main") {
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
      if (creditsUp) {
        // Back closes Credits only: put the Settings entry back
        setCreditsUp(false);
        history.pushState({ veyrScreen: "settings" }, "");
        return;
      }
      if (mode === "create") {
        api.toTitle();
        setScreen(creating);
      } else {
        if (mode === "select") api.toTitle();
        setScreen("main");
      }
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, [mode, creating, creditsUp, api]);
  if (mode === "loading") return null;
  if (mode === "title" || mode === "select") {
    if (screen === "main")
      return <Main focus={cameFrom.current} toOnline={() => setScreen("online")} toSingle={() => setScreen("solo")} toSettings={() => setScreen("settings")} toCredits={() => setScreen("credits")} />;
    return (
      <>
        {/* the painted key art stays for title screens; the selection screen
            hides it so the live 3D character shows through, as the creator does */}
        {mode === "title" && <div className="vm-keyart back" aria-hidden="true" />}
        {screen === "settings" ? (
          <Settings hud={hud} api={api} back={() => setScreen("main")} credits={creditsUp} setCredits={setCreditsUp} />
        ) : screen === "credits" ? (
          <Credits back={() => setScreen("main")} />
        ) : (
          <Online
            key={screen}
            api={api}
            solo={screen === "solo"}
            back={() => setScreen("main")}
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
  if (mode === "create")
    return (
      <Creator
        api={api}
        title="A new character"
        sub="Your character travels with you between worlds: gear, health and progress."
        confirm="Create"
        error={createErr}
        back={() => {
          api.toTitle();
          setScreen(creating);
        }}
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
            api.toTitle();
            setScreen(creating);
          } catch (e) {
            setCreateErr(String((e as Error)?.message ?? e));
          }
        }}
      />
    );
  return <Play api={api} hud={hud} />;
}

function Main({ focus, toOnline, toSingle, toSettings, toCredits }: { focus: "main" | "solo" | "settings" | "online" | "credits"; toOnline: () => void; toSingle: () => void; toSettings: () => void; toCredits: () => void }) {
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
        <button className="vm-credits-link" onClick={toCredits} autoFocus={focus === "credits"}>
          Credits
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
const QUALITY_NOTE: Record<Quality, string> = {
  low: "For phones and older machines: no shadows, grass or glow.",
  medium: "Shadows, grass, real surfaces and glow, for a recent laptop or tablet.",
  high: "Adds reflections, contact shading, light shafts and smoother edges, for a graphics card.",
  ultra: "Finer surfaces, softer shadows, thicker grass and a longer view, for a strong graphics card.",
  cinematic: "Everything at its fullest, with no lowering of resolution. Only for the most powerful machines.",
};
const QUALITY_LABEL: Record<Quality, string> = { low: "Low", medium: "Medium", high: "High", ultra: "Ultra", cinematic: "Cinematic" };
const CAMERA_RANGE: Record<keyof typeof VIEW_RANGES, [string, number]> = { fov: ["Field of view", 1], sensitivity: ["Look speed", 5], bob: ["Head bob", 5] };

/** Focus goes back to the Credits button when the panel over it closes. */
function useCreditsReturn(open: boolean) {
  const ref = useRef<HTMLButtonElement>(null);
  const was = useRef(open);
  useEffect(() => {
    if (was.current && !open) ref.current?.focus({ preventScroll: true });
    was.current = open;
  }, [open]);
  return ref;
}

function Settings({ hud, api, back, credits, setCredits }: { hud: Hud; api: GameApi; back: () => void; credits: boolean; setCredits: (open: boolean) => void }) {
  const backRef = usePanelFocus<HTMLButtonElement>();
  const creditsRef = useCreditsReturn(credits);
  return (
    <>
    <div className="vm-panel-screen" inert={credits}>
      <div className="vm-panel vm-game-menu" role="dialog" aria-modal="true" aria-label="Settings">
        <div className="vm-panel-head">
          <h2>Settings</h2>
          <button ref={backRef} className="vm-icon" onClick={back} aria-label="Back">
            <Glyph name="close" size={22} />
          </button>
        </div>
        <SettingsBody hud={hud} api={api} extra={<PlayerKey />} creditsRef={creditsRef} onCredits={() => setCredits(true)} />
      </div>
    </div>
    {credits && (
      <Credits back={() => setCredits(false)} />
    )}
    </>
  );
}

function HudTextField() {
  const [size, setSize] = useState<HudTextSize>(hudText);
  return (
    <div className="vm-field">
      <label>HUD text</label>
      <div className="vm-seg" role="group" aria-label="HUD text size">
        {HUD_TEXT_SIZES.map((s) => (
          <button key={s} className={size === s ? "on" : ""} aria-pressed={size === s} onClick={() => { setHudText(s); setSize(s); }}>
            {HUD_TEXT_LABEL[s]}
          </button>
        ))}
      </div>
      <p>Makes the names, numbers and notices on the play screen larger. Menus are unchanged.</p>
    </div>
  );
}

function SettingsBody({ hud, api, extra, creditsRef, onCredits }: { hud: Hud; api: GameApi; extra?: React.ReactNode; creditsRef: React.Ref<HTMLButtonElement>; onCredits: () => void }) {
  const muted = hud.muted;
  const touch = useMedia("(pointer: coarse)");
  const musicMuted = hud.musicMuted;
  const view = hud.view;
  const perfHud = hud.perfHud;
  const quality = hud.quality;
  const fps = hud.fps;
  const nowPlaying = hud.nowPlaying;
  const vol = hud.vol;
  return (
    <div className="vm-settings vm-scroll">
      {extra}
      <PlatformSettings api={api} />
      <div className="vm-field">
        <label>Camera</label>
        <div className="vm-seg" role="group" aria-label="Camera perspective">
          {[false, true].map(first => (
            <button key={String(first)} aria-pressed={first === view.first} className={first === view.first ? "on" : ""}
              onClick={() => api.setView({ first })}>{first ? "First person" : "Third person"}</button>
          ))}
        </div>
        <p>{touch ? "Switch in play with the eye. Drag to look." : <>Switch in play with {keyLabel(codes("perspective")[0])} or the eye. In first person, click the world for mouse look and press Esc to release. Drag to look on touchscreens.</>}</p>
        {view.first && <>
          {(Object.keys(CAMERA_RANGE) as (keyof typeof VIEW_RANGES)[]).map((key) => {
            const [label, step] = CAMERA_RANGE[key];
            const [min, max] = VIEW_RANGES[key];
            const shown = key === "bob" && !view.bob ? "Off" : view[key] + (key === "fov" ? "°" : "%");
            return (
            <label className="vm-vol vm-camera-range" key={key}>
              <span>{label}</span>
              <input type="range" aria-label={label} aria-valuetext={shown} min={min} max={max} step={step} value={view[key]}
                onChange={e => api.setView({ [key]: Number(e.target.value) })} />
              <output>{shown}</output>
            </label>); })}
          <p>Reduced motion on your device turns off head bob, camera shake and motion blur.</p>
        </>}
      </div>
      <div className="vm-field">
        <label>Graphics</label>
        <div className="vm-seg vm-seg-five" role="group" aria-label="Graphics quality">
          {(Object.keys(QUALITY_LABEL) as Quality[]).map((q) => (
            <button key={q} className={quality === q ? "on" : ""} aria-pressed={quality === q} onClick={() => api.setQuality(q)}>
              {QUALITY_LABEL[q]}
            </button>
          ))}
        </div>
        {tierOf(quality) === "high" && (
          <div className="vm-vol">
            <span>Motion blur</span>
            <div className="vm-seg" role="group" aria-label="Motion blur">
              <button className={hud.motionBlur ? "on" : ""} aria-pressed={hud.motionBlur} onClick={() => api.setMotionBlur(true)}>
                On
              </button>
              <button className={!hud.motionBlur ? "on" : ""} aria-pressed={!hud.motionBlur} onClick={() => api.setMotionBlur(false)}>
                Off
              </button>
            </div>
          </div>
        )}
        <p>{QUALITY_NOTE[quality]} {fps ? `Now ${fps} fps.` : ""}</p>
        <GraphicsDetail hud={hud} api={api} name={QUALITY_LABEL[quality]} />
      </div>
      <div className="vm-field">
        <label>Sound</label>
        <div className="vm-seg" role="group" aria-label="Sound">
          <button className={!muted ? "on" : ""} aria-pressed={!muted} onClick={() => api.setMuted(false)}>
            On
          </button>
          <button className={muted ? "on" : ""} aria-pressed={muted} onClick={() => api.setMuted(true)}>
            Off
          </button>
        </div>
        {(Object.keys(VOL_LABEL) as (keyof Hud["vol"])[]).map((k) => {
          const name = VOL_LABEL[k];
          const pct = Math.round(vol[k] * 100);
          return (
          <label className="vm-vol" key={k}>
            <span>{name}</span>
            <input type="range" data-vol={k} aria-label={name + " volume"} aria-valuetext={`${pct}%`} min={0} max={100} step={5} value={pct} onChange={(e) => api.setVolume(k, Number(e.target.value) / 100)} />
          </label>
          );
        })}
        <div className="vm-vol">
          <span>Music</span>
          <div className="vm-seg" role="group" aria-label="Music">
            <button className={!musicMuted ? "on" : ""} aria-pressed={!musicMuted} onClick={() => api.setMusicMuted(false)}>
              On
            </button>
            <button className={musicMuted ? "on" : ""} aria-pressed={musicMuted} onClick={() => api.setMusicMuted(true)}>
              Off
            </button>
          </div>
        </div>
        <p aria-live="polite">{muted || musicMuted || vol.music === 0 ? "Music is off." : nowPlaying ? `Now playing: ${nowPlaying}.` : "Music starts with your first tap, click or key."}</p>
      </div>
      <HudTextField />
      <div className="vm-field">
        <label>Controls</label>
        <p>
          Touch: left thumb moves (push to the edge to run), right thumb drags the view. Tap the sword for quick strikes, hold it for a heavy blow. Roll with the arrow. Hold the shield to block; block just as a blow lands to parry. The ring button holds the view on one foe; tap it again to let go.
        </p>
        <Bindings />
      </div>
      <PadSettingsField connected={hud.pad} />
      <div className="vm-field">
        <label>Developer</label>
        <div className="vm-seg" role="group" aria-label="Developer">
          <button className={perfHud ? "on" : ""} aria-pressed={perfHud} onClick={() => api.setPerfHud(!perfHud)}>
            Performance overlay
          </button>
          <button onClick={() => api.perfLog(60)}>Record 60 s</button>
        </div>
        <p>Shows frame times and renderer counts. Record saves a file of one sample a second.</p>
      </div>
      <div className="vm-field">
        <label>Credits</label>
        <button ref={creditsRef} className="vm-mbtn small vm-credits-open" onClick={onCredits}>Who made what</button>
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
          <label>Skin</label>
          <div className="vm-swatches" role="group" aria-label="Skin">
            {SKINS.map((c, i) => (
              <button key={c} className={look.skin === i ? "on" : ""} style={{ background: c }} onClick={() => set({ skin: i })} aria-label={"skin " + (i + 1)} aria-pressed={look.skin === i} />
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
          <div className="vm-swatches" role="group" aria-label="Hair colour">
            {HAIRS.map((c, i) => (
              <button key={c} className={look.hairColor === i ? "on" : ""} style={{ background: c }} onClick={() => set({ hairColor: i })} aria-label={"hair colour " + (i + 1)} aria-pressed={look.hairColor === i} />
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
        </div>
        <div className="vm-field">
          <label>Coat</label>
          <div className="vm-swatches" role="group" aria-label="Coat">
            {COATS.map((c, i) => (
              <button key={c} className={look.coat === i ? "on" : ""} style={{ background: c }} onClick={() => set({ coat: i })} aria-label={"coat " + (i + 1)} aria-pressed={look.coat === i} />
            ))}
          </div>
        </div>
        <div className="vm-creator-actions">
          <button className="vm-mbtn" onClick={back}>
            Back
          </button>
          <button
            className="vm-mbtn primary"
            disabled={busy || !name.trim()}
            aria-label={`${confirm}${busy ? ", working" : !name.trim() ? ", give your character a name first" : ""}`}
            onClick={async () => {
              if (!name.trim()) {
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
            {busy ? "…" : confirm}
          </button>
        </div>
        {(error || localErr) && <p className="vm-err" role="alert">{error || localErr}</p>}
      </div>
    </div>
  );
}

function Compass({ hud }: { hud: Hud }) {
  const span = Math.PI * 0.9;
  const { bearing, camYaw, dist } = hud;
  const near = compassNear(bearing, dist);
  const marks = useMemo(() => ["N", "NE", "E", "SE", "S", "SW", "W", "NW"].map((l, i) => [l, i < 5 ? (i * Math.PI) / 4 : ((i - 8) * Math.PI) / 4] as const), []);
  return (
    <div className="vm-compass" role="img" aria-label={compassLabel(bearing, dist)}>
      {marks.map(([l, a]) => {
        const rel = Math.atan2(Math.sin(a - camYaw), Math.cos(a - camYaw));
        if (Math.abs(rel) > span / 2) return null;
        return (
          <span key={l} className={`vm-cmark${l.length > 1 ? " minor" : l === "N" ? " north" : ""}`} style={{ left: `${50 + (rel / span) * 100}%` }}>
            {l}
          </span>
        );
      })}
      {bearing !== null && (
        <span className={`vm-cobj ${Math.abs(bearing) > span / 2 ? "edge" : ""}${near ? " is-near" : ""}`} style={{ left: `${50 + (Math.max(-span / 2, Math.min(span / 2, bearing)) / span) * 100}%` }}>
          ◆<small>{dist > 3 ? `${Math.round(dist)}m` : ""}</small>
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
  useEffect(() => {
    const cv = ref.current;
    if (!cv || !radar) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const size = cv.clientWidth || 120;
    if (cv.width !== size * dpr) cv.width = cv.height = size * dpr;
    const g = cv.getContext("2d");
    if (!g) return;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, size, size);
    const c = size / 2;
    const k = (c - 7) / radar.r;
    g.beginPath();
    g.arc(c, c, c - 1.5, 0, Math.PI * 2);
    g.fillStyle = "rgba(18,15,12,0.62)";
    g.fill();
    g.strokeStyle = "rgba(231,220,200,0.08)";
    g.lineWidth = 1;
    for (const f of [0.33, 0.66]) {
      g.beginPath();
      g.arc(c, c, (c - 7) * f, 0, Math.PI * 2);
      g.stroke();
    }
    // north tick
    const na = hud.camYaw;
    g.fillStyle = "rgba(231,220,200,0.75)";
    g.font = "600 12px Cinzel, Georgia, serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText("N", c - Math.sin(na) * (c - 8), c - Math.cos(na) * (c - 8));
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
    g.strokeStyle = "rgba(207,164,90,0.4)";
    g.lineWidth = 1.5;
    g.beginPath();
    g.arc(c, c, c - 1.5, 0, Math.PI * 2);
    g.stroke();
  }, [radar, hud.camYaw]);
  if (!radar) return null;
  const clock = clockLabel(hud.hour, hud.online && !hud.online.solo ? hud.online.day : 0);
  const place = hud.place;
  return (
    <button type="button" className={`vm-minimap-button${hud.prompt ? " is-prompt" : ""}`} aria-label={`Minimap${place ? `, ${place}` : ""}, ${clock}. Open the map`} onClick={onOpen}>
      <canvas ref={ref} className="vm-minimap" aria-hidden="true" />
      {place && <span className="vm-mini-place" aria-hidden="true">{place}</span>}
      <span className="vm-mini-clock" aria-hidden="true">{clock}</span>
    </button>
  );
}

const HUNGER_LABEL: Record<Hud["hungerState"], string> = { well_fed: "Well fed", satisfied: "Satisfied", hungry: "Hungry", starving: "Starving" };

function Bar({ v, max, kind: kindGiven, label, aria }: { v: number; max: number; kind: string; label: string; aria?: string }) {
  // Low health (still up, under 30%) reads as low on the HP bar only. Zero health stays a plain empty bar.
  const lowHp = kindGiven === "hp" && healthLow(v, max);
  const kindLow = lowHp ? `${kindGiven} low` : kindGiven;
  // Spent ember (mana <= 0) reads as spent. Any ember above zero returns the bar to normal. Other bars are unchanged.
  const spent = kindLow === "mana" && emberSpent(v, max);
  const kindIn = spent ? `${kindLow} spent` : kindLow;
  // Spent stamina (stam <= 0) reads as winded. Any recovery above the clear line returns the bar to normal. Other bars are unchanged.
  const winded = kindIn === "stam" && staminaWinded(v, max);
  const kind = winded ? `${kindIn} winded` : kindIn;
  const base = `${aria ?? label}${lowHp ? ", low" : ""}${spent ? ", spent" : ""}`;
  const name = winded ? `${base}, spent, winded` : base;
  const shown = Math.ceil(v);
  return (
    <div className={`vm-vbar ${kind}`} role="meter" aria-label={name} aria-valuenow={shown} aria-valuemin={0} aria-valuemax={max} title={name}>
      <i style={{ width: `${Math.max(0, Math.min(100, (v / max) * 100))}%` }} />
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
  const icon = <ItemIcon id="coin_crown" size={size} />;
  return (
    <span className={`vm-crowns${big ? " big" : ""}`} role="img" aria-label={label} title={label}>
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
  const showControls = mode === "play";
  const hasParty = !!hud.online && !hud.online.solo;
  const home = hud.home;
  const building = !!home?.building;
  const tip = hud.tip;
  const banner = hud.banner;
  const hungerState = hud.hungerState;
  const ref = useMedia(REF_LAYOUT);
  const objective = hud.objective;
  const tracker = <FirstLoopOr api={api} hud={hud} onCraft={() => { bagTabHint.current = "craft"; api.press("bag"); }}>{objective ? <QuestTracker title={objective} sub={hud.objectiveSub} /> : null}</FirstLoopOr>;
  const xpRow = useRef<HTMLDivElement>(null);
  const { xp: xpNow, xpLo, xpHi } = hud;
  const xp = xpLabel(xpNow, xpLo, xpHi);
  const near = xpNearLevel(xpNow, xpLo, xpHi);
  const xpTitle = near ? `${xp.title}, almost level ${hud.level + 1}` : xp.title;
  useLayoutEffect(() => {
    xpRow.current?.classList.toggle("near", near);
  }, [near]);
  // The plain health line stays on the progressbar so that readout stays pinned. Nearly beaten is that line plus the finishing suffix, written after React applies the base.
  const bossBar = useRef<HTMLDivElement>(null);
  const boss = hud.boss;
  useLayoutEffect(() => {
    const node = bossBar.current;
    if (!node || !boss) return;
    const plain = `${boss.name}, health ${boss.hp} of ${boss.max}`;
    node.setAttribute("aria-label", bossFinishing(boss.hp, boss.max) ? `${plain}, nearly beaten` : plain);
  }, [boss, boss?.hp, boss?.max, boss?.name]);
  return (
    <>
      <div className={`vm-vignette ${hurt ? "hurt" : ""} ${low ? "low" : ""}`} />
      {showControls && <Controls api={api} hud={hud} />}
      {showControls && !building && !home?.chest && <Hotbar api={api} hud={hud} />}
      {showControls && !building && hud.meal && <MealCard meal={hud.meal} />}
      {showControls && <NoticeboardPrompt api={api} hud={hud} />}
      {showControls && hud.earth && <Earthworks api={api} state={hud.earth} />}
      {showControls && home && <Homestead api={api} home={home} pad={hud.pad} />}
      <div className="vm-hud">
        <div className={hud.combat || hud.boss ? "vm-vitals is-fight" : "vm-vitals"}>
          <div className="vm-id">
            <Portrait />
            <div className="vm-name">
              <span className="vm-name-text">{hud.name}</span>
              <span className="vm-lvl">Lv {hud.level}</span>
            </div>
          </div>
          <Bar v={hp} max={maxHp} kind="hp" label="HP" aria="Health" />
          <Bar v={stam} max={maxStam} kind="stam" label="ST" aria="Stamina" />
          <Bar v={hud.hunger} max={HUNGER_MAX} kind={`food ${hungerState}`} label="FD" aria={`Hunger: ${HUNGER_LABEL[hungerState]}`} />
          {ember && <Bar v={mana} max={maxMana} kind="mana" label="EM" aria="Ember" />}
          {/* className stays a literal so the row's role stays pinned; near is the level-close class. */}
          <div className="vm-xp-row" role="img" title={xpTitle} aria-label={xpTitle} ref={xpRow}>
            <span>XP</span>
            <div className="vm-xp">
              <i style={{ width: `${xpFill(xpNow, xpLo, xpHi)}%` }} />
            </div>
            <span className="vm-xp-num">{xp.num}</span>
          </div>
          <div className="vm-weapon">
            <ItemIcon id={hud.weaponId} size={22} />
            <span>{hud.weapon}</span>
            <Crowns n={hud.crowns} size={16} />
          </div>
          {hasParty && <Party hud={hud} />}
          {ref && !hud.boss && tracker}
        </div>
        {hud.boss ? (
          <div className={`vm-boss${hasParty ? " has-party" : ""}${bossFinishing(hud.boss.hp, hud.boss.max) ? " is-finishing" : ""}`}>
            <div className="vm-boss-name">{hud.boss.name}</div>
            <div className="vm-boss-meter">
              <div
                className="vm-boss-bar"
                role="progressbar"
                aria-label={`${hud.boss.name}, health ${hud.boss.hp} of ${hud.boss.max}`}
                aria-valuemin={0}
                aria-valuemax={hud.boss.max}
                aria-valuenow={hud.boss.hp}
                ref={bossBar}
              >
                <i style={{ width: `${(hud.boss.hp / hud.boss.max) * 100}%` }} />
                <span className="pip" style={{ left: "66%" }} />
                <span className="pip" style={{ left: "33%" }} />
              </div>
              <span className="vm-boss-hp">{hud.boss.hp} / {hud.boss.max} HP</span>
            </div>
            <div className="vm-boss-phase">{hud.boss.phaseName}</div>
          </div>
        ) : (
          <div className={`vm-top${hasParty ? " has-party" : ""}${building ? " is-building" : ""}`}>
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
        {!hud.boss && <Minimap hud={hud} onOpen={() => api.map()} />}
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
        <div className={building ? "vm-toast vm-build-toast" : "vm-toast"} key={toastId} role="status">
          {toast}
        </div>
      )}
      {hint && showControls && (
        <div className="vm-hint-overlay" role="dialog" aria-label="How to play" onPointerDown={closeHint}>
          {hud.pad ? <div className="vm-hint-pad">
            <span><PadButton code={10} /> Left stick: move. Press it to run</span>
            <span><PadGlyph action="perspective" /> Right stick: look. Press it to change view</span>
            <span><PadGlyph action="attack" /> Strike; hold for a heavy blow, or to mine</span>
            <span><PadGlyph action="block" /> Hold to block; time it to parry</span>
            <span><PadGlyph action="dodge" /> Roll through attacks</span>
            <span><PadGlyph action="interact" /> Talk, gather, enter</span>
            <span><PadButton code={4} /> Hold for heal, Ember, steed and building</span>
          </div> : <>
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
          </>}
          <div className="vm-hint-tap">{hud.pad ? "Press any button to begin" : "Tap to begin"}</div>
        </div>
      )}
      {mode === "bag" && <Bag api={api} hud={hud} />}
      {mode === "talk" && hud.talk && <CapTalk hud={hud}>{(h) => <Talk api={api} hud={h} />}</CapTalk>}
      {mode === "shop" && hud.shop && <Shop api={api} hud={hud} />}
      {mode === "journal" && <NoticeboardOr api={api} hud={hud}><Journal api={api} hud={hud} /></NoticeboardOr>}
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
  const [credits, setCredits] = useState(false);
  const creditsRef = useCreditsReturn(credits);
  return (
    <>
    <div className="vm-panel-screen" inert={credits}>
      <div className="vm-panel vm-game-menu" role="dialog" aria-modal="true" aria-label="Paused">
        <div className="vm-panel-art" style={{ backgroundImage: `url(${zoneArtUrl(hud.zone)})` }} />
        <div className="vm-panel-head">
          <h2>Paused</h2>
        </div>
        {hud.online && !hud.online.solo && <WorldCodeRow hud={hud} />}
        <SettingsBody hud={hud} api={api} creditsRef={creditsRef} onCredits={() => setCredits(true)} />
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
    {credits && (
      <Credits back={() => setCredits(false)} />
    )}
    </>
  );
}

/** Other players in the world: name, health, where they are. */
function Party({ hud }: { hud: Hud }) {
  const o = hud.online!;
  const others = o.players.filter((p) => !p.me);
  return (
    <div className="vm-party">
      <div className="vm-party-head">
        <span>{o.world}</span>
        <em>{o.status === "connected" ? o.code : "Reconnecting…"}</em>
      </div>
      {others.length === 0 && <div className="vm-party-empty">Alone here. Share code {o.code}.</div>}
      {others.map((p, i) => (
        <div key={i} className={`vm-party-row ${p.dead ? "down" : ""} ${p.away ? "away" : ""}`} role="img" aria-label={`${p.name}, ${p.away ? "away" : p.dead ? "down" : p.zone}, health ${p.hp} of ${p.max}`}>
          <span>{p.name}</span>
          <small>{p.away ? "away" : p.dead ? "down" : p.zone}</small>
          <i>
            <b style={{ width: `${Math.max(0, Math.min(100, (p.hp / p.max) * 100))}%` }} />
          </i>
        </div>
      ))}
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

/** What an empty place on the body shows, faintly: the plainest thing that goes there. */
const SLOT_GHOST: Partial<Record<Slot, string>> = { off: "arm_oak_shield", head: "arm_leather_head", chest: "arm_leather_chest", hands: "arm_leather_hands", legs: "arm_leather_legs", feet: "arm_leather_feet", trinket: "trk_home_amethyst_ring" };

/** Stands each stat's figure in its own column: a line's first word or words are its name, the rest its value. The words themselves are unchanged. */
function columns(list: React.ReactElement<{ children?: React.ReactNode }>) {
  return cloneElement(list, {}, Children.map(list.props.children, (row) => {
    if (!isValidElement<{ children?: React.ReactNode }>(row)) return row;
    const [name, ...value] = Children.toArray(row.props.children);
    return typeof name === "string" && name.endsWith(" ") && value.length ? cloneElement(row, {}, name, <b>{value}</b>) : row;
  }));
}

function Bag({ api, hud }: { api: GameApi; hud: Hud }) {
  const station = hud.station;
  const [tab, setTab] = useState<"bag" | "craft" | "gear">(() => {
    const hint = bagTabHint.current;
    bagTabHint.current = null;
    return hint ?? (station !== "hand" ? "craft" : "bag");
  });
  const [sel, setSel] = useState<string | null>(null);
  const [tip, setTip] = useState<PackTip>(null);
  const [over, setOver] = useState(-1);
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
    if (i.equipped) {
      if (!wornBySlot.has(i.slot)) wornBySlot.set(i.slot, i);
      if (i.set) setCounts.set(i.set, (setCounts.get(i.set) ?? 0) + 1);
    }
    if (i.id === "arm_cloth") continue;
    items.push(i);
    if (inBagCategory(cat, i.kind, i.id)) shown.push(i);
    const c = bagCategory(i.kind, i.id);
    catCounts.set(c, (catCounts.get(c) ?? 0) + 1);
    if (!selected && i.uid === sel) selected = i;
  }
  /** Hotbar assignment for the item in the detail panel: only weapons, tools and consumables may go on the bar. */
  const usable = !!selected && (selected.kind === "weapon" || selected.kind === "consumable");
  const assignedSlot = selected ? hud.hotbar.slots.findIndex((s) => s.id === selected.id) : -1;
  const main = wornBySlot.get("main");
  const sets = Object.entries(SET_BONUS).filter(([k, b]) => (setCounts.get(k) ?? 0) >= b.pieces);
  const setBonus = selected?.set ? SET_BONUS[selected.set] : undefined;
  const load = hud.load;
  const overloaded = load !== null && load > LOAD_LIMIT;
  const hungerState = hud.hungerState;
  const { hunger, crowns, level, xp, xpLo, xpHi, hp, maxHp, stam, maxStam, defence } = hud;
  const waystoneNote = hud.waystoneNote;
  /** Skills, Journal and Map are their own screens: the tab closes the bag and opens them. */
  const leaveTo = (to: "skills" | "journal" | "map") => {
    api.press("close");
    if (to === "map") api.map();
    else {
      journalTabHint.current = to === "skills" ? "talents" : null;
      api.journal();
    }
  };
  const stats = columns(
    <div className="vm-stats">
      <span>Level {level} · {xpLabel(xp, xpLo, xpHi).title}</span>
      <span>Health {hp}/{maxHp}</span>
      <span>Stamina {Math.ceil(stam)}/{maxStam}</span>
      <span>Food {hunger}/{HUNGER_MAX}</span>
      <span>Damage {main?.dmg ?? ITEMS.wpn_fists.damage}</span>
      <span>Defence {defence}</span>
      {load !== null && <span>Carry weight {load}/{LOAD_LIMIT}</span>}
      <span>{countLabel(crowns, "Crown")}</span>
      {sets.map(([k, b]) => (
        <span key={k} className="vm-setbonus">{b.name}: {b.text}</span>
      ))}
    </div>
  );
  return (
    <div className="vm-panel-screen">
      <div className="vm-panel bag vm-game-menu" role="dialog" aria-modal="true" aria-label={tab === "craft" ? "Crafting" : tab === "gear" ? "Equipment" : "Backpack"}>
        <div className="vm-panel-head">
          <div className="vm-tabs vm-pack-tabs" role="group" aria-label="Backpack sections">
            <button className={tab === "bag" ? "on" : ""} aria-pressed={tab === "bag"} onClick={() => setTab("bag")}>
              <Glyph name="bag" size={18} /><span className="vm-tab-label">Backpack</span>
            </button>
            <button className={tab === "craft" ? "on" : ""} aria-pressed={tab === "craft"} onClick={() => setTab("craft")}>
              <CraftGlyph size={18} /><span className="vm-tab-label">Craft {station !== "hand" && <em>· {STATION_NAMES[station]}</em>}</span>
            </button>
            <button className={tab === "gear" ? "on" : ""} aria-pressed={tab === "gear"} onClick={() => setTab("gear")}>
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
        {tab === "bag" ? (
          <>
            <div className="vm-bag vm-pack">
              <div className="vm-bag-cats vm-scroll" role="group" aria-label="Item categories">
                {BAG_CATS.map(([c, label, icon]) => {
                  const n = c === "all" ? items.length : catCounts.get(c) ?? 0;
                  return (
                    <button key={c} type="button" className={cat === c ? "on" : ""} aria-pressed={cat === c} aria-label={`${label}, ${countLabel(n, "item")}`} onClick={() => setCat(c)}>
                      {icon ? <ItemIcon id={icon} size={22} /> : <Glyph name="bag" size={20} />}
                      <span>{label}</span>
                      <em>{n}</em>
                    </button>
                  );
                })}
              </div>
              <div className="vm-grid vm-scroll" onKeyDown={walkGrid} onScroll={() => tip && setTip(null)}>
                {shown.length === 0 && <p className="vm-sub vm-grid-note">{items.length === 0 ? "Empty. Gather flint and wood in the forest." : "Nothing of this kind."}</p>}
                {shown.map((i) => (
                  <button key={i.uid} className={`vm-item ${sel === i.uid ? "on" : ""} ${i.equipped ? "eq" : ""}`} aria-label={bagItemLabel(i)} aria-pressed={sel === i.uid} style={{ borderColor: i.rarity !== "common" ? RARITY_COLOR[i.rarity as Rarity] : undefined }} onClick={() => setSel(i.uid)}
                    onDoubleClick={() => i.slot !== "none" && !i.equipped && api.equip(i.uid)}
                    onPointerEnter={(e) => e.pointerType === "mouse" && setTip(tipAt(e.currentTarget, i.uid))} onPointerLeave={() => setTip(null)}
                    onFocus={(e) => e.currentTarget.matches(":focus-visible") && setTip(tipAt(e.currentTarget, i.uid))} onBlur={() => setTip(null)}
                    draggable={i.kind === "weapon" || i.kind === "consumable"} onDragStart={(e) => { e.dataTransfer.setData("text/plain", i.id); setSel(i.uid); setTip(null); }}>
                    <ItemIcon id={i.id} size={38} />
                    <Pips rarity={i.rarity} />
                    {!i.equipped && gearCompare(i.id, all)?.tone === "up" && <u aria-hidden="true">▲</u>}
                    {i.count > 1 && <b>{i.count}</b>}
                    {i.equipped && <em>E</em>}
                  </button>
                ))}
                {Array.from({ length: Math.max(0, 20 - shown.length) }, (_, k) => (
                  <div key={`e${k}`} className="vm-item vm-item-empty" aria-hidden />
                ))}
              </div>
              <div className="vm-detail vm-scroll">
                {selected ? (
                  <>
                    <div className="vm-detail-head">
                      <div className="vm-detail-art" style={{ borderColor: selected.rarity !== "common" ? RARITY_COLOR[selected.rarity as Rarity] : undefined }}>
                        <ItemIcon id={selected.id} size={84} />
                      </div>
                      <div>
                        <h3 style={{ color: RARITY_COLOR[selected.rarity as Rarity] }}>{selected.name}</h3>
                        <p className="vm-rarity"><Pips rarity={selected.rarity} />{selected.rarity} · tier {selected.tier}</p>
                      </div>
                    </div>
                    {selected.desc && <p className="vm-detail-desc">{selected.desc}</p>}
                    <dl className="vm-detail-stats">
                      <dt>Type</dt><dd>{KIND_LABEL[selected.kind as Kind] ?? selected.kind}</dd>
                      {selected.dmg > 0 && <><dt>Damage</dt><dd>{selected.dmg}</dd></>}
                      {selected.def > 0 && <><dt>Defence</dt><dd>{selected.def}</dd></>}
                      <dt>Quantity</dt><dd>{selected.count}</dd>
                      {selected.equipped && <><dt>Status</dt><dd>Equipped</dd></>}
                    </dl>
                    {!selected.equipped && <GearCompare id={selected.id} held={all} uid={selected.uid} />}
                    {selected.modText && <p className="vm-passive">{selected.modText}</p>}
                    {selected.passive && <p className="vm-passive">{selected.passive}</p>}
                    {setBonus && <p className="vm-sub">Set: {setBonus.name}, {setBonus.pieces} pieces. {setBonus.text}</p>}
                    {selected.food > 0 && <p className="vm-sub">Food: fills hunger by {selected.food}{selected.raw ? " (raw: cook it for far more)" : ""}</p>}
                    <div className="vm-detail-actions">
                      {(selected.kind === "consumable" || selected.raw) && (
                        <button className="vm-mbtn primary small" aria-label={`${selected.food > 0 ? (selected.raw ? "Eat raw" : "Eat") : "Use"} ${selected.name}`} onClick={() => api.use(selected.uid)}>
                          {selected.food > 0 ? (selected.raw ? "Eat raw" : "Eat") : "Use"}
                        </button>
                      )}
                      {selected.slot !== "none" && !selected.equipped && (
                        <button className="vm-mbtn primary small" aria-label={`Equip ${selected.name}`} onClick={() => api.equip(selected.uid)}>
                          Equip
                        </button>
                      )}
                    </div>
                    <div className="vm-hot-assign">
                      <p className="vm-sub">Hotbar — choose a slot to put this item there{assignedSlot >= 0 ? ` (now in slot ${hotbarKey(assignedSlot)})` : ""}.</p>
                      <div className="vm-hot-pick" role="group" aria-label="Assign to hotbar slot">
                        {hud.hotbar.slots.map((s, i) => (
                          <button key={i} type="button"
                            className={`vm-hot-pick-slot${s.id ? " is-filled" : ""}${assignedSlot === i ? " is-here" : ""}${over === i ? " is-drop" : ""}${s.kind === "consumable" ? " is-consumable" : ""}`}
                            disabled={!usable}
                            aria-label={(assignedSlot === i ? `Remove ${selected.name} from hotbar slot ${hotbarKey(i)}` : `Put ${selected.name} in hotbar slot ${hotbarKey(i)}${s.id ? ` (now ${s.name})` : ""}`) + `${usable ? "" : ", only weapons, tools and consumables go on the hotbar"}`}
                            title={assignedSlot === i ? "Choose again to remove" : s.id ? s.name : `Slot ${hotbarKey(i)}`}
                            onClick={() => (assignedSlot === i ? api.hotbarClear(i) : api.hotbarAssign(i, selected.id))}
                            onDragOver={(e) => { e.preventDefault(); if (over !== i) setOver(i); }} onDragLeave={() => setOver(-1)}
                            onDrop={(e) => { e.preventDefault(); setOver(-1); if (usable) api.hotbarAssign(i, selected.id); }}>
                            <span className="vm-hot-pick-key">{hotbarKey(i)}</span>
                            {s.id ? <ItemIcon id={s.id} size={26} /> : <span className="vm-hot-pick-empty">—</span>}
                          </button>
                        ))}
                      </div>
                      {assignedSlot >= 0 && <p className="vm-sub">Choose its slot again to take it off the hotbar.</p>}
                      {!usable && <p className="vm-sub">Only weapons, tools and consumables go on the hotbar.</p>}
                    </div>
                    {selected.enchants.length > 0 && (
                      <div className="vm-enchants">
                        <p className="vm-sub">The enchanter can set one rune (it replaces any other):</p>
                        {selected.enchants.map((e) => (
                          <div key={e.id} className={`vm-enchant ${e.ok ? "ok" : ""}`}>
                            <div>
                              <b>{e.name}</b> <span>{e.text}</span>
                              <em>{e.cost}</em>
                            </div>
                            <button className="vm-mbtn small primary" disabled={!e.ok} aria-label={`Set ${e.name} on ${selected.name}: ${e.cost}${e.ok ? "" : ", not enough materials"}`} onClick={() => api.enchant(selected.uid, e.id)}>
                              Set
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </>
                ) : (
                  <p className="vm-sub">Select an item to see it here.</p>
                )}
              </div>
            </div>
            <div className="vm-bag-foot">
              {load !== null && (
                <span className={`vm-weight${overloaded ? " over" : ""}`}>
                  <b>Carry weight</b> {load}/{LOAD_LIMIT}{overloaded ? " · Overloaded" : ""}
                  <i style={{ width: `${Math.min(100, (load / LOAD_LIMIT) * 100)}%` }} />
                </span>
              )}
              <span className={`vm-hunger-stat ${hungerState}`}>Hunger {HUNGER_LABEL[hungerState]} · {hunger}/{HUNGER_MAX}</span>
              {hud.homeTravel && (hud.online?.solo
                ? <button className="vm-mbtn small" onClick={api.recall}>Home Stone · Recall</button>
                : <span>Home Stone · Single Player only</span>)}
              <Crowns n={crowns} iconFirst />
            </div>
            <ItemTip tip={tip} items={all} />
          </>
        ) : tab === "gear" ? (
          <div className="vm-gear-tab vm-scroll">
            <div className="vm-slots">
              {SLOTS.map(([slot, label]) => {
                const it = wornBySlot.get(slot);
                const name = it ? it.name : slot === "main" ? "Fists" : "Empty";
                return (
                  <button key={slot} className={`vm-gslot ${it && sel === it.uid ? "on" : ""}`} disabled={!it} aria-pressed={!!it && sel === it.uid} aria-label={`${label}: ${name}`} onClick={() => it && (setSel(it.uid), setTab("bag"))} title={it ? `${label}: ${name}` : label}>
                    <span className="vm-gslot-label">{label}</span>
                    {it ? <ItemIcon id={it.id} size={36} /> : slot === "main" ? <ItemIcon id="wpn_fists" size={36} /> : <div className="vm-empty">{SLOT_GHOST[slot] && <ItemIcon id={SLOT_GHOST[slot]} size={36} />}</div>}
                    <span>{name}</span>
                  </button>
                );
              })}
            </div>
            {stats}
          </div>
        ) : (
          <Crafting api={api} hud={hud} />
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
  const { items: carried } = hud;
  const [tab, setTab] = useState<"buy" | "sell">("buy");
  const closeRef = usePanelFocus<HTMLButtonElement>();
  return (
    <div className="vm-panel-screen">
      <div className="vm-panel bag" role="dialog" aria-modal="true" aria-label={name}>
        <div className="vm-panel-head">
          <div className="vm-tabs" role="group" aria-label={buys ? "Buy or sell" : "Buy"}>
            <button className={tab === "buy" ? "on" : ""} aria-pressed={tab === "buy"} onClick={() => setTab("buy")}>
              Buy
            </button>
            {buys && (
              <button className={tab === "sell" ? "on" : ""} aria-pressed={tab === "sell"} onClick={() => setTab("sell")}>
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
          {tab === "buy"
            ? stock.length === 0
              ? <p className="vm-sub">Nothing for sale here.</p>
              : stock.map((it) => {
                const price = countLabel(it.price, "crown");
                const buyLabel = shopBuyLabel({ name: it.name, price: it.price, ok: it.ok }, crowns, price);
                return (
                <div key={it.id} className={`vm-craft ${it.ok ? "ok" : ""}`}>
                  <ItemIcon id={it.id} size={40} />
                  <div className="vm-craft-text">
                    <b>{it.name}</b>
                    <span>{price}</span>
                    <GearCompare id={it.id} held={carried} tier />
                  </div>
                  <button className="vm-mbtn small primary" disabled={!it.ok} aria-label={buyLabel} title={buyLabel} onClick={() => api.buy(it.id, 1)}>
                    Buy
                  </button>
                </div>
                );
              })
            : sell.length === 0
              ? <p className="vm-sub">Nothing they want. Equipped and soulbound things stay with you.</p>
              : sell.map((it) => {
                  const price = countLabel(it.price, "crown");
                  return (
                  <div key={it.uid} className="vm-craft ok">
                    <ItemIcon id={it.id} size={40} />
                    <div className="vm-craft-text">
                      <b>{it.name}{it.count > 1 ? ` ×${it.count}` : ""}</b>
                      <span>{price} each</span>
                    </div>
                    <button className="vm-mbtn small" aria-label={`Sell one ${it.name} for ${price}`} onClick={() => api.sell(it.uid, 1)}>
                      Sell
                    </button>
                    {it.count > 1 && (
                      <button className="vm-mbtn small" aria-label={`Sell all ${it.count} ${it.name} for ${countLabel(it.price * it.count, "crown")}`} onClick={() => api.sell(it.uid, it.count)}>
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
  const panel = useRef<HTMLDivElement>(null);
  const close = usePanelFocus<HTMLButtonElement>();
  const byZone = new Map<string, typeof m.shrines>();
  for (const s of m.shrines) {
    const list = byZone.get(s.zoneName);
    if (list) list.push(s);
    else byZone.set(s.zoneName, [s]);
  }
  return (
    <div className="vm-panel-screen vm-map-screen">
      <div className="vm-panel wide vm-map-panel" ref={panel} role="dialog" aria-modal="true" aria-labelledby="vm-map-heading"
        onKeyDown={(event) => {
          if (event.key !== "Tab") return;
          const stops = panel.current?.querySelectorAll<HTMLButtonElement>("button:not(:disabled)");
          if (!stops?.length) return;
          const first = stops[0];
          const last = stops[stops.length - 1];
          if (event.shiftKey ? event.target === first : event.target === last) {
            event.preventDefault();
            (event.shiftKey ? last : first).focus();
          }
        }}>
        <div className="vm-panel-head">
          <h2 id="vm-map-heading">Map</h2>
          <button ref={close} className="vm-icon" onClick={() => api.press("close")} aria-label="Close">
            <Glyph name="close" size={22} />
          </button>
        </div>
        <p className="vm-sub" role="status">{hud.waystoneNote || (m.here ? "Travel to a waystone or shrine you have found, or close to stay." : "Rest at a shrine to travel.")}</p>
        <div className="vm-journal vm-scroll">
          <PaintedMap chart={m.chart} />
          <h3 className="vm-chart-name">Shrines</h3>
          {[...byZone].map(([zn, shrines]) => (
            <div key={zn}>
              <h3 className="vm-zone-head" style={{ backgroundImage: `linear-gradient(90deg, rgba(20,17,14,.92) 0%, rgba(20,17,14,.35) 60%, rgba(20,17,14,.1)), url(${zoneArtUrl(shrines[0].zone as ZoneId)})` }}>
                {zn}
              </h3>
              {shrines.map((s) => (
                  <div key={s.id} className={`vm-craft ${s.known ? "ok" : ""}`}>
                    <div className="vm-craft-text">
                      <b>{s.name}</b>
                      <span>{s.here ? "You are here" : s.known ? "Found" : "Not found yet"}</span>
                    </div>
                    <button className="vm-mbtn small primary" disabled={!s.known || s.here || !m.here} aria-label={s.here ? `${s.name}, ${s.zoneName}: you are here` : !s.known ? `${s.name}, ${s.zoneName}: not found yet` : !m.here ? `Travel to ${s.name}, ${s.zoneName}: rest at a shrine to travel` : `Travel to ${s.name}, ${s.zoneName}`} onClick={() => api.travel(s.id)}>
                      Travel
                    </button>
                  </div>
                ))}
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
  const bounties = codex?.bounties ?? [];
  const finds = codex?.finds;
  const tal = codex?.talents;
  const dis = codex?.disciplines;
  const focusFull = dis ? dis.used >= dis.slots : false;
  const marks = codex?.marks ?? [];
  const beasts = codex?.beasts ?? [];
  const places = codex?.places ?? [];
  const deeds = codex?.deeds ?? [];
  const card = codex?.card;
  const marksRanks = marks.reduce((n, m) => n + m.rank, 0);
  const placesFound = places.filter((p) => p.found).length;
  const beastsSlain = beasts.filter((b) => b.kills > 0).length;
  const bountiesPaid = bounties.filter((b) => b.paid).length;
  const deedsDone = deeds.filter((d) => d.done).length;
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
          <button className={tab === "quests" ? "on" : ""} aria-pressed={tab === "quests"} aria-label={`Quests, ${live.length} active`} onClick={() => setTab("quests")}>
            Quests <em>{live.length}</em>
          </button>
          <button className={tab === "marks" ? "on" : ""} aria-pressed={tab === "marks"} aria-label={`Marks, ${marksRanks} of ${marks.length * MAX_RANK} ranks earned`} onClick={() => setTab("marks")}>
            Marks <em>{marksRanks}/{marks.length * MAX_RANK}</em>
          </button>
          <button className={tab === "places" ? "on" : ""} aria-pressed={tab === "places"} aria-label={`Places, ${placesFound} of ${places.length} places found`} onClick={() => setTab("places")}>
            Places <em>{placesFound}/{places.length}</em>
          </button>
          <button className={tab === "beasts" ? "on" : ""} aria-pressed={tab === "beasts"} aria-label={`Bestiary, ${beastsSlain} of ${beasts.length} beasts slain`} onClick={() => setTab("beasts")}>
            Bestiary <em>{beastsSlain}/{beasts.length}</em>
          </button>
          {bounties.length > 0 && (
            <button className={tab === "bounties" ? "on" : ""} aria-pressed={tab === "bounties"} aria-label={`Bounties, ${bountiesPaid} of ${bounties.length} bounties paid`} onClick={() => setTab("bounties")}>
              Bounties <em>{bountiesPaid}/{bounties.length}</em>
            </button>
          )}
          <button className={tab === "disciplines" ? "on" : ""} aria-pressed={tab === "disciplines"} aria-label={`Disciplines${focusFree > 0 ? `, ${focusFree} focus free` : ""}`} onClick={() => setTab("disciplines")}>
            Disciplines {focusFree > 0 && <em>{focusFree}</em>}
          </button>
          <button className={tab === "talents" ? "on" : ""} aria-pressed={tab === "talents"} aria-label={`Talents${talentFree > 0 ? `, ${countLabel(talentFree, "point")} to spend` : ""}`} onClick={() => setTab("talents")}>
            Talents {talentFree > 0 && <em>{talentFree}</em>}
          </button>
          <button className={tab === "deeds" ? "on" : ""} aria-pressed={tab === "deeds"} aria-label={`Deeds, ${deedsDone} of ${deeds.length} deeds done`} onClick={() => setTab("deeds")}>
            Deeds <em>{deedsDone}/{deeds.length}</em>
          </button>
        </div>
        {tab === "bounties" && (
          <div className="vm-journal vm-scroll">
            <p className="vm-sub">{bounties.length} {bounties.length === 1 ? "bounty stands" : "bounties stand"} on the board. Kill what is asked, then claim the pay here. A new board goes up when all are paid.</p>
            {bounties.map((b) => (
              <div key={b.id} className={`vm-quest ${b.paid ? "done" : "main"}`}>
                <b>
                  {b.name}
                  <em>{b.paid ? "Paid" : `${b.n}/${b.of}`}</em>
                </b>
                <span>{b.text}</span>
                <small>Pays {b.reward}</small>
                {!b.paid && b.n >= b.of && (
                  <button className="vm-mbtn small primary vm-claim" aria-label={`Claim ${b.name}: pays ${b.reward}`} onClick={() => api.claimBounty(b.id)}>
                    Claim
                  </button>
                )}
              </div>
            ))}
            {finds && <p className="vm-sub">Off the roads: {countLabel(finds.caches, "hidden cache")} opened, {countLabel(finds.stones, "rune stone")} read.</p>}
          </div>
        )}
        {tab === "disciplines" && dis && (
          <div className="vm-journal vm-scroll">
            <p className="vm-sub">
              No classes. A Technique opens when your level allows it and a Mark proves you already fight that way. Every open Technique is yours for good; hold{" "}
              {dis.slots === 1 ? "one" : dis.slots} in focus at a time and change your mind whenever no fight is on.
              {dis.nextSlot > 0 && ` Another focus slot opens at level ${dis.nextSlot}.`}
            </p>
            <p className="vm-sub vm-focus-count">
              In focus: <b>{dis.used}/{dis.slots}</b>
            </p>
            <div className="vm-talents">
              {dis.list.map((d) => (
                <div key={d.id} className={`vm-tree ${d.open ? "" : "shut"}`}>
                  <h3>{d.name}</h3>
                  <small>{d.sub}</small>
                  {d.techniques.map((t) => {
                    const { name, focused, open, needs, text } = t;
                    return (
                    <button
                      key={t.id}
                      className={`vm-talent vm-technique ${focused ? "has" : ""} ${open ? "" : "locked"}`}
                      disabled={!open || (!focused && focusFull)}
                      aria-pressed={focused}
                      aria-label={!open ? `${name}, closed. Needs: ${needs}` : !focused && focusFull ? `Put ${name} in focus, every slot is full` : `${focused ? "Take" : "Put"} ${name} ${focused ? "out of" : "in"} focus`}
                      onClick={() => api.focus(t.id)}
                    >
                      <b>
                        {name}
                        <em>{focused ? "In focus" : open ? "Open" : "Closed"}</em>
                      </b>
                      <span>{text}</span>
                      {!open && <small>Needs: {needs}</small>}
                      {open && !focused && focusFull && <small>Every slot is full. Take one out of focus first.</small>}
                    </button>
                    );
                  })}
                </div>
              ))}
            </div>
          </div>
        )}
        {tab === "talents" && tal && (
          <div className="vm-journal vm-scroll">
            <p className="vm-sub">
              {tal.free > 0 ? `${tal.free} point${tal.free > 1 ? "s" : ""} to spend. ` : "No points to spend. "}One point comes with each level up to {TALENT_LEVEL_CAP}. There are more ranks than points, so choose.
            </p>
            <div className="vm-talents">
              {tal.trees.map((t) => (
                <div key={t.id} className="vm-tree">
                  <h3>{t.name}</h3>
                  <small>{t.sub}</small>
                  {t.list.map((d) => {
                    const rank = `${d.name}, rank ${d.rank} of ${d.max}`;
                    const verb = d.rank > 0 ? "Raise" : "Learn";
                    return (
                    <button key={d.id} className={`vm-talent ${d.rank > 0 ? "has" : ""}`} disabled={tal.free <= 0 || d.rank >= d.max} aria-label={d.rank >= d.max ? `${rank}, maxed` : tal.free <= 0 ? `${verb} ${rank}, no points to spend` : `${verb} ${rank}`} onClick={() => api.learn(d.id)}>
                      <b>
                        {d.name}
                        <em>{d.rank}/{d.max}</em>
                      </b>
                      <span>{d.text}</span>
                      {d.next && tal.free > 0 && <small>Next: {d.next}</small>}
                    </button>
                    );
                  })}
                </div>
              ))}
            </div>
          </div>
        )}
        {tab === "marks" && (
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
            {marks.map((m) => (
              <div key={m.id} className={`vm-quest vm-mark ${m.rank > 0 ? "main" : ""}`}>
                <b>
                  {m.name}
                  <em>{m.rank > 0 ? "Rank " + RANK_NAMES[m.rank] : "Unmarked"}</em>
                </b>
                <span>{m.rank > 0 ? m.boon : m.how}</span>
                {m.rank < MAX_RANK ? (
                  <>
                    <div className="vm-mark-bar">
                      <i style={{ width: `${Math.min(100, (m.have / m.need) * 100)}%` }} />
                    </div>
                    <small>
                      {m.have}/{m.need} · {m.rank > 0 ? m.how + " " : ""}Next: {m.next}
                    </small>
                  </>
                ) : (
                  <small>Fully marked.</small>
                )}
              </div>
            ))}
          </div>
        )}
        {tab === "places" && (
          <div className="vm-journal vm-scroll">
            <p className="vm-sub">Hidden places. People will tell you where to look, if you stop and talk.</p>
            {places.map((p) => (
              <div key={p.id} className={`vm-quest ${p.found ? "main" : ""} ${p.heard || p.found ? "" : "done"}`}>
                <b>
                  {p.heard || p.found ? p.name : <span role="img" aria-label="Unknown place">? ? ?</span>}
                  {p.found && <em>Found</em>}
                </b>
                <span>{p.heard ? p.line : p.found ? "Found without being told." : "No one has told you of this yet."}</span>
              </div>
            ))}
          </div>
        )}
        {tab === "beasts" && (
          <div className="vm-journal vm-scroll">
            {beasts.map((b) => (
              <div key={b.id} className={`vm-quest ${b.boss ? "main" : ""} ${b.seen ? "" : "done"}`}>
                <b>
                  {b.seen ? b.name : <span role="img" aria-label="Unknown beast">? ? ?</span>}
                  {b.kills > 0 && (
                    <em>
                      {STUDY_NAMES[b.rank]} ×{b.kills}
                    </em>
                  )}
                </b>
                <span>{b.kills > 0 ? b.lore : b.seen ? "Seen, not yet beaten. Kill one to learn its ways." : "Not yet met."}</span>
                {b.notes.map((n) => (
                  <span key={n}>{n}</span>
                ))}
                {b.seen && (
                  <small>
                    {b.where}
                    {b.next && " · " + b.next}
                  </small>
                )}
              </div>
            ))}
          </div>
        )}
        {tab === "deeds" && (
          <div className="vm-journal vm-scroll">
            {deeds.map((d) => (
              <div key={d.id} className={`vm-quest ${d.done ? "main" : "done"}`}>
                <b>
                  {d.name}
                  {d.done && <em>Done</em>}
                </b>
                <span>{d.text}</span>
              </div>
            ))}
          </div>
        )}
        {tab === "quests" && <div className="vm-journal vm-scroll">
          {live.length === 0 && <p className="vm-sub">No open quests. People in towns have work; talk to them.</p>}
          {live.map((j) => (
            <div key={j.id} className={`vm-quest ${j.main ? "main" : ""} ${j.tracked ? "tracked" : ""}`}>
              <button className="vm-quest-follow" aria-pressed={j.tracked} aria-label={`${j.tracked ? "Stop following" : "Follow"} ${j.name}`} onClick={() => api.follow(j.id)}>{j.tracked ? "Following" : "Follow"}</button>
              <b>{j.name}{j.shared && <em> · Party mission</em>}</b>
              <span>
                {j.step} {j.progress && <em>{j.progress}</em>}
              </span>
              <small>{j.sub} · step {j.stepN} of {j.steps}</small>
            </div>
          ))}
          {!!codex?.story.length && <h3>The Second Bell</h3>}
          {codex?.story.map((s) => (
            <div key={s.id} className="vm-quest story">
              <b>{s.name}</b>
              <span>{s.text}</span>
              {s.lead && <small>{s.lead}</small>}
            </div>
          ))}
          {done.length > 0 && <h3>Done</h3>}
          {done.map((j) => (
            <div key={j.id} className={`vm-quest done${j.main ? " main" : ""}`}>
              <b>
                {j.name}
                <em>{finishedQuestMark(j)}</em>
              </b>
            </div>
          ))}
        </div>}
      </div>
    </div>
  );
}

function Talk({ api, hud }: { api: GameApi; hud: Hud }) {
  const { name, role, text, shop, more, trades, choices } = hud.talk!;
  const [shown, setShown] = useState(0);
  useEffect(() => {
    setShown(0);
    const id = setInterval(() => setShown((n) => (n >= text.length ? n : n + 2)), 16);
    return () => clearInterval(id);
  }, [text]);
  const done = shown >= text.length;
  return (
    <div className="vm-talk-wrap" onPointerDown={() => (done ? api.press("talk") : setShown(text.length))}>
      <div className="vm-talk" role="dialog" aria-label={name ? `Talking with ${name}` : "Conversation"} onPointerDown={(e) => e.stopPropagation()} onClick={() => (done ? api.press("talk") : setShown(text.length))}>
        {name && (
          <div className="vm-talk-name">
            {name}
            {role && <small>{role}</small>}
          </div>
        )}
        <p role="img" aria-label={text}><span aria-hidden="true">{text.slice(0, shown)}</span></p>
        {shop && done && !more && (
          <div className="vm-trades" onClick={(e) => e.stopPropagation()}>
            <button className="vm-mbtn small primary" aria-label={name ? `Trade with ${name}` : "Trade"} onClick={() => api.openShop(shop!)}>
              Trade
            </button>
          </div>
        )}
        {!!choices?.length && done && (
          <div className="vm-replies" onClick={(e) => e.stopPropagation()}>
            {choices.map((c) => (
              <button key={c.i} className="vm-mbtn small vm-reply" onClick={() => api.choose(c.i)}>
                {c.text}
              </button>
            ))}
          </div>
        )}
        {trades.length > 0 && done && (
          <div className="vm-trades" onClick={(e) => e.stopPropagation()}>
            {trades.map((tr) => (
              <button key={tr.id} className="vm-mbtn small" disabled={!tr.ok} aria-label={`${tr.label}${tr.ok ? "" : ", not enough materials"}`} onClick={() => api.trade(tr.id)}>
                {tr.label}
              </button>
            ))}
          </div>
        )}
        <div className="vm-talk-more">{done ? (more ? (hud.pad ? "A to continue" : "Tap to continue") : choices?.length ? "Choose a reply" : hud.pad ? "B to close" : "Tap to close") : ""}</div>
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
  const buriedPct = Math.min(100, (buried.have / Math.max(1, buried.need)) * 100);
  const buriedRank = RANK_NAMES[buried.rank] || "";


  return (
    <div
      className={`vm-dead${hasAlly ? " online" : ""}${d.waking ? " waking" : ""}`}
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
                <em>{buried.rank >= MAX_RANK ? countLabel(d.falls, "fall") : `${buried.have} / ${buried.need}`}</em>
              </div>
              <div className="vm-mark-bar" aria-hidden="true">
                <i style={{ width: `${buriedPct}%` }} />
              </div>
              {buried.boon && <small className="vm-dead-boon">{buried.boon}</small>}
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
            disabled={d.waking}
            onClick={() => api.press("wake")}
          >
            <span>{d.waking ? "Waking…" : "Wake"}</span>
            {!d.waking && (
              <kbd className={`vm-dead-key${pad ? " pad" : ""}`} aria-hidden="true">
                {pad ? "A" : "E / Enter"}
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
