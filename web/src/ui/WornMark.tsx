import { useEffect, useState, useSyncExternalStore, type CSSProperties } from "react";
import { onWorn, wornLine, wornNow, wornShort, type WornNews } from "../game/play/worn-effect";
import { usePlatform } from "../input/usePad";
import { ItemIcon } from "./icons";
import { wornMarkPadGuide } from "./wornMarkPadGuide";
import { wornMarkTitle } from "./wornMarkTitle";
import "./worn-mark.css";

/** Beside the vitals, so the name row stays the picture and the short word. */
const PAD_LINE: CSSProperties = {
  position: "absolute",
  left: "100%",
  top: 8,
  marginLeft: 10,
  maxWidth: "max(120px, calc(50vw - 520px))",
  color: "#e9dcc2",
  fontSize: "var(--fs-body)",
  lineHeight: 1.35,
  textShadow: "0 1px 2px #000",
  pointerEvents: "none",
};

const STAYS = { on: 3200, off: 2400, kept: 1300 };

/** The worn trinket and what it gives, in the vitals; for a moment it takes the whole line to say what has just changed. */
export function WornMark() {
  const where = usePlatform();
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
  const guide = wornMarkPadGuide(where);
  return (
    <>
      <span className={`vm-worn${now ? ` is-${now.kind}` : ""}`} role="status" title={title} aria-label={title}>
        <ItemIcon id={shown} size={20} />
        <b>{now ? wornLine(now) : wornShort(shown)}</b>
      </span>
      {guide ? <span className="vm-worn-pad" style={PAD_LINE}>{guide}</span> : null}
    </>
  );
}
