// `?ui=sheet`: every interface component on one page, drawn with the real classes and tokens.
// Used for screen tests and for checking a token change in one place. The game does not start here.
import { GLYPH_NAMES, Glyph, IconDefs, ItemIcon } from "./icons";
import { sheetEmptyGuide } from "./sheetEmptyGuide";
import { PLAY_ITEMS as ITEM_DEFS } from "../game/data/items";

const COLOURS = ["--bg", "--ink", "--parch", "--bone", "--muted", "--gold", "--copper", "--red", "--moss", "--c-text", "--c-text-dim", "--c-accent", "--c-danger", "--c-good", "--c-surface", "--c-line", "--c-focus"];
const TYPE = ["micro", "caption", "vbar", "small", "body-s", "body", "body-l", "lead", "h4", "h3-s", "h3", "h2", "h1"];
const RADII = ["hair", "xs", "sm", "md", "md-l", "lg", "xl", "xl-l", "2xl", "2xl-l", "3xl", "pill-s", "pill", "round"];
const SPACE = [1, 2, 3, 4, 5, 6];
const MOTION = ["instant", "press", "quick", "snap", "fast", "base", "slow"];
const ITEMS = ["mat_wood", "mat_flint", "mat_fibre", "mat_stone"];

function Sec({ id, title, children }: { id: string; title: string; children: React.ReactNode }) {
  return (
    <section className="vm-sheet-sec" data-sheet={id}>
      <h3>{title}</h3>
      <div className="vm-sheet-row">{children}</div>
    </section>
  );
}

export function Sheet() {
  const findsGuide = sheetEmptyGuide("Finds", 0);
  return (
    <div className="vm-sheet">
      <IconDefs />
      <h2 className="vm-wordmark">VEYRMARCH</h2>
      <p className="vm-sub">Interface sheet. Every component below uses the tokens in styles.css.</p>

      <Sec id="colour" title="Colour">
        {COLOURS.map((c) => (
          <div className="vm-sheet-chip" key={c}>
            <i style={{ background: `var(${c})` }} />
            <code>{c}</code>
          </div>
        ))}
      </Sec>

      <Sec id="type" title="Type scale">
        <div className="vm-sheet-col">
          {TYPE.map((t) => (
            <div key={t} style={{ fontSize: `var(--fs-${t})` }}>
              <code>--fs-{t}</code> The salt road waits
            </div>
          ))}
          <div style={{ fontFamily: "var(--font-display)", fontSize: "var(--fs-h3)" }}>Display: Cinzel</div>
          <div style={{ fontFamily: "var(--font-body)", fontSize: "var(--fs-body)" }}>Body: Alegreya Sans</div>
        </div>
      </Sec>

      <Sec id="space" title="Space and shape">
        {SPACE.map((s) => (
          <div className="vm-sheet-chip" key={s}>
            <i style={{ width: `var(--sp-${s})`, height: `var(--sp-${s})`, background: "var(--gold)" }} />
            <code>--sp-{s}</code>
          </div>
        ))}
        {RADII.map((r) => (
          <div className="vm-sheet-chip" key={r}>
            <i style={{ borderRadius: `var(--r-${r})`, background: "var(--copper)" }} />
            <code>--r-{r}</code>
          </div>
        ))}
      </Sec>

      <Sec id="motion" title="Motion">
        {MOTION.map((m) => (
          <button className="vm-mbtn small vm-sheet-move" key={m} style={{ transitionDuration: `var(--t-${m})` }}>
            --t-{m}
          </button>
        ))}
      </Sec>

      <Sec id="buttons" title="Buttons">
        <div className="vm-menu">
          <button className="vm-mbtn primary">
            Play
            <small>Primary, with a second line</small>
          </button>
          <button className="vm-mbtn">Single Player</button>
          <button className="vm-mbtn" disabled>
            Disabled
          </button>
        </div>
        <button className="vm-mbtn small">Small</button>
        <button className="vm-mbtn small primary">Small primary</button>
        <button className="vm-mbtn small danger">Small danger</button>
        <button className="vm-icon" aria-label="Close">
          <Glyph name="close" size={22} />
        </button>
        <div className="vm-tabs">
          <button className="on">Quests</button>
          <button>Marks</button>
          <button>Finds</button>
        </div>
      </Sec>

      <Sec id="fields" title="Fields">
        <div className="vm-settings">
          <div className="vm-field">
            <label>Graphics</label>
            <div className="vm-seg">
              <button className="on">Low</button>
              <button>Medium</button>
              <button>High</button>
            </div>
          </div>
          <div className="vm-field">
            <label>Sound</label>
            <label className="vm-vol">
              <span>Music</span>
              <input type="range" min={0} max={100} defaultValue={60} />
            </label>
            <p>Help text sits under the control it explains.</p>
          </div>
          <div className="vm-field">
            <label htmlFor="vm-sheet-name">Name</label>
            <input id="vm-sheet-name" type="text" defaultValue="Unmarked" maxLength={16} />
          </div>
          <p className="vm-err">An error reads like this.</p>
        </div>
      </Sec>

      <Sec id="bars" title="Bars">
        <div className="vm-vitals" style={{ position: "static", width: 220 }}>
          <div className="vm-vbar hp">
            <i style={{ width: "70%" }} />
          </div>
          <div className="vm-vbar stam">
            <i style={{ width: "45%" }} />
          </div>
          <div className="vm-vbar mana">
            <i style={{ width: "30%" }} />
          </div>
        </div>
      </Sec>

      <Sec id="panel" title="Panel, quest and item">
        <div className="vm-panel" style={{ position: "static", maxWidth: 420 }}>
          <div className="vm-panel-head">
            <h2>Journal</h2>
            <button className="vm-icon" aria-label="Close">
              <Glyph name="close" size={22} />
            </button>
          </div>
          <div className="vm-quest main">
            <b>The Black Keep</b>
            <p>Cross the causeway and find the keep's gate.</p>
          </div>
          <div className="vm-quest done">
            <b>The Bell</b>
            <p>Done.</p>
          </div>
          {findsGuide && (
            <div className="vm-journal">
              <h3>Finds</h3>
              <p className="vm-sub">{findsGuide}</p>
            </div>
          )}
          <div className="vm-row">
            {ITEMS.map((id, i) => (
              <button key={id} aria-label={ITEM_DEFS[id]?.name ?? id} className={`vm-item ${i === 0 ? "on" : ""} ${i === 1 ? "eq" : ""}`}>
                <ItemIcon id={id} />
              </button>
            ))}
            <div className="vm-item vm-item-empty" aria-hidden />
          </div>
          <p className="vm-rarity">rare · tier 2</p>
        </div>
      </Sec>

      <Sec id="glyphs" title="Glyphs and keys">
        {GLYPH_NAMES.map((g) => (
          <span className="vm-sheet-chip" key={g}>
            <Glyph name={g} />
            <code>{g}</code>
          </span>
        ))}
        <span className="vm-key">E</span>
        <span className="vm-key">Space</span>
      </Sec>

      <Sec id="focus" title="Focus ring (flag u01)">
        <button className="vm-mbtn small vm-sheet-focus">Shown focused</button>
        <p className="vm-sub">
          With <code>veyrmarch.ff.u01</code> on, every button, input and tab stop draws this ring for keyboard and pad focus.
        </p>
      </Sec>
    </div>
  );
}
