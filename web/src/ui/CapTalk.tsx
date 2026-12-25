import { useEffect, useState, type ReactNode } from "react";
import type { Hud } from "../game/Game";
import { DIALOGUES } from "../game/data/dialogues";
import { seraSays } from "../game/systems/cap-loop.ts";
import { capOf, useBoardRead } from "./boardRead";
import { capTalkLabel } from "./capTalkLabel";
import { capTalkTitle } from "./capTalkTitle";

/** How Sera greets someone she has no other business with, by day, by night and while her hunt is out. */
const GREETINGS = ["hello", "night", "warg_wait", "after"].map((id) => DIALOGUES.sera.nodes[id].lines![0]);

/**
 * Sera's part in the first armour (game/systems/cap-loop.ts). While the tracker sends a player to her, she greets them with
 * the hides she paid; her replies, an offer, a quest step or anyone else's talk are passed on exactly as the game wrote them.
 * The talk box already names the speaker and the line on their own. This adds one polite phrase for both, on the line
 * actually shown, and does not label that phrase again.
 */
export function CapTalk({ hud, children }: { hud: Hud; children: (hud: Hud) => ReactNode }) {
  const { state, mark } = useBoardRead(capOf(`${hud.online?.code ?? ""}.${hud.name}`));
  const [lines] = useState(() => (state === "new" || state === "read" ? seraSays((id) => hud.items.reduce((n, i) => n + (i.id === id ? i.count : 0), 0)).join(" ") : null));
  const talk = hud.talk, said = !!lines && talk?.name === "Sera" && GREETINGS.includes(talk.text);
  const next = said && talk ? { ...hud, talk: { ...talk, text: lines! } } : hud;
  const title = capTalkTitle(next.talk);
  useEffect(() => { if (said && state === "new") mark("read"); }, [said, state, mark]);
  return (
    <>
      <div className="vm-prompt-announcement" aria-live="polite" aria-atomic="true" title={title}>{capTalkLabel(next.talk)}</div>
      <div title={title}>{children(next)}</div>
    </>
  );
}
