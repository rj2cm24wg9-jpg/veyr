import { useEffect } from "react";
import { CREDITS, type Credit } from "../data/credits.ts";
import { Glyph } from "./icons";
import { usePanelFocus } from "./usePanelFocus";

const Out = ({ href, children }: { href: string; children: React.ReactNode }) => (
  <a href={href} target="_blank" rel="noopener noreferrer">{children}</a>
);

function Maker({ c }: { c: Credit }) {
  return (
    <section className="vm-credit">
      <h4>{c.maker}</h4>
      <ul>
        {c.uses.map((u) => (
          <li key={u.what}>
            {u.what}
            {u.changed && <small>{u.changed}</small>}
            {u.links && <span className="vm-credit-links">{u.links.map((l) => <Out key={l.url} href={l.url}>{l.label}</Out>)}</span>}
          </li>
        ))}
      </ul>
      {c.note && <p>{c.note}</p>}
      <span className="vm-credit-links">
        <Out href={c.licence.url}>{c.licence.name} licence</Out>
        {c.link && <Out href={c.link}>Visit {c.maker}</Out>}
      </span>
    </section>
  );
}

export default function Credits({ back }: { back: () => void }) {
  const backRef = usePanelFocus<HTMLButtonElement>();
  // Capture phase: Escape closes only this panel, not the menu or the pause screen under it.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== "Escape") return;
      e.preventDefault();
      e.stopPropagation();
      back();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [back]);
  const owed = (c: Credit) => c.licence.name.startsWith("CC BY");
  return (
    <div className="vm-panel-screen">
      <div className="vm-panel vm-game-menu" role="dialog" aria-modal="true" aria-label="Credits">
        <div className="vm-panel-head">
          <h2>Credits</h2>
          <button ref={backRef} className="vm-icon" onClick={back} aria-label="Back">
            <Glyph name="close" size={22} />
          </button>
        </div>
        <div className="vm-credits vm-scroll" tabIndex={0} role="region" aria-label="Who made what">
          {CREDITS.filter(owed).map((c) => <Maker key={c.maker} c={c} />)}
          <h3>With thanks</h3>
          <p>These makers gave their work freely and ask for nothing. Thank you.</p>
          {CREDITS.filter((c) => !owed(c)).map((c) => <Maker key={c.maker} c={c} />)}
        </div>
      </div>
    </div>
  );
}
