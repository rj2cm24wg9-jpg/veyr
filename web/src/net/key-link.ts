import type { Channel } from "./backend";

/**
 * Carries the player key, or a whole single player save, from the device that has it to one where typing it or
 * picking a file is hopeless (an Xbox).
 * The receiving device shows a short code; the key holder types it. They talk over a realtime channel named
 * after the code, which anyone may listen to, so the key only crosses it encrypted (ECDH + AES-GCM) and both
 * screens show the same four digits before it is sent. The key holder commits to its public key before seeing
 * the other one, so someone sitting between the two cannot choose keys that make the digits agree.
 * Nothing is stored and there is no server change. What is sent is encrypted once and goes in parts.
 *
 *   sender                        receiver
 *   hello {hash of pub}   ──▶
 *                         ◀──     tv {pub}
 *   reveal {pub}          ──▶     both now show the digits
 *   part {i, n, iv, data} ──▶     (after the player says they match)
 *                         ◀──     need {i} for any that did not arrive
 *                         ◀──     done
 *   bye {iv, data}        ◀─▶     one side closed: sealed, so only the paired device can say it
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
/** Why a typed code cannot be right, if it can be seen before trying it. */
export const codeHint = (raw: string) => (/[01OI]/.test(normalizeLinkCode(raw)) ? "Codes never use 0, O, 1 or I. Check those characters." : "");
export const showLinkCode = (code: string) => `${code.slice(0, 4)}-${code.slice(4)}`;
/** Keys and saves have their own topics, so a sender of one never reaches a receiver of the other. */
export const linkTopic = (code: string, what: "key" | "save" = "key") => `${what === "key" ? "link" : "save"}:${code}`;

/** Well inside a realtime message's size limit once in base64. */
export const PART_BYTES = 48_000;
/** between parts: about eight a second, inside the channel's rate limit */
const PART_MS = 120;
const MAX_PARTS = 1400; // about 64 MB

type Msg =
  | { t: "hello"; commit: string }
  | { t: "tv"; pub: string }
  | { t: "reveal"; pub: string }
  | { t: "part"; i: number; n: number; iv: string; data: string }
  | { t: "need"; i: number[] }
  | { t: "done"; ok: boolean }
  | { t: "bye"; iv: string; data: string };

const b64 = (b: ArrayBuffer | Uint8Array) => {
  const u = new Uint8Array(b as ArrayBuffer);
  let s = "";
  for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000));
  return btoa(s);
};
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

/** "I have closed", from one end of a pair. Made ahead of time: closing cannot wait for it. */
async function farewell(aes: CryptoKey, from: "sender" | "receiver"): Promise<Msg> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  return { t: "bye", iv: b64(iv), data: b64(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, aes, new TextEncoder().encode(from))) };
}
async function saidBye(aes: CryptoKey, m: { iv: string; data: string }, from: "sender" | "receiver") {
  const clear = await crypto.subtle.decrypt({ name: "AES-GCM", iv: bytes(m.iv) }, aes, bytes(m.data));
  return new TextDecoder().decode(clear) === from;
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
  let timer: ReturnType<typeof setTimeout>;
  const touch = () => {
    clearTimeout(timer);
    if (!closed) timer = setTimeout(() => {
      close();
      expired();
    }, ms);
  };
  touch();
  ch.onMessage((p) => {
    // a stranger on the channel may send anything: what does not parse or decrypt is ignored
    chain = chain.then(() => (closed || !p || typeof p !== "object" ? undefined : handle(p as Msg))).catch(() => {});
  });
  ch.onStatus((s) => s === "connected" && again && say(again));
  return {
    say,
    touch,
    get closed() {
      return closed;
    },
    keep(m: Msg | null) {
      again = m;
      if (m) say(m);
    },
    close,
  };
}

/**
 * The device showing the code. `take` is given what arrived and answers whether this device now uses it.
 * Only the first sender to say hello is listened to.
 */
