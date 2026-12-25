import { useEffect, useRef, useState } from "react";
import { isXbox } from "../input/platform";
import { getBackend, type Backend } from "../net/backend";
import { CODE_LEN, codeHint, normalizeLinkCode } from "../net/key-link";
import type { Realm } from "../net/realm";
import { saveNotes, sendBlocked, type SaveState } from "../net/save-health";
import type { SoloBackend } from "../net/solo";
import { LinkDialog, type Ask, type Parcel } from "./KeyLink";
import "./key-link.css";

/** When a copy of the save last left this device. */
const BACKUP_KEY = "veyrmarch.solo.backupAt";
const backupAt = () => {
  try {
    return Number(localStorage.getItem(BACKUP_KEY)) || 0;
  } catch {
    return 0;
  }
};
const noteBackup = () => {
  try {
    localStorage.setItem(BACKUP_KEY, String(Date.now()));
  } catch {
    /* storage blocked: the reminder stays */
  }
};

const PARCEL: Parcel = {
  what: "save",
  title: { get: "Get a save", send: "Send my save" },
  where: "On the device that has the save: Single Player, type this code and press Send my save there.",
  warn: "This sends a copy of every single player character and world on this device.",
  received: "Received. Restart to play it.",
  delivered: "Done. The other device has a copy of your save.",
  refused: "The other device could not open the save. Try again.",
  unused: "That save could not be opened here. Nothing was changed.",
};

const soloOf = (realm: Realm) => (realm.solo ? (realm.backend as SoloBackend) : null);

/** Above the characters: anything wrong with the save, and the reminder to keep a copy. */
export function SaveNotice({ realm, characters }: { realm: Realm; characters: number }) {
  const [state, setState] = useState<SaveState | null>(null);
  const [sure, setSure] = useState(false);
  const [failed, setFailed] = useState("");
  const solo = soloOf(realm);
  useEffect(() => {
    if (!solo) return;
    let alive = true;
    void (async () => {
      const persisted = (await navigator.storage?.persisted?.().catch(() => null)) ?? null;
      const room = await navigator.storage?.estimate?.().catch(() => undefined);
      if (alive) setState({ health: solo.health(), persisted, usage: room?.usage, quota: room?.quota, backupAt: backupAt(), now: Date.now(), characters });
    })();
    return () => {
      alive = false;
    };
  }, [solo, characters]);
  if (!solo || !state) return null;
  const { alert, reminder } = saveNotes(state);
  const startOver = async () => {
    if (!sure) return setSure(true);
    try {
      await solo.startOver();
      location.reload();
    } catch (e) {
      setFailed((e as Error).message);
    }
  };
  return (
    <>
      {alert && <p className="vm-err" role="alert">{alert}</p>}
      {state.health === "unreadable" && (
        <div className="vm-row">
          <button className="vm-mbtn small danger" onClick={() => void startOver()}>
            {sure ? "Really start a new save" : "Start a new save"}
          </button>
        </div>
      )}
      {failed && <p className="vm-err">{failed}</p>}
      {reminder && <p className="vm-note">{reminder}</p>}
    </>
  );
}

/**
 * Single player only: move or back up the whole save. To another device with a code (no files, works with a
 * controller), or as a file where the browser can download and pick files.
 */
export function SaveKeeping({ realm, setErr, characters }: { realm: Realm; setErr: (s: string) => void; characters: number }) {
  const [sure, setSure] = useState<File | null>(null);
  const [busy, setBusy] = useState("");
  const [link, setLink] = useState<Backend | null>(null);
  const [ask, setAsk] = useState<Ask | null>(null);
  const [getting, setGetting] = useState(false);
  const [code, setCode] = useState("");
  const pickRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    void getBackend().then(setLink, () => {});
  }, []);
  const solo = soloOf(realm);
  if (!solo) return null;
  const failed = (e: unknown) => setErr(String((e as Error)?.message ?? e));
  const blocked = sendBlocked(solo.health(), characters);
  const save = async () => {
    setErr("");
    setBusy("Writing your save…");
    try {
      const blob = await solo.backup();
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `veyrmarch-${new Date().toISOString().slice(0, 10)}.veyrsave`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
      // a console may drop a download without saying so: only a delivery to another device counts there
      if (!isXbox()) noteBackup();
    } catch (e) {
      failed(e);
    }
    setBusy("");
  };
  const load = async (f: File) => {
    setErr("");
    setBusy("Loading that save…");
    try {
      await solo.restore(f);
      location.reload();
    } catch (e) {
      failed(e);
      setBusy("");
      setSure(null);
    }
  };
  const replaces = "replaces every single player character and world on this device.";
  return (
    <div className="vm-savefile">
      <input ref={pickRef} type="file" accept=".veyrsave" hidden onChange={(e) => { setSure(e.target.files?.[0] ?? null); e.target.value = ""; }} />
      {busy ? (
        <p className="vm-sub" data-wait={busy}>{busy}</p>
      ) : sure ? (
        <>
          <p className="vm-sub">Loading {sure.name} {replaces}</p>
          <div className="vm-row">
            <button className="vm-mbtn small" onClick={() => setSure(null)}>
              Cancel
            </button>
            <button className="vm-mbtn small danger" onClick={() => void load(sure)}>
              Replace my save
            </button>
          </div>
        </>
      ) : getting ? (
        <>
          <p className="vm-sub">A save from another device {replaces}</p>
          <div className="vm-row">
            <button className="vm-mbtn small" onClick={() => setGetting(false)}>
              Cancel
            </button>
            <button className="vm-mbtn small danger" onClick={() => (setGetting(false), setAsk({ mode: "get" }))}>
              Replace with another device's save
            </button>
          </div>
        </>
      ) : (
        <>
          {link && (
            <>
              <input value={code} aria-label="Code for sending your save" placeholder="Code from the other device" autoComplete="off" autoCorrect="off" autoCapitalize="characters" spellCheck={false} maxLength={CODE_LEN + 1} onChange={(e) => setCode(e.target.value.toUpperCase())} />
              {(codeHint(code) || (code && blocked)) && <p className="vm-err">{codeHint(code) || blocked}</p>}
              <div className="vm-row">
                <button className="vm-mbtn small" disabled={!!blocked || !!codeHint(code) || normalizeLinkCode(code).length !== CODE_LEN} onClick={() => (setAsk({ mode: "send", code: normalizeLinkCode(code) }))}>
                  Send my save there
                </button>
                <button className="vm-mbtn small" onClick={() => setGetting(true)}>
                  Get a save
                </button>
              </div>
            </>
          )}
          <div className="vm-row">
            <button className="vm-mbtn small" onClick={() => void save()}>
              Save to file
            </button>
            <button className="vm-mbtn small" onClick={() => pickRef.current?.click()}>
              Load from file
            </button>
          </div>
        </>
      )}
      {ask && link && (
        <LinkDialog
          ask={ask}
          backend={link}
          parcel={PARCEL}
          has={async () => ""}
          load={async () => new Uint8Array(await (await solo.backup()).arrayBuffer())}
          take={(data) => solo.restore(new Blob([data])).then(() => true, () => false)}
          delivered={() => (noteBackup(), setCode(""))}
          close={() => setAsk(null)}
          after={
            <button className="vm-mbtn primary" autoFocus onClick={() => location.reload()}>
              Restart now
            </button>
          }
        />
      )}
    </div>
  );
}
