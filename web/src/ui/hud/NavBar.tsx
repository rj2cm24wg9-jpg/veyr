import { memo } from "react";
import type { GameApi } from "../../game/Game";
import { Glyph } from "../icons";

/** The one place the menus open from: map, journal (online), bag and the pause menu. */
export const NavBar = memo(function NavBar({ api, journal, pad }: { api: GameApi; journal: boolean; pad: boolean }) {
  const key = (k: string) => (pad ? "" : ` (${k})`);
  return (
    <nav className="vm-nav" aria-label="Menus">
      <button type="button" className="vm-navbtn" onClick={() => api.map()} aria-label="Map" title={`Map${key("M")}`}>
        <Glyph name="map" size={20} />
      </button>
      {journal && (
        <button type="button" className="vm-navbtn" onClick={() => api.journal()} aria-label="Journal" title="Journal">
          <Glyph name="book" size={20} />
        </button>
      )}
      <button type="button" className="vm-navbtn" onClick={() => api.press("bag")} aria-label="Bag" title={`Bag${key("I")}`}>
        <Glyph name="bag" size={20} />
      </button>
      <button type="button" className="vm-navbtn" onClick={() => api.press("pause")} aria-label="Menu" title={`Menu${key("Esc")}`}>
        <Glyph name="menu" size={20} />
      </button>
    </nav>
  );
});
