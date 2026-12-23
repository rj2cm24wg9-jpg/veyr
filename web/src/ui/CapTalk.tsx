import { useEffect, useState, type ReactNode } from "react";
import type { Hud } from "../game/Game";
import { MORE_LINES } from "../game/content";
import { seraSays } from "../game/systems/cap-loop.ts";
import { capOf, useBoardRead } from "./boardRead";

/**
 * Sera's part in the first armour (game/systems/cap-loop.ts). While the tracker sends a player to her, her two idle lines
 * are about the hides she paid; an offer, a quest step or anyone else's talk is passed on exactly as the game wrote it.
 */
export function CapTalk({ hud, children }: { hud: Hud; children: (hud: Hud) => ReactNode }) {
  const { state, mark } = useBoardRead(capOf(`${hud.online?.code ?? ""}.${hud.name}`));
  const [lines] = useState(() => (state === "new" || state === "read" ? seraSays((id) => hud.items.reduce((n, i) => n + (i.id === id ? i.count : 0), 0)) : null));
  const talk = hud.talk, at = lines && talk?.name === "Sera" ? MORE_LINES.sera.indexOf(talk.text) : -1;
  const said = at === 1 && state === "new";
  useEffect(() => { if (said) mark("read"); }, [said, mark]);
  return <>{children(lines?.[at] && talk ? { ...hud, talk: { ...talk, text: lines[at] } } : hud)}</>;
}