export function receive(ch: Channel, on: LinkEvents & { take: (data: Uint8Array<ArrayBuffer>) => Promise<boolean>; progress?: (share: number) => void }, ms = LINK_MS) {
  const mine = pair();
  let commit = "";
  let link: Awaited<ReturnType<typeof agree>> | null = null;
  let parts: (Uint8Array | undefined)[] = [];
  let have = 0;
  let iv = "";
  let answered: boolean | null = null;
  let bye: Msg | null = null;
  const w = wire(ch, ms, on.expired, async (m) => {
    const me = await mine;
    if (m.t === "hello") {
      commit ||= m.commit;
      if (m.commit === commit) w.say({ t: "tv", pub: me.pub });
    } else if (m.t === "reveal" && commit && !link) {
      if (b64(await sha(bytes(m.pub))) !== commit) return;
      link = await agree(me.priv, m.pub);
      bye = await farewell(link.aes, "receiver");
      on.digits(link.digits);
    } else if (m.t === "bye" && link && answered === null) {
      if (!(await saidBye(link.aes, m, "sender"))) return;
      // the sender gave up: nothing has been taken, and the same code serves the next try
      commit = "";
      link = bye = null;
      parts = [];
      have = 0;
      iv = "";
      w.touch();
      on.progress?.(0);
      on.digits("");
    } else if (m.t === "part" && link) {
      if (answered !== null) return w.say({ t: "done", ok: answered });
      if (!Number.isInteger(m.n) || m.n < 1 || m.n > MAX_PARTS || !Number.isInteger(m.i) || m.i < 0 || m.i >= m.n) return;
      if (!iv) {
        iv = m.iv;
        parts = new Array(m.n);
      }
      if (m.iv !== iv || m.n !== parts.length) return;
      if (!parts[m.i]) {
        parts[m.i] = bytes(m.data);
        have++;
        w.touch();
        on.progress?.(have / m.n);
      }
      if (have < m.n) {
        // the sender repeats its last part until it hears something: that is when to ask for the gaps
        if (m.i === m.n - 1) {
          const missing: number[] = [];
          for (let i = 0; i < m.n && missing.length < 50; i++) if (!parts[i]) missing.push(i);
          w.say({ t: "need", i: missing });
        }
        return;
      }
      const sealed = new Uint8Array(parts.reduce((sum, p) => sum + p!.length, 0));
      let at = 0;
      for (const p of parts) {
        sealed.set(p!, at);
        at += p!.length;
      }
      try {
        const clear = await crypto.subtle.decrypt({ name: "AES-GCM", iv: bytes(iv) }, link.aes, sealed);
        answered = await on.take(new Uint8Array(clear));
      } catch {
        // parts that were tampered with: start again
        parts = [];
        have = 0;
        iv = "";
        return;
      }
      w.say({ t: "done", ok: answered });
    }
  });
  return {
    close() {
      // the last word again, in case it was lost
      if (answered !== null) w.say({ t: "done", ok: answered });
      else if (bye) w.say(bye);
      w.close();
    },
  };
}

/** The device holding the data. `send` goes out only when the player has seen the digits match. */
export function send(ch: Channel, on: LinkEvents & { done: (ok: boolean) => void; gone?: () => void; progress?: (share: number) => void }, ms = LINK_MS) {
  const mine = pair();
  let link: Awaited<ReturnType<typeof agree>> | null = null;
  let sent = false;
  let bye: Msg | null = null;
  let part: ((i: number) => Msg) | null = null;
  let count = 0;
  const queue: number[] = [];
  let pump: ReturnType<typeof setInterval> | undefined;
  const stop = () => {
    clearInterval(pump);
    pump = undefined;
  };
  /** One part at a time; once the queue is empty the last part is repeated until the other side answers. */
  const drain = () => {
    if (pump !== undefined || !part) return;
    w.keep(null);
    const step = () => {
      const i = queue.shift();
      if (i === undefined || w.closed) {
        stop();
        if (part) w.keep(part(count - 1));
        return;
      }
      w.say(part!(i));
      w.touch();
      on.progress?.(1 - queue.length / count);
    };
    pump = setInterval(step, PART_MS);
    step();
  };
  const w = wire(ch, ms, on.expired, async (m) => {
    const me = await mine;
    if (m.t === "tv" && !link) {
      link = await agree(me.priv, m.pub);
      bye = await farewell(link.aes, "sender");
      w.keep({ t: "reveal", pub: me.pub });
      on.digits(link.digits);
    } else if (m.t === "need" && part && Array.isArray(m.i)) {
      for (const i of m.i) if (Number.isInteger(i) && i >= 0 && i < count && !queue.includes(i)) queue.push(i);
      drain();
    } else if (m.t === "done" && sent) {
      stop();
      w.close();
      on.done(m.ok);
    } else if (m.t === "bye" && link && (await saidBye(link.aes, m, "receiver"))) {
      stop();
      w.close();
      on.gone?.();
    }
  });
  void mine.then(async (me) => w.keep({ t: "hello", commit: b64(await sha(bytes(me.pub))) }));
  return {
    async send(data: Uint8Array<ArrayBuffer>) {
      if (!link || sent) return;
      sent = true;
      const iv = crypto.getRandomValues(new Uint8Array(12));
      const sealed = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, link.aes, data));
      count = Math.ceil(sealed.length / PART_BYTES);
      part = (i) => ({ t: "part", i, n: count, iv: b64(iv), data: b64(sealed.subarray(i * PART_BYTES, (i + 1) * PART_BYTES)) });
      for (let i = 0; i < count; i++) queue.push(i);
      drain();
    },
    close() {
      stop();
      if (bye) w.say(bye);
      w.close();
    },
  };
}
