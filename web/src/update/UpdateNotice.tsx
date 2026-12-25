import { useEffect, useState } from "react";
import { browserEnv, watchRelease } from "./release";
import "./update.css";

/** On the title screens, a button that loads the new build; in play, a short line that asks for nothing. */
export function UpdateNotice({ mode }: { mode: string | undefined }) {
  const [newer, setNewer] = useState(false);
  const [told, setTold] = useState(false);
  useEffect(() => watchRelease(browserEnv(), () => setNewer(true)), []);
  const menu = mode === "title" || mode === "select";
  useEffect(() => {
    if (!newer || mode !== "play") return;
    const id = setTimeout(() => setTold(true), 10_000);
    return () => clearTimeout(id);
  }, [newer, mode]);
  if (!newer || (!menu && (mode !== "play" || told))) return null;
  return (
    <div className={menu ? "vm-update is-menu" : "vm-update"} role="status">
      <span>{menu ? "A new version is ready." : "A new version is ready. It loads the next time you start."}</span>
      {menu && (
        <button className="vm-mbtn small" onClick={() => location.reload()}>
          Update now
        </button>
      )}
    </div>
  );
}
