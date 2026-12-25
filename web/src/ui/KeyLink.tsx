import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { CODE_LEN, codeHint, linkTopic, newLinkCode, normalizeLinkCode, receive, send, showLinkCode } from "../net/key-link";
import type { Backend } from "../net/backend";
import type { Realm } from "../net/realm";
import { usePanelFocus } from "./usePanelFocus";
import "./key-link.css";

export type Ask = { mode: "get" } | { mode: "send"; code: string };

/** What is moving, in the words the player sees. */
export type Parcel = {
  what: "key" | "save";
  title: { get: string; send: string };
  where: string;
  warn: string;
  received: string;
  delivered: string;
  refused: string;
  unused: string;
};
const KEY_PARCEL: Parcel = {
  what: "key",
  title: { get: "Get my characters", send: "Send my characters" },
  where: "On the device that has your characters: Settings, Player key, type this code and press Send.",
  warn: "Whoever receives this can play as you. Only send it to a screen you can see and own.",
  received: "Done. This device now has your characters.",
  delivered: "Done. The other device now has your characters.",
  refused: "The other device could not use the key. Try again.",
  unused: "That key could not be used here. Try again.",
};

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
          {codeHint(code) && <p className="vm-err">{codeHint(code)}</p>}
          <div className="vm-row start">
            <button className="vm-mbtn small" disabled={!!codeHint(code) || normalizeLinkCode(code).length !== CODE_LEN} onClick={() => (setAsk({ mode: "send", code: normalizeLinkCode(code) }))}>
              Send my characters there
            </button>
          </div>
        </>
      )}
      {ask && (
        <LinkDialog
          ask={ask}
          backend={realm.backend}
          parcel={KEY_PARCEL}
          has={has}
          load={async () => new TextEncoder().encode(realm.deviceKey)}
          take={(data) => use(new TextDecoder().decode(data))}
          delivered={() => setCode("")}
          close={() => setAsk(null)}
        />
      )}
    </>
  );
}

type DialogProps = {
  ask: Ask;
  backend: Backend;
  parcel: Parcel;
  /** what receiving would leave behind, or nothing */
  has: () => Promise<string>;
  load: () => Promise<Uint8Array<ArrayBuffer>>;
  take: (data: Uint8Array<ArrayBuffer>) => Promise<boolean>;
  close: () => void;
  /** the other device took what this one sent */
  delivered?: () => void;
  /** shown on the receiver once it has what was sent */
  after?: React.ReactNode;
};

/**
 * Escape (B on a controller) is the open dialog's alone. Listening starts when this file loads, ahead of the app's
 * own "back": a controller sends the key straight to the window, where whoever listened first hears it first.
 */
let escapeDialog: (() => void) | null = null;
if (typeof window !== "undefined")
  window.addEventListener(
    "keydown",
    (e) => {
      if (e.code !== "Escape" || !escapeDialog) return;
      e.stopImmediatePropagation();
      escapeDialog();
    },
    true,
  );

/** The channel to the other device: the online realm's, whatever backend the screen is playing on. */
export function LinkDialog({ ask, backend, parcel, has, load, take, delivered, close, after }: DialogProps) {
  const [code] = useState(() => (ask.mode === "send" ? ask.code : newLinkCode()));
  const [digits, setDigits] = useState("");
  const [sent, setSent] = useState(false);
  const [share, setShare] = useState(0);
  const [end, setEnd] = useState("");
  const [ok, setOk] = useState(false);
  const [leaving, setLeaving] = useState("");
  const sender = useRef<ReturnType<typeof send> | null>(null);
  const paired = useRef(false);
  const shown = (d: string) => {
    paired.current = !!d;
    setDigits(d);
  };
  const takeRef = useRef(take);
  takeRef.current = take;
  const ref = usePanelFocus<HTMLButtonElement>();
  // once something here needs the next step (restart), there is no closing past it
  const held = ok && !!after;
  useEffect(() => {
    const ch = backend.channel(linkTopic(code, parcel.what), Math.random().toString(36).slice(2));
    const expired = () => setEnd(ask.mode === "send" && !paired.current ? "Nothing answered that code. Close this, check it and try again." : "The code ran out. Close this and try again.");
    if (ask.mode === "send") {
      sender.current = send(ch, {
        digits: shown,
        expired,
        progress: setShare,
        gone: () => setEnd("The other device closed the code. Open a new one there and enter it here."),
        done: (good) => {
          if (good) delivered?.();
          setEnd(good ? parcel.delivered : parcel.refused);
        },
      });
      return sender.current.close;
    }
    void has().then(setLeaving);
    return receive(ch, {
      digits: shown,
      expired,
      progress: setShare,
      take: async (data) => {
        const good = await takeRef.current(data);
        setOk(good);
        setEnd(good ? parcel.received : parcel.unused);
        return good;
      },
    }).close;
  }, [code]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    escapeDialog = held ? () => {} : close;
    return () => {
      escapeDialog = null;
    };
  }, [close, held]);
  const title = parcel.title[ask.mode];
  const percent = share > 0 && share < 1 ? ` ${Math.round(share * 100)}%` : "";
  return createPortal(
    <div className="vm-qr" role="dialog" aria-modal="true" aria-label={title}>
      <div className="vm-qr-card">
        <h2>{title}</h2>
        {end ? (
          <>
            <p role="status">{end}</p>
            {ok && after}
          </>
        ) : ask.mode === "get" ? (
          <>
            <p>{parcel.where}</p>
            <h2 className="vm-link-code">{showLinkCode(code)}</h2>
            <p role="status">{percent ? `Receiving…${percent}` : digits ? <>Check digits <b className="vm-link-digits">{digits}</b>. Confirm on the other device if it shows the same.</> : "Waiting for the other device…"}</p>
            {leaving && <p>{leaving}</p>}
          </>
        ) : digits ? (
          <>
            <p>The other screen should show <b className="vm-link-digits">{digits}</b>.</p>
            <p>{parcel.warn}</p>
            {sent ? (
              <p role="status">Sending…{percent}</p>
            ) : (
              <button className="vm-mbtn danger" onClick={() => (setSent(true), void load().then((data) => sender.current?.send(data)).catch(() => setEnd("It could not be read on this device.")))}>
                The digits match: send
              </button>
            )}
          </>
        ) : (
          <p role="status">Looking for the other device… Check the code if nothing happens.</p>
        )}
        {!held && (
          <button ref={ref} className="vm-mbtn primary" onClick={close}>
            {end ? "Close" : "Cancel"}
          </button>
        )}
      </div>
    </div>,
    document.querySelector(".vm-root") ?? document.body,
  );
}
