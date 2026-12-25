import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { CODE_LEN, linkTopic, newLinkCode, normalizeLinkCode, receiveKey, sendKey, showLinkCode } from "../net/key-link";
import type { Realm } from "../net/realm";
import { usePanelFocus } from "./usePanelFocus";
import "./key-link.css";

type Ask = { mode: "get" } | { mode: "send"; code: string };

/**
 * Settings, under Player key: bring this player to another device with a short code instead of the whole key.
 * `has` says what this device's current key would be leaving behind; `use` switches this device to a key.
 */
export function KeyLink({ realm, has, use }: { realm: Realm; has: () => Promise<string>; use: (key: string) => Promise<boolean> }) {
  const [ask, setAsk] = useState<Ask | null>(null);
  const [code, setCode] = useState("");
  return (
    <>
      <p>Or move it without typing it. On the device that needs your characters (an Xbox, say) press Get, then type the code it shows into the device that has them.</p>
      <div className="vm-row start">
        <button className="vm-mbtn small" onClick={() => setAsk({ mode: "get" })}>
          Get my characters here
        </button>
      </div>
      {realm.deviceKey && (
        <>
          <input value={code} aria-label="Code from the other device" placeholder="Code from the other device" autoComplete="off" autoCorrect="off" autoCapitalize="characters" spellCheck={false} maxLength={CODE_LEN + 1} onChange={(e) => setCode(e.target.value.toUpperCase())} />
          <div className="vm-row start">
            <button className="vm-mbtn small" disabled={normalizeLinkCode(code).length !== CODE_LEN} onClick={() => (setAsk({ mode: "send", code: normalizeLinkCode(code) }), setCode(""))}>
              Send my characters there
            </button>
          </div>
        </>
      )}
      {ask && <LinkDialog ask={ask} realm={realm} has={has} use={use} close={() => setAsk(null)} />}
    </>
  );
}

function LinkDialog({ ask, realm, has, use, close }: { ask: Ask; realm: Realm; has: () => Promise<string>; use: (key: string) => Promise<boolean>; close: () => void }) {
  const [code] = useState(() => (ask.mode === "send" ? ask.code : newLinkCode()));
  const [digits, setDigits] = useState("");
  const [sent, setSent] = useState(false);
  const [end, setEnd] = useState("");
  const [leaving, setLeaving] = useState("");
  const sender = useRef<ReturnType<typeof sendKey> | null>(null);
  const useRefd = useRef(use);
  useRefd.current = use;
  const ref = usePanelFocus<HTMLButtonElement>();
  useEffect(() => {
    const ch = realm.backend.channel(linkTopic(code), Math.random().toString(36).slice(2));
    const expired = () => setEnd("The code ran out. Close this and try again.");
    if (ask.mode === "send") {
      sender.current = sendKey(ch, {
        digits: setDigits,
        expired,
        done: (ok) => setEnd(ok ? "Done. The other device now has your characters." : "The other device could not use the key. Try again."),
      });
      return sender.current.close;
    }
    void has().then(setLeaving);
    return receiveKey(ch, {
      digits: setDigits,
      expired,
      take: async (key) => {
        const ok = await useRefd.current(key);
        setEnd(ok ? "Done. This device now has your characters." : "That key could not be used here. Try again.");
        return ok;
      },
    }).close;
  }, [code]); // eslint-disable-line react-hooks/exhaustive-deps
  // Escape (B on a controller) closes this, not the settings beneath it as well
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.code !== "Escape") return;
      e.stopImmediatePropagation();
      close();
    };
    window.addEventListener("keydown", key, true);
    return () => window.removeEventListener("keydown", key, true);
  }, [close]);
  const title = ask.mode === "get" ? "Get my characters" : "Send my characters";
  return createPortal(
    <div className="vm-qr" role="dialog" aria-modal="true" aria-label={title}>
      <div className="vm-qr-card">
        <h2>{title}</h2>
        {end ? (
          <p role="status">{end}</p>
        ) : ask.mode === "get" ? (
          <>
            <p>On the device that has your characters: Settings, Player key, type this code and press Send.</p>
            <h2 className="vm-link-code">{showLinkCode(code)}</h2>
            <p role="status">{digits ? <>Check digits <b className="vm-link-digits">{digits}</b>. Confirm on the other device if it shows the same.</> : "Waiting for the other device…"}</p>
            {leaving && <p>{leaving}</p>}
          </>
        ) : digits ? (
          <>
            <p>The other screen should show <b className="vm-link-digits">{digits}</b>.</p>
            <p>Whoever receives this can play as you. Only send it to a screen you can see and own.</p>
            {sent ? (
              <p role="status">Sending…</p>
            ) : (
              <button className="vm-mbtn danger" onClick={() => (setSent(true), void sender.current?.send(realm.deviceKey))}>
                The digits match: send
              </button>
            )}
          </>
        ) : (
          <p role="status">Looking for the other device… Check the code if nothing happens.</p>
        )}
        <button ref={ref} className="vm-mbtn primary" onClick={close}>
          {end ? "Close" : "Cancel"}
        </button>
      </div>
    </div>,
    document.querySelector(".vm-root") ?? document.body,
  );
}
