import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { STATION_NAMES } from "./game/data/zones";
import { RARITY_COLOR, SET_BONUS, type Rarity } from "./game/data/items";
import type { GameApi, Hud, Look, Quality } from "./game/Game";
import { LOAD_LIMIT, isHeal } from "./game/rules";
import { RANK_NAMES } from "./game/data/marks";
import { CombatCluster, TouchLayer } from "./ui/hud/Controls";
import { BuildEntry, Hotbar, Prompt } from "./ui/hud/Dock";
import { Vitals } from "./ui/hud/Vitals";
import { QuestTracker } from "./ui/hud/QuestTracker";
import { Compass } from "./ui/hud/Compass";
import { Minimap } from "./ui/hud/Minimap";
import { NavBar } from "./ui/hud/NavBar";
import { RealmChip } from "./ui/hud/RealmChip";
import { ZoneLoading } from "./ui/ZoneLoading";
import { Homestead } from "./ui/Homestead";
import { Glyph, IconDefs, ItemIcon } from "./ui/icons";
import { Online, PlayerKey, copyText, hasJoinLink } from "./ui/Online";
import { TitleBackdrop } from "./ui/TitleBackdrop";
import { PaintedMap } from "./ui/PaintedMap";
import { Realm } from "./net/realm";

const SKINS = ["#f0d8c0", "#e2c0a0", "#c8a080", "#a07858", "#6e4a32"];
const HAIRS = ["#2a2118", "#5a3a22", "#8a5a2a", "#b89a6a", "#9a3a22", "#d8d0c4"];
const COATS = ["#7a6248", "#5e6b45", "#6a3b2a", "#3c4458", "#8a7a5a", "#2e2a26"];
const STYLES = ["Tied", "Short", "Long", "Shaved"];
const BODIES = ["Slight", "Average", "Broad"];

const STATION_NAME: Record<string, string> = STATION_NAMES;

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
      {error && <div className="vm-error">This device could not start WebGL: {error}</div>}
      <IconDefs />
      {api && hud && <Screens api={api} hud={hud} />}
      {loadingZone && <ZoneLoading zone={loadingZone} progress={booting ? hud?.loading : undefined} indeterminate={booting && !hud} />}
      <div className="vm-fade" style={{ opacity: hud?.fade ?? 0 }} />
    </div>
  );
}

const DEFAULT_LOOK: Look = { body: 1, skin: 1, hair: 0, hairColor: 1, coat: 0 };

