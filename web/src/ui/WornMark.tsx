import { useEffect, useState, useSyncExternalStore } from "react";
import { onWorn, wornLine, wornNow, wornShort, type WornNews } from "../game/play/worn-effect";
import { ItemIcon } from "./icons";
import { wornMarkTitle } from "./wornMarkTitle";
import "./worn-mark.css";

const STAYS = { on: 3200, off: 2400, kept: 1300 };

/** The worn trinket and what it gives, in the vitals; for a moment it takes the whole line to say what has just changed. */
export function WornMark() {
  const { id, news } = useSyncExternalStore(onWorn, wornNow);
  const [said, setSaid] = useState<WornNews | null>(news);
  useEffect(() => {
    if (!news || said === news) return;
    const t = setTimeout(() => setSaid(news), STAYS[news.kind]);
    return () => clearTimeout(t);
  }, [news, said]);
  const now = news && said !== news ? news : null, shown = now?.id ?? id;
  if (!shown) return null;
  const title = wornMarkTitle(shown);
  return (
    <span className={`vm-worn${now ? ` is-${now.kind}` : ""}`} role="status" title={title} aria-label={title}>
      <ItemIcon id={shown} size={20} />
      <b>{now ? wornLine(now) : wornShort(shown)}</b>
    </span>
  );
}
