import type { Channel } from "./backend";

/**
 * Carries the player key from the device that has it (a phone) to one where typing it is hopeless (an Xbox).
 * The receiving device shows a short code; the key holder types it. They talk over a realtime channel named
 * after the code, which anyone may listen to, so the key only crosses it encrypted (ECDH + AES-GCM) and both
 * screens show the same four digits before it is sent. The key holder commits to its public key before seeing
 * the other one, so someone sitting between the two cannot choose keys that make the digits agree.
 * Nothing is stored and there is no server change.
 *
 *   sender                        receiver
 *   hello {hash of pub}   ──▶
 *                         ◀──     tv {pub}
 *   reveal {pub}          ──▶     both now show the digits
 *   key {iv, data}        ──▶     (after the player says they match)
 *                         ◀──     done
 */

/** No 0/O or 1/I, as in world codes. */
const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
export const CODE_LEN = 8;
export const LINK_MS = 180_000;
const RESEND_MS = 1200;

export function newLinkCode() {
  return Array.from(crypto.getRandomValues(new Uint8Array(CODE_LEN)), (b) => ALPHABET[b & 31]).join("");
}
export const normalizeLinkCode = (raw: string) => raw.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, CODE_LEN);
export const showLinkCode = (code: string) => `${code.slice(0, 4)}-${code.slice(4)}`;
export const linkTopic = (code: string) => `link:${code}`;

type Msg =
  | { t: "hello"; commit: string }
  | { t: "tv"; pub: string }
  | { t: "reveal"; pub: string }
  | { t: "key"; iv: string; data: string }
  | { t: "done"; ok: boolean };

const b64 = (b: ArrayBuffer | Uint8Array) => btoa(String.fromCharCode(...new Uint8Array(b as ArrayBuffer)));
const bytes = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const sha = async (data: Uint8Array<ArrayBuffer>) => new Uint8Array(await crypto.subtle.digest("SHA-256", data));
const curve = { name: "ECDH", namedCurve: "P-256" } as const;

async function pair() {
  const k = await crypto.subtle.generateKey(curve, false, ["deriveBits"]);
  return { priv: k.privateKey, pub: b64(await crypto.subtle.exportKey("raw", k.publicKey)) };
}

async function agree(priv: CryptoKey, otherPub: string) {
  const other = await crypto.subtle.importKey("raw", bytes(otherPub), curve, false, []);
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: "ECDH", public: other }, priv, 256));
  const tagged = (tag: number) => sha(new Uint8Array([tag, ...shared]));
  const aes = await crypto.subtle.importKey("raw", await tagged(1), "AES-GCM", false, ["encrypt", "decrypt"]);
  const d = await tagged(2);
  const digits = String(((d[0] << 16) | (d[1] << 8) | d[2]) % 10000).padStart(4, "0");
  return { aes, digits };
}

export type LinkEvents = {
  /** the same four digits on both screens */
  digits: (d: string) => void;
  /** the code ran out with nothing sent or received */
  expired: () => void;
};

/** Handles messages one at a time, repeats the last thing said (a channel drops what is sent before it joins). */
function wire(ch: Channel, ms: number, expired: () => void, handle: (m: Msg) => Promise<void>) {
  let again: Msg | null = null;
  let closed = false;
  let chain = Promise.resolve();
  const say = (m: Msg) => {
    if (!closed) ch.send(m);
  };
  const tick = setInterval(() => again && say(again), RESEND_MS);
  const close = () => {
    if (closed) return;
    closed = true;
    clearInterval(tick);
    clearTimeout(timer);
    ch.leave();
  };
  const timer = setTimeout(() => {
    close();
    expired();
  }, ms);
  ch.onMessage((p) => {
    // a stranger on the channel may send anything: what does not parse or decrypt is ignored
    chain = chain.then(() => (closed || !p || typeof p !== "object" ? undefined : handle(p as Msg))).catch(() => {});
  });
  ch.onStatus((s) => s === "connected" && again && say(again));
  return {
    say,
    keep(m: Msg | null) {
      again = m;
      if (m) say(m);
    },
    close,
  };
}

/**
 * The device showing the code. `take` is given the key that arrived and answers whether this device now uses it.
 * Only the first sender to say hello is listened to.
 */
export function receiveKey(ch: Channel, on: LinkEvents & { take: (key: string) => Promise<boolean> }, ms = LINK_MS) {
  const mine = pair();
  let commit = "";
  let link: Awaited<ReturnType<typeof agree>> | null = null;
  let answered: boolean | null = null;
  const w = wire(ch, ms, on.expired, async (m) => {
    const me = await mine;
    if (m.t === "hello") {
      commit ||= m.commit;
      if (m.commit === commit) w.say({ t: "tv", pub: me.pub });
    } else if (m.t === "reveal" && commit && !link) {
      if (b64(await sha(bytes(m.pub))) !== commit) return;
      link = await agree(me.priv, m.pub);
      on.digits(link.digits);
    } else if (m.t === "key" && link) {
      if (answered === null) {
        const clear = await crypto.subtle.decrypt({ name: "AES-GCM", iv: bytes(m.iv) }, link.aes, bytes(m.data));
        answered = await on.take(new TextDecoder().decode(clear));
      }
      w.say({ t: "done", ok: answered });
    }
  });
  return { close: w.close };
}

/** The device holding the key. `send` goes out only when the player has seen the digits match. */
export function sendKey(ch: Channel, on: LinkEvents & { done: (ok: boolean) => void }, ms = LINK_MS) {
  const mine = pair();
  let link: Awaited<ReturnType<typeof agree>> | null = null;
  let sent = false;
  const w = wire(ch, ms, on.expired, async (m) => {
    const me = await mine;
    if (m.t === "tv" && !link) {
      link = await agree(me.priv, m.pub);
      w.keep({ t: "reveal", pub: me.pub });
      on.digits(link.digits);
    } else if (m.t === "done" && sent) {
      w.close();
      on.done(m.ok);
    }
  });
  void mine.then(async (me) => w.keep({ t: "hello", commit: b64(await sha(bytes(me.pub))) }));
  return {
    async send(key: string) {
      if (!link || sent) return;
      sent = true;
      const iv = crypto.getRandomValues(new Uint8Array(12));
      const data = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, link.aes, new TextEncoder().encode(key));
      w.keep({ t: "key", iv: b64(iv), data: b64(data) });
    },
    close: w.close,
  };
}