function Screens({ api, hud }: { api: GameApi; hud: Hud }) {
  // a ?join=CODE link opens straight into online play
  const [screen, setScreen] = useState<"main" | "solo" | "settings" | "online">(() => (hasJoinLink() ? "online" : "main"));
  const [creating, setCreating] = useState<"solo" | "online">("online");
  const [createErr, setCreateErr] = useState("");
  // M5: Escape backs out of menu screens. The game's window key handler
  // treats Escape as "close", which is a no-op on the title / character
  // screens, so the menu stack handles it here instead. Skipped while typing
  // in a field, matching the game's own input guard.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== "Escape") return;
      if (/^(INPUT|SELECT|TEXTAREA)$/.test((e.target as HTMLElement)?.tagName)) return;
      if (hud.mode === "create") {
        api.toTitle();
        setScreen(creating);
      } else if (hud.mode === "title" && screen !== "main") {
        setScreen("main");
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [hud.mode, screen, creating, api]);
  // Browser Back returns to the previous menu screen instead of leaving the
  // site (playtest: Back from Settings went to chrome://newtab). The menu is
  // a single page with no routing, so entering a sub-screen from the main
  // menu pushes one history entry; a popstate (Back) steps back to main, or
  // out of the character creator to the character list — the same step the
  // Escape handler above takes. In-app back buttons still set the screen
  // directly; the pushed entry is then consumed silently by the next Back.
  // No entry is pushed for play mode: Back during play is out of scope.
  const prevScreen = useRef(screen);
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
      if (hud.mode === "create") {
        api.toTitle();
        setScreen(creating);
      } else {
        setScreen("main");
      }
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, [hud.mode, creating, api]);
  if (hud.mode === "loading") return null;
  if (hud.mode === "title") {
    if (screen === "main")
      return <Main toOnline={() => setScreen("online")} toSingle={() => setScreen("solo")} toSettings={() => setScreen("settings")} />;
    return (
      <>
        <div className="vm-keyart back" aria-hidden="true" />
        {screen === "settings" ? (
          <Settings hud={hud} api={api} back={() => setScreen("main")} />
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
  if (hud.mode === "create")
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
            const realm = creating === "solo" ? await Realm.openSolo() : await Realm.open();
            if (!realm) throw new Error("Online play is not set up on this build.");
            const c = await realm.createCharacter(name, look);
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

function Main({ toOnline, toSingle, toSettings }: { toOnline: () => void; toSingle: () => void; toSettings: () => void }) {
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
        <button className="vm-mbtn primary" onClick={toOnline} autoFocus>
          Play
          <small>Your characters and worlds · play with friends</small>
        </button>
        <button className="vm-mbtn" onClick={toSingle}>
          Single Player
          <small>Your own world, saved on this device</small>
        </button>
        <button className="vm-mbtn" onClick={toSettings}>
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

function Settings({ hud, api, back }: { hud: Hud; api: GameApi; back: () => void }) {
  return (
    <div className="vm-panel-screen">
      <div className="vm-panel">
        <div className="vm-panel-head">
          <h2>Settings</h2>
          <button className="vm-icon" onClick={back} aria-label="Back">
            <Glyph name="close" size={22} />
          </button>
        </div>
        <SettingsBody hud={hud} api={api} extra={<PlayerKey />} />
      </div>
    </div>
  );
}

function SettingsBody({ hud, api, extra }: { hud: Hud; api: GameApi; extra?: React.ReactNode }) {
  return (
    <div className="vm-settings vm-scroll">
      {extra}
      <div className="vm-field">
        <label>Graphics</label>
        <div className="vm-seg">
          {(["low", "medium", "high"] as Quality[]).map((q) => (
            <button key={q} className={hud.quality === q ? "on" : ""} onClick={() => api.setQuality(q)}>
              {q[0].toUpperCase() + q.slice(1)}
            </button>
          ))}
        </div>
        <p>High adds light shafts and full bloom. Low drops shadows, grass and effects for older phones. {hud.fps ? `Now ${hud.fps} fps.` : ""}</p>
      </div>
      <div className="vm-field">
        <label>Sound</label>
        <div className="vm-seg">
          <button className={!hud.muted ? "on" : ""} onClick={() => api.setMuted(false)}>
            On
          </button>
          <button className={hud.muted ? "on" : ""} onClick={() => api.setMuted(true)}>
            Off
          </button>
        </div>
        {(["master", "music", "ambience", "sfx"] as const).map((k) => (
          <label className="vm-vol" key={k}>
            <span>{{ master: "Master", music: "Music", ambience: "Ambience", sfx: "Effects" }[k]}</span>
            <input type="range" min={0} max={100} step={5} value={Math.round(hud.vol[k] * 100)} onChange={(e) => api.setVolume(k, Number(e.target.value) / 100)} />
          </label>
        ))}
        <label className="vm-vol">
          <span>Music</span>
          <div className="vm-seg" role="group" aria-label="Music">
            <button className={!hud.musicMuted ? "on" : ""} aria-pressed={!hud.musicMuted} onClick={() => api.setMusicMuted(false)}>
              On
            </button>
            <button className={hud.musicMuted ? "on" : ""} aria-pressed={hud.musicMuted} onClick={() => api.setMusicMuted(true)}>
              Off
            </button>
          </div>
        </label>
        <p aria-live="polite">{hud.muted || hud.musicMuted || hud.vol.music === 0 ? "Music is off." : hud.nowPlaying ? `Now playing: ${hud.nowPlaying}.` : "Music starts with your first tap, click or key."}</p>
      </div>
      <div className="vm-field">
        <label>Controls</label>
        <p>
          Touch: left thumb moves (push to the edge to run), right thumb drags the view. Tap the sword for quick strikes, hold it for a heavy blow. Roll with the arrow. Hold the shield to block; block just as a blow lands to parry. The ring button holds the view on one foe; tap it again to let go.
        </p>
        <p>Keyboard: WASD move, Shift run, mouse drag look, J or click attack (hold for heavy), Space roll, F block, Q Ember, E interact, H bandage, G steed (from level 5, outdoors), T hold a foe in view, I bag, Esc pause.</p>
        <p>Gamepad{hud.pad ? " (connected)" : ""}: left stick move, right stick look, X or RB attack (hold for heavy), A roll, LB block, Y interact, LT Ember, D-pad up bandage, press the right stick to hold a foe in view, Back bag, Start pause.</p>
      </div>
      <div className="vm-field">
        <label>Developer</label>
        <div className="vm-seg">
          <button className={hud.perfHud ? "on" : ""} onClick={() => api.setPerfHud(!hud.perfHud)}>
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
  const [look, setLook] = useState<Look>({ body: 1, skin: 1, hair: 0, hairColor: 1, coat: 0 });
  const set = (p: Partial<Look>) => {
    const next = { ...look, ...p };
    setLook(next);
    api.preview(next);
  };
  return (
    <div className="vm-creator">
      <div className="vm-creator-panel vm-scroll">
        <h2>{title}</h2>
        <p className="vm-sub">{sub}</p>
        <div className="vm-field">
          <label>Name</label>
          <input value={name} maxLength={18} placeholder="Walker" onChange={(e) => setName(e.target.value)} />
        </div>
        <div className="vm-field">
          <label>Build</label>
          <div className="vm-seg">
            {BODIES.map((b, i) => (
              <button key={b} className={look.body === i ? "on" : ""} onClick={() => set({ body: i as 0 | 1 | 2 })}>
                {b}
              </button>
            ))}
          </div>
        </div>
        <div className="vm-field">
          <label>Skin</label>
          <div className="vm-swatches">
            {SKINS.map((c, i) => (
              <button key={c} className={look.skin === i ? "on" : ""} style={{ background: c }} onClick={() => set({ skin: i })} aria-label={"skin " + i} />
            ))}
          </div>
        </div>
        <div className="vm-field">
          <label>Hair</label>
          <div className="vm-seg">
            {STYLES.map((s, i) => (
              <button key={s} className={look.hair === i ? "on" : ""} onClick={() => set({ hair: i as 0 | 1 | 2 | 3 })}>
                {s}
              </button>
            ))}
          </div>
          <div className="vm-swatches">
            {HAIRS.map((c, i) => (
              <button key={c} className={look.hairColor === i ? "on" : ""} style={{ background: c }} onClick={() => set({ hairColor: i })} aria-label={"hair colour " + i} />
            ))}
          </div>
        </div>
        <div className="vm-field">
          <label>Coat</label>
          <div className="vm-swatches">
            {COATS.map((c, i) => (
              <button key={c} className={look.coat === i ? "on" : ""} style={{ background: c }} onClick={() => set({ coat: i })} aria-label={"coat " + i} />
            ))}
          </div>
        </div>
        <div className="vm-creator-actions">
          <button className="vm-mbtn" onClick={back}>
            Back
          </button>
          <button
            className="vm-mbtn primary"
            disabled={busy}
            onClick={async () => {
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
        {error && <p className="vm-err">{error}</p>}
      </div>
    </div>
  );
}

function Play({ api, hud }: { api: GameApi; hud: Hud }) {
  const [toast, setToast] = useState("");
  const [title, setTitle] = useState<{ a: string; b: string; at: number; boss: boolean } | null>(null);
  useEffect(() => {
    if (!hud.toast) return;
    setToast(hud.toast);
    const t = setTimeout(() => setToast(""), 3200);
    return () => clearTimeout(t);
  }, [hud.toastId, hud.toast]);
  useEffect(() => {
    if (!hud.placeAt) return;
    setTitle({ a: hud.place, b: hud.placeSub, at: hud.placeAt, boss: hud.placeBoss });
    const t = setTimeout(() => setTitle(null), hud.placeBoss ? 3600 : 4200);
    return () => clearTimeout(t);
  }, [hud.placeAt, hud.place, hud.placeSub, hud.placeBoss]);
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
  useEffect(() => {
    if (!hint || hud.mode !== "play") return;
    const t = setTimeout(closeHint, 12000);
    return () => clearTimeout(t);
  }, [hint, hud.mode]);
  const hurt = performance.now() - hud.hurtAt < 500;
  const low = hud.hp / hud.maxHp < 0.3;
  const inPlay = hud.mode === "play";
  const building = !!hud.home?.building;
  const chest = !!hud.home?.chest;
  const touch = useMemo(() => typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches, []);
  // what the player is doing decides what the HUD shows: build, fight (or about to), or explore
  const foeNear = hud.radar?.pts.some(([x, y, t]) => (t === "m" || t === "e" || t === "b") && x * x + y * y < 22 * 22) ?? false;
  const threat = hud.combat || hud.locked || !!hud.boss || foeNear;
  const ctx = building ? "build" : threat ? "combat" : "explore";
  const bandages = hud.items.reduce((n, i) => (isHeal(i.id) ? n + i.count : n), 0);
  const showHeal = !building && ((bandages > 0 && (threat || hud.hp < hud.maxHp * 0.95)) || hud.hp < hud.maxHp * 0.5);
  return (
    <>
      <div className={`vm-vignette ${hurt ? "hurt" : ""} ${low ? "low" : ""}`} />
      {inPlay && (
        <div className="vm-ui" data-ctx={ctx} data-pad={hud.pad ? "1" : undefined}>
          <TouchLayer api={api} building={building} />
          {!building && !chest && (
            <CombatCluster
              api={api}
              ctx={threat ? "combat" : "calm"}
              charge={hud.charge}
              shield={hud.shield}
              ember={hud.ember}
              emberReady={hud.emberReady}
              locked={hud.locked}
              showLock={threat}
              bandages={bandages}
              showHeal={showHeal}
              steedHas={hud.steed.has && !hud.inDungeon && (!hud.combat || hud.steed.riding)}
              steedRiding={hud.steed.riding}
            />
          )}
          {hud.home && <Homestead api={api} home={hud.home} pad={hud.pad} />}
          <div className="vm-hud">
            <div className="vm-left">
              <Vitals name={hud.name} level={hud.level} hp={hud.hp} maxHp={hud.maxHp} stam={hud.stam} maxStam={hud.maxStam} mana={hud.mana} maxMana={hud.maxMana} ember={hud.ember} xp={hud.xp} xpLo={hud.xpLo} xpHi={hud.xpHi} weapon={hud.weapon} />
              {hud.online && !hud.online.solo && !building && <RealmChip o={hud.online} />}
              {!hud.boss && !building && hud.objective && <QuestTracker title={hud.objective} sub={hud.objectiveSub} bearing={hud.bearing} dist={hud.dist} />}
            </div>
            {hud.boss ? (
              <div className="vm-boss">
                <div className="vm-boss-name">{hud.boss.name}</div>
                <div className="vm-boss-bar">
                  <i style={{ width: `${(hud.boss.hp / hud.boss.max) * 100}%` }} />
                  <span className="pip" style={{ left: "66%" }} />
                  <span className="pip" style={{ left: "33%" }} />
                </div>
                <div className="vm-boss-phase">{hud.boss.phaseName}</div>
              </div>
            ) : (
              <div className="vm-top">
                {!building && <Compass camYaw={hud.camYaw} bearing={hud.bearing} dist={hud.dist} />}
                {title && !title.boss && title.a && (
                  <div className="vm-place" key={title.at} role="status">
                    <b>{title.a}</b>
                    {title.b && <span>{title.b}</span>}
                  </div>
                )}
              </div>
            )}
            <div className="vm-right">
              <NavBar api={api} journal={!!hud.online} pad={hud.pad} />
              {!hud.boss && <Minimap radar={hud.radar} camYaw={hud.camYaw} busy={!!hud.prompt} onOpen={() => api.map()} />}
            </div>
            {!building && !chest && (
              <div className="vm-dock">
                {hud.prompt && <Prompt api={api} text={hud.prompt} pad={hud.pad} touch={touch} />}
                <div className="vm-dock-row">
                  {hud.home?.enabled && !threat && <BuildEntry api={api} pad={hud.pad} />}
                  <Hotbar api={api} slots={hud.hotbar.slots} selected={hud.hotbar.selected} />
                </div>
              </div>
            )}
          </div>
        </div>
      )}
      {hud.tip && hud.mode === "play" && (
        <div className="vm-tip" key={hud.tip.at}>
          <b>Hint</b>
          {hud.tip.text}
        </div>
      )}
      {hud.bossLine && (
        <div className="vm-bossline" key={hud.bossLine.at}>
          “{hud.bossLine.text}”
        </div>
      )}
      {title && title.boss && (
        <div className="vm-region" key={title.at}>
          <span className="vm-region-art" style={{ backgroundImage: `url(/art/zone-${hud.zone === "mine" ? "keep" : hud.zone}.webp)` }} />
          <div>{title.a}</div>
          <small>{title.b}</small>
        </div>
      )}
      {toast && hud.mode === "play" && (
        <div className={hud.home?.building ? "vm-toast vm-build-toast" : "vm-toast"} key={hud.toastId}>
          {toast}
        </div>
      )}
      {hint && hud.mode === "play" && (
        <div className="vm-hint-overlay" onPointerDown={closeHint}>
          <div className="vm-hint-left">
            <b>Move</b>
            <span>Left thumb anywhere. Push to the edge to run.</span>
          </div>
          <div className="vm-hint-mid">
            <b>Look</b>
            <span>Drag with your right thumb.</span>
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
      {hud.mode === "bag" && <Bag api={api} hud={hud} />}
      {hud.mode === "talk" && hud.talk && <Talk api={api} hud={hud} />}
      {hud.mode === "shop" && hud.shop && <Shop api={api} hud={hud} />}
      {hud.mode === "journal" && <Journal api={api} hud={hud} />}
      {hud.mode === "map" && hud.map && <TravelMap api={api} hud={hud} />}
      {hud.banner && hud.mode !== "title" && (
        <div className="vm-banner" key={hud.banner.at}>
          <div>{hud.banner.title}</div>
          <small>{hud.banner.sub}</small>
        </div>
      )}
      {hud.mode === "dead" && hud.death && <DeathScreen api={api} hud={hud} />}
      {hud.mode === "reward" && hud.reward && <Reward api={api} hud={hud} />}
      {hud.mode === "end" && <Ending api={api} hud={hud} />}
      {hud.mode === "pause" && (
        <div className="vm-panel-screen">
          <div className="vm-panel">
            <div className="vm-panel-art" style={{ backgroundImage: `url(/art/zone-${hud.zone === "mine" ? "keep" : hud.zone}.webp)` }} />
            <div className="vm-panel-head">
              <h2>Paused</h2>
              <button className="vm-icon" onClick={() => api.press("resume")} aria-label="Resume">
                <Glyph name="close" size={22} />
              </button>
            </div>
            {hud.online && !hud.online.solo && <WorldCodeRow hud={hud} />}
            <SettingsBody hud={hud} api={api} />
            <div className="vm-row">
              <button className="vm-mbtn primary" onClick={() => api.press("resume")}>
                Resume
              </button>
              {hud.online && (
                <button className="vm-mbtn" onClick={() => api.journal()}>
                  Journal
                </button>
              )}
              <button className="vm-mbtn" onClick={() => api.toTitle()}>
                {hud.online && !hud.online.solo ? "Leave world" : "Save and quit"}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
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
      <button className="vm-mbtn small" onClick={async () => setCopied(await copyText(o.code))}>
        {copied ? "Copied" : "Copy code"}
      </button>
    </div>
  );
}

function Bag({ api, hud }: { api: GameApi; hud: Hud }) {
  const [tab, setTab] = useState<"bag" | "craft">(hud.station !== "hand" ? "craft" : "bag");
  const [sel, setSel] = useState<string | null>(null);
  const items = hud.items.filter((i) => i.id !== "arm_cloth");
  const selected = items.find((i) => i.uid === sel) ?? null;
  const main = hud.items.find((i) => i.equipped && i.slot === "main");
  const worn = (slot: string) => hud.items.find((i) => i.equipped && i.slot === slot);
  const sets = Object.entries(SET_BONUS).filter(([k, b]) => hud.items.filter((i) => i.equipped && i.set === k).length >= b.pieces);
  return (
    <div className="vm-panel-screen">
      <div className="vm-panel bag">
        <div className="vm-panel-head">
          <div className="vm-tabs">
            <button className={tab === "bag" ? "on" : ""} onClick={() => setTab("bag")}>
              Bag
            </button>
            <button className={tab === "craft" ? "on" : ""} onClick={() => setTab("craft")}>
              Craft {hud.station !== "hand" && <em>· {STATION_NAME[hud.station]}</em>}
            </button>
          </div>
          <button className="vm-icon" onClick={() => api.press("close")} aria-label="Close">
            <Glyph name="close" size={22} />
          </button>
        </div>
        {hud.waystoneNote && <p className="vm-sub" role="status">{hud.waystoneNote}</p>}
        {tab === "bag" ? (
          <div className="vm-bag">
            <div className="vm-gear vm-scroll">
              <div className="vm-slots">
                {SLOTS.map(([slot, label]) => {
                  const it = slot === "main" ? main : worn(slot);
                  return (
                    <button key={slot} className={`vm-gslot ${it && sel === it.uid ? "on" : ""}`} onClick={() => it && setSel(it.uid)} title={label}>
                      <label>{label}</label>
                      {it ? <ItemIcon id={it.id} size={30} /> : slot === "main" ? <ItemIcon id="wpn_fists" size={30} /> : <div className="vm-empty" />}
                    </button>
                  );
                })}
              </div>
              <div className="vm-stats">
                <span>Level {hud.level} · {hud.xp - hud.xpLo}/{Math.max(1, hud.xpHi - hud.xpLo)} XP</span>
                <span>Health {hud.hp}/{hud.maxHp}</span>
                <span>Damage {main?.dmg ?? 4} · Defence {hud.defence}</span>
                <span>Crowns {hud.crowns}</span>
                {hud.load !== null && <span>Materials {hud.load}/{LOAD_LIMIT}{hud.load > LOAD_LIMIT ? " · Overloaded" : ""}</span>}
                {hud.homeTravel && (hud.online?.solo
                  ? <button className="vm-mbtn small" onClick={api.recall}>Home Stone · Recall</button>
                  : <span>Home Stone · Single Player only</span>)}
                {sets.map(([k, b]) => (
                  <span key={k} className="vm-setbonus">{b.name}: {b.text}</span>
                ))}
              </div>
            </div>
            <div className="vm-grid vm-scroll">
              {items.length === 0 && <p className="vm-sub vm-grid-note">Empty. Gather flint and wood in the forest.</p>}
              {items.map((i) => (
                <button key={i.uid} className={`vm-item ${sel === i.uid ? "on" : ""} ${i.equipped ? "eq" : ""}`} style={{ borderColor: i.rarity !== "common" ? RARITY_COLOR[i.rarity as Rarity] : undefined }} onClick={() => setSel(i.uid)}>
                  <ItemIcon id={i.id} size={38} />
                  {i.count > 1 && <b>{i.count}</b>}
                  {i.equipped && <em>E</em>}
                </button>
              ))}
              {Array.from({ length: Math.max(0, 32 - items.length) }, (_, k) => (
                <div key={`e${k}`} className="vm-item vm-item-empty" aria-hidden />
              ))}
            </div>
            <div className="vm-detail">
              {selected ? (
                <>
                  <ItemIcon id={selected.id} size={56} />
                  <h3 style={{ color: RARITY_COLOR[selected.rarity as Rarity] }}>{selected.name}</h3>
                  <p className="vm-rarity">{selected.rarity} · tier {selected.tier}</p>
                  <p>{selected.desc}</p>
                  {selected.dmg > 0 && <p className="vm-sub">Damage {selected.dmg}</p>}
                  {selected.def > 0 && <p className="vm-sub">Defence {selected.def}</p>}
                  {selected.modText && <p className="vm-passive">{selected.modText}</p>}
                  {selected.passive && <p className="vm-passive">{selected.passive}</p>}
                  {selected.set && SET_BONUS[selected.set] && <p className="vm-sub">Set: {SET_BONUS[selected.set].name}, {SET_BONUS[selected.set].pieces} pieces. {SET_BONUS[selected.set].text}</p>}
                  {selected.kind === "consumable" && (
                    <button className="vm-mbtn primary small" onClick={() => api.use(selected.uid)}>
                      Use
                    </button>
                  )}
                  {selected.slot !== "none" && !selected.equipped && (
                    <button className="vm-mbtn primary small" onClick={() => api.equip(selected.uid)}>
                      Equip
                    </button>
                  )}
                  {selected.equipped && <p className="vm-sub">Equipped</p>}
                  {selected.enchants.length > 0 && (
                    <div className="vm-enchants">
                      <p className="vm-sub">The enchanter can set one rune (it replaces any other):</p>
                      {selected.enchants.map((e) => (
                        <div key={e.id} className={`vm-enchant ${e.ok ? "ok" : ""}`}>
                          <div>
                            <b>{e.name}</b> <span>{e.text}</span>
                            <em>{e.cost}</em>
                          </div>
                          <button className="vm-mbtn small primary" disabled={!e.ok} onClick={() => api.enchant(selected.uid, e.id)}>
                            Set
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </>
              ) : (
                <p className="vm-sub">Tap an item.</p>
              )}
            </div>
          </div>
        ) : (
          <div className="vm-crafts vm-scroll">
            {hud.stationUpgrades.map((station) => (
              <div key={station.key} className="vm-craft">
                <div className="vm-craft-text"><b>{station.name} · Tier 1</b><span>{station.cost}</span></div>
                <button className="vm-mbtn small" disabled={!station.ok} onClick={() => api.upgradeStation(station.key)}>Upgrade to Tier 2</button>
              </div>
            ))}
            {hud.crafts.map((c) => (
              <div key={c.id} className={`vm-craft ${c.locked ? "locked" : c.ok ? "ok" : ""}`}>
                <ItemIcon id={c.out} size={40} />
                <div className="vm-craft-text">
                  <b>{c.name}</b>
                  <span>{c.have}</span>
                  <em className={c.can ? "" : "need"}>{c.stationNeed ?? STATION_NAME[c.station]}</em>
                  {(c.stationLock || c.locked) && <em className="need">{c.stationLock ?? `Unlocks at level ${c.level}`}</em>}
                </div>
                {!c.locked && <button className="vm-mbtn small primary" disabled={!c.ok} onClick={() => api.craft(c.id)}>
                  Craft
                </button>}
              </div>
            ))}
            {hud.crafts.length === 0 && <p className="vm-sub">Your crafting book is empty. Gather materials: a recipe appears once you hold everything it needs.</p>}
            {hud.craftsHidden > 0 && <p className="vm-sub vm-craft-hidden">{hud.craftsHidden} recipes undiscovered. Find new materials to reveal them.</p>}
          </div>
        )}
      </div>
    </div>
  );
}

const SLOTS: [string, string][] = [["main", "Main"], ["off", "Off"], ["head", "Head"], ["chest", "Chest"], ["hands", "Hands"], ["legs", "Legs"], ["feet", "Feet"], ["trinket", "Trinket"]];

function Shop({ api, hud }: { api: GameApi; hud: Hud }) {
  const sh = hud.shop!;
  const [tab, setTab] = useState<"buy" | "sell">("buy");
  return (
    <div className="vm-panel-screen">
      <div className="vm-panel bag">
        <div className="vm-panel-head">
          <div className="vm-tabs">
            <button className={tab === "buy" ? "on" : ""} onClick={() => setTab("buy")}>
              Buy
            </button>
            {sh.buys && (
              <button className={tab === "sell" ? "on" : ""} onClick={() => setTab("sell")}>
                Sell
              </button>
            )}
          </div>
          <h2 className="vm-shopname">{sh.name}</h2>
          <span className="vm-crowns big">{hud.crowns}<ItemIcon id="coin_crown" size={20} /></span>
          <button className="vm-icon" onClick={() => api.press("close")} aria-label="Close">
            <Glyph name="close" size={22} />
          </button>
        </div>
        <div className="vm-crafts vm-scroll">
          {tab === "buy"
            ? sh.stock.map((it) => (
                <div key={it.id} className={`vm-craft ${it.ok ? "ok" : ""}`}>
                  <ItemIcon id={it.id} size={40} />
                  <div className="vm-craft-text">
                    <b>{it.name}</b>
                    <span>{it.price} crowns</span>
                  </div>
                  <button className="vm-mbtn small primary" disabled={!it.ok} onClick={() => api.buy(it.id, 1)}>
                    Buy
                  </button>
                </div>
              ))
            : sh.sell.length === 0
              ? <p className="vm-sub">Nothing they want. Equipped and soulbound things stay with you.</p>
              : sh.sell.map((it) => (
                  <div key={it.uid} className="vm-craft ok">
                    <ItemIcon id={it.id} size={40} />
                    <div className="vm-craft-text">
                      <b>{it.name}{it.count > 1 ? ` ×${it.count}` : ""}</b>
                      <span>{it.price} crowns each</span>
                    </div>
                    <button className="vm-mbtn small" onClick={() => api.sell(it.uid, 1)}>
                      Sell
                    </button>
                    {it.count > 1 && (
                      <button className="vm-mbtn small" onClick={() => api.sell(it.uid, it.count)}>
                        All
                      </button>
                    )}
                  </div>
                ))}
        </div>
      </div>
    </div>
  );
}

function TravelMap({ api, hud }: { api: GameApi; hud: Hud }) {
  const m = hud.map!;
  const panel = useRef<HTMLDivElement>(null);
  const close = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => {
    const opener = document.activeElement;
    close.current?.focus({ preventScroll: true });
    return () => { if (opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true }); };
  }, []);
  const zones = [...new Set(m.shrines.map((s) => s.zoneName))];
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
          {zones.map((zn) => (
            <div key={zn}>
              <h3 className="vm-zone-head" style={{ backgroundImage: `linear-gradient(90deg, rgba(20,17,14,.92) 0%, rgba(20,17,14,.35) 60%, rgba(20,17,14,.1)), url(/art/zone-${m.shrines.find((x) => x.zoneName === zn)!.zone}.webp)` }}>
                {zn}
              </h3>
              {m.shrines
                .filter((s) => s.zoneName === zn)
                .map((s) => (
                  <div key={s.id} className={`vm-craft ${s.known ? "ok" : ""}`}>
                    <div className="vm-craft-text">
                      <b>{s.name}</b>
                      <span>{s.here ? "You are here" : s.known ? "Found" : "Not found yet"}</span>
                    </div>
                    <button className="vm-mbtn small primary" disabled={!s.known || s.here || !m.here} onClick={() => api.travel(s.id)}>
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
  const live = hud.journal.filter((j) => !j.done);
  const done = hud.journal.filter((j) => j.done);
  const [tab, setTab] = useState<"quests" | "marks" | "places" | "beasts" | "deeds" | "talents" | "bounties">("quests");
  const bounties = hud.codex?.bounties ?? [];
  const finds = hud.codex?.finds;
  const tal = hud.codex?.talents;
  const marks = hud.codex?.marks ?? [];
  const beasts = hud.codex?.beasts ?? [];
  const places = hud.codex?.places ?? [];
  const deeds = hud.codex?.deeds ?? [];
  return (
    <div className="vm-panel-screen">
      <div className="vm-panel wide">
        <div className="vm-panel-head">
          <h2>Journal</h2>
          <button className="vm-icon" onClick={() => api.press("close")} aria-label="Close">
            <Glyph name="close" size={22} />
          </button>
        </div>
        <div className="vm-tabs">
          <button className={tab === "quests" ? "on" : ""} onClick={() => setTab("quests")}>
            Quests <em>{live.length}</em>
          </button>
          <button className={tab === "marks" ? "on" : ""} onClick={() => setTab("marks")}>
            Marks <em>{marks.reduce((n, m) => n + m.rank, 0)}/{marks.length * 3}</em>
          </button>
          <button className={tab === "places" ? "on" : ""} onClick={() => setTab("places")}>
            Places <em>{places.filter((p) => p.found).length}/{places.length}</em>
          </button>
          <button className={tab === "beasts" ? "on" : ""} onClick={() => setTab("beasts")}>
            Bestiary <em>{beasts.filter((b) => b.kills > 0).length}/{beasts.length}</em>
          </button>
          {bounties.length > 0 && (
            <button className={tab === "bounties" ? "on" : ""} onClick={() => setTab("bounties")}>
              Bounties <em>{bounties.filter((b) => b.paid).length}/{bounties.length}</em>
            </button>
          )}
          <button className={tab === "talents" ? "on" : ""} onClick={() => setTab("talents")}>
            Talents {hud.talentFree > 0 && <em>{hud.talentFree}</em>}
          </button>
          <button className={tab === "deeds" ? "on" : ""} onClick={() => setTab("deeds")}>
            Deeds <em>{deeds.filter((d) => d.done).length}/{deeds.length}</em>
          </button>
        </div>
        {tab === "bounties" && (
          <div className="vm-journal vm-scroll">
            <p className="vm-sub">Three bounties stand on the board. Kill what is asked, then claim the pay here. A new board goes up when all three are paid.</p>
            {bounties.map((b) => (
              <div key={b.id} className={`vm-quest ${b.paid ? "done" : "main"}`}>
                <b>
                  {b.name}
                  <em>{b.paid ? "Paid" : `${b.n}/${b.of}`}</em>
                </b>
                <span>{b.text}</span>
                <small>Pays {b.reward}</small>
                {!b.paid && b.n >= b.of && (
                  <button className="vm-mbtn small primary vm-claim" onClick={() => api.claimBounty(b.id)}>
                    Claim
                  </button>
                )}
              </div>
            ))}
            {finds && <p className="vm-sub">Off the roads: {finds.caches} hidden caches opened, {finds.stones} rune stones read.</p>}
          </div>
        )}
        {tab === "talents" && tal && (
          <div className="vm-journal vm-scroll">
            <p className="vm-sub">
              {tal.free > 0 ? `${tal.free} point${tal.free > 1 ? "s" : ""} to spend. ` : "No points to spend. "}One point comes with each level. There are more ranks than points, so choose.
            </p>
            <div className="vm-talents">
              {tal.trees.map((t) => (
                <div key={t.id} className="vm-tree">
                  <h3>{t.name}</h3>
                  <small>{t.sub}</small>
                  {t.list.map((d) => (
                    <button key={d.id} className={`vm-talent ${d.rank > 0 ? "has" : ""}`} disabled={tal.free <= 0 || d.rank >= d.max} onClick={() => api.learn(d.id)}>
                      <b>
                        {d.name}
                        <em>{d.rank}/{d.max}</em>
                      </b>
                      <span>{d.text}</span>
                      {d.next && tal.free > 0 && <small>Next: {d.next}</small>}
                    </button>
                  ))}
                </div>
              ))}
            </div>
          </div>
        )}
        {tab === "marks" && (
          <div className="vm-journal vm-scroll">
            <p className="vm-sub">The March has no classes. What you do, often enough, leaves a mark.</p>
            {hud.codex?.card && (
              <div className="vm-card">
                <b>{hud.name}</b>
                <em>{hud.codex.card.title}</em>
                <div className="vm-card-grid">
                  {hud.codex.card.lines.map(([k, v]) => (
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
                  <em>{m.rank > 0 ? "Rank " + ["", "I", "II", "III"][m.rank] : "Unmarked"}</em>
                </b>
                <span>{m.rank > 0 ? m.boon : m.how}</span>
                {m.rank < 3 ? (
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
                  {p.heard || p.found ? p.name : "? ? ?"}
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
                  {b.seen ? b.name : "? ? ?"}
                  {b.kills > 0 && (
                    <em>
                      {["", "", "Known", "Studied", "Mastered"][b.rank]} ×{b.kills}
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
            <div key={j.id} className={`vm-quest ${j.main ? "main" : ""}`}>
              <b>{j.name}{j.shared && <em> · Party mission</em>}</b>
              <span>
                {j.step} {j.progress && <em>{j.progress}</em>}
              </span>
              <small>{j.sub} · step {j.stepN} of {j.steps}</small>
            </div>
          ))}
          {done.length > 0 && <h3>Done</h3>}
          {done.map((j) => (
            <div key={j.id} className="vm-quest done">
              <b>{j.name}</b>
            </div>
          ))}
        </div>}
      </div>
    </div>
  );
}

function Talk({ api, hud }: { api: GameApi; hud: Hud }) {
  const t = hud.talk!;
  const [shown, setShown] = useState(0);
  useEffect(() => {
    setShown(0);
    const id = setInterval(() => setShown((n) => (n >= t.text.length ? n : n + 2)), 16);
    return () => clearInterval(id);
  }, [t.text]);
  const done = shown >= t.text.length;
  return (
    <div className="vm-talk-wrap" onPointerDown={() => (done ? api.press("talk") : setShown(t.text.length))}>
      <div className="vm-talk" onPointerDown={(e) => e.stopPropagation()} onClick={() => (done ? api.press("talk") : setShown(t.text.length))}>
        {t.name && (
          <div className="vm-talk-name">
            {t.name}
            {t.role && <small>{t.role}</small>}
          </div>
        )}
        <p>{t.text.slice(0, shown)}</p>
        {t.shop && done && !t.more && (
          <div className="vm-trades" onClick={(e) => e.stopPropagation()}>
            <button className="vm-mbtn small primary" onClick={() => api.openShop(t.shop!)}>
              Trade
            </button>
          </div>
        )}
        {t.trades.length > 0 && done && (
          <div className="vm-trades" onClick={(e) => e.stopPropagation()}>
            {t.trades.map((tr) => (
              <button key={tr.id} className="vm-mbtn small" disabled={!tr.ok} onClick={() => api.trade(tr.id)}>
                {tr.label}
              </button>
            ))}
          </div>
        )}
        <div className="vm-talk-more">{done ? (t.more ? "Tap to continue" : "Tap to close") : ""}</div>
      </div>
    </div>
  );
}

function Reward({ api, hud }: { api: GameApi; hud: Hud }) {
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
      <button className="vm-mbtn primary" onClick={() => api.press("rewardClose")}>
        Take them
      </button>
    </div>
  );
}

function DeathScreen({ api, hud }: { api: GameApi; hud: Hud }) {
  const wakeRef = useRef<HTMLButtonElement>(null);
  const d = hud.death!;
  const hasAlly = !!(hud.online && hud.online.players.some((p) => !p.me && !p.away && !p.dead));
  const buriedPct = Math.min(100, (d.buried.have / Math.max(1, d.buried.need)) * 100);
  const buriedRank = RANK_NAMES[d.buried.rank] || "";

  useEffect(() => {
    wakeRef.current?.focus({ preventScroll: true });
  }, []);

  return (
    <div
      className={`vm-dead${hasAlly ? " online" : ""}${d.waking ? " waking" : ""}`}
      role="dialog"
      aria-modal="true"
      aria-labelledby="vm-dead-title"
    >
      <div className="vm-dead-card">
        <div className="vm-dead-art" style={{ backgroundImage: `url(/art/zone-${hud.zone}.webp)` }} aria-hidden="true" />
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
                <em>{d.buried.rank >= 3 ? `${d.falls} falls` : `${d.buried.have} / ${d.buried.need}`}</em>
              </div>
              <div className="vm-mark-bar" aria-hidden="true">
                <i style={{ width: `${buriedPct}%` }} />
              </div>
              {d.buried.boon && <small className="vm-dead-boon">{d.buried.boon}</small>}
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
              <kbd className={`vm-dead-key${hud.pad ? " pad" : ""}`}>
                {hud.pad ? "A" : "E / Enter"}
              </kbd>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}

function Ending({ api, hud }: { api: GameApi; hud: Hud }) {
  return (
    <div className="vm-panel-screen">
      <div className="vm-panel ending">
        <div className="vm-wordmark">{hud.ending === "graveking" ? "THE GRAVE KING HAS FALLEN" : "TO BE CONTINUED"}</div>
        {hud.ending === "graveking" ? (
          <p>The salt road waits.</p>
        ) : (
          <p>
            Finlay kneels in the black rain and does not get up. The Keep is quiet for the first time since the March. Somewhere past the Mire a seal you have never
            seen shifts, and the continent learns your name whether it likes it or not.
          </p>
        )}
        <div className="vm-endstats">
          <div>
            <b>{fmtTime(hud.stats.time)}</b>
            <span>played</span>
          </div>
          <div>
            <b>{hud.level}</b>
            <span>level</span>
          </div>
          <div>
            <b>{hud.stats.kills}</b>
            <span>foes</span>
          </div>
          <div>
            <b>{hud.stats.deaths}</b>
            <span>falls</span>
          </div>
        </div>
        <p className="vm-sub">
          The end of this chapter of VEYRMARCH. Your character, gear and world are saved{hud.ending === "graveking" ? "." : "; the Frostlands, the Wasteland and the Tear come next."}
        </p>
        <div className="vm-row">
          <button className="vm-mbtn primary" onClick={() => api.press("endClose")}>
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
