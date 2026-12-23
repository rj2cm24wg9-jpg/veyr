import { CookingPot, X } from "lucide-react";
import type { GameApi, Hud } from "../game/Game";
import { capacityLabel } from "./buildHelp";
import { ItemIcon } from "./icons";
import { usePanelFocus } from "./usePanelFocus";

/** HOME-02: the pantry shelf. One row of jars, the batch at its crock, and what a hungry hand can do. */
export function PantryPanel({ home, api }: { home: NonNullable<Hud["home"]>; api: GameApi }) {
  const closeRef = usePanelFocus<HTMLButtonElement>();
  const shelf = home.pantry;
  if (!shelf) return null;
  const { busy, shared } = home;
  const { jars, room, carried, handsFull, id, cook, needs, makes } = shelf;
  const count = capacityLabel(jars, room, "jars of potted meat");
  const full = "Bag holds 4 healing items";
  return (
    <div className="vm-home-modal" role="dialog" aria-modal="true" aria-label="Pantry shelf">
      <section className="vm-home-panel vm-storage vm-pantry vm-scroll" data-jars={jars}>
        <header>
          <div><small>{shelf.by ? `BUILT BY ${shelf.by.toUpperCase()}` : shared ? "SHARED WITH THIS WORLD" : "VEYRMARCH · HOMESTEAD"}</small><h2>Pantry shelf <span role="img" aria-label={count} title={count}>{jars} / {room}</span></h2></div>
          <button ref={closeRef} aria-label="Close the pantry shelf" onClick={() => api.build("closeChest")}><X size={18} /></button>
        </header>
        <div className="vm-pantry-jars" aria-hidden="true">
          {Array.from({ length: room }, (_, k) => <span key={k} className={k < jars ? "is-full" : ""}>{k < jars && <ItemIcon id={id} size={26} />}</span>)}
        </div>
        <div className="vm-pantry-acts">
          <button disabled={busy || !jars || handsFull} onClick={() => api.chest("eat", id)}>Eat a jar <span>{handsFull ? full : `up to +${shelf.heal} health`}</span></button>
          <button disabled={busy || !jars || handsFull} onClick={() => api.chest("withdraw", id)}>Take a jar <span>{handsFull ? full : `${carried} in your bag`}</span></button>
          <button disabled={busy || !carried || jars >= room} onClick={() => api.chest("deposit", id)}>Leave a jar <span>{jars >= room ? "Shelf is full" : carried ? "for whoever comes by" : "None in your bag"}</span></button>
        </div>
        <div className="vm-pantry-cook">
          <button disabled={busy || !!cook} onClick={() => api.chest("cook", id)}><CookingPot size={18} /> Put up {makes} jars</button>
          <p>{needs.map((n) => <span key={n.name} className={n.have < n.n ? "is-short" : ""}>{n.name} {n.have}/{n.n}</span>)}</p>
          {cook && <small role="status">{cook}</small>}
        </div>
      </section>
    </div>
  );
}
