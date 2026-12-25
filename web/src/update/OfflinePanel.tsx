import { useEffect, useSyncExternalStore } from "react";
import { usePlatform } from "../input/usePad";
import { beginOffline, offlineState, onOffline, startDownload, stopDownload } from "./offlineStore";
import "./update.css";

const mb = (n: number) => `${Math.round(n / 1e6)} MB`;
const WHY = {
  network: "The download stopped: no connection.",
  space: "Not enough room on this device.",
  newer: "A new version is out. Update first, then download.",
  files: "Some files could not be downloaded.",
  storage: "This device would not let the game keep files. It still plays online.",
};

/** On the Xbox title screen: how far the full download has got. It stands inside .vm-title, so the controller finds it. */
export function OfflinePanel() {
  const xbox = usePlatform() === "xbox";
  const s = useSyncExternalStore(onOffline, offlineState);
  useEffect(() => {
    if (xbox) void beginOffline();
  }, [xbox]);
  if (!xbox || s.phase === "none" || s.phase === "checking") return null;
  return (
    <div className="vm-offline">
      {s.phase === "ready" && <span role="status">Ready to play offline · {mb(s.bytes)}. Single Player needs no connection.</span>}
      {s.phase === "running" && (
        <>
          <span role="status">Downloading for offline play{s.total ? ` · ${mb(s.done)} of ${mb(s.total)}` : "…"}</span>
          <progress aria-label="Offline download" max={s.total || 1} value={s.total ? s.done : undefined} />
          <button className="vm-mbtn small" onClick={stopDownload}>Stop download</button>
        </>
      )}
      {s.phase === "failed" && (
        <>
          <span role="alert">
            {WHY[s.why]}
            {s.why === "files" ? ` ${s.failed} missing.` : ""}
          </span>
          {s.why === "newer" ? (
            <button className="vm-mbtn small" onClick={() => location.reload()}>Update and download</button>
          ) : (
            <button className="vm-mbtn small" onClick={() => void startDownload()}>Try again</button>
          )}
        </>
      )}
      {s.phase === "idle" && (
        <button className="vm-mbtn small" onClick={() => void startDownload()}>Download for offline · about 150 MB</button>
      )}
      {s.phase === "stopped" && (
        <>
          <span role="status">Offline download stopped.</span>
          <button className="vm-mbtn small" onClick={() => void startDownload()}>Download for offline</button>
        </>
      )}
    </div>
  );
}
