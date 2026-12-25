import test from "node:test";
import assert from "node:assert/strict";
import type { Channel, ChannelStatus } from "./backend.ts";
import { CODE_LEN, newLinkCode, normalizeLinkCode, PART_BYTES, receive, send, showLinkCode, linkTopic } from "./key-link.ts";

/** A broadcast topic in memory: everyone but the speaker hears, as Realtime does with self:false. */
function topic(lose: (p: unknown) => boolean = () => false) {
  const members: ((p: unknown) => void)[] = [];
  const heard: unknown[] = [];
  return {
    heard,
    join(): Channel {
      let mine: ((p: unknown) => void) | null = null;
      return {
        send(p) {
          heard.push(p);
          if (lose(p)) return;
          for (const f of members) if (f !== mine) queueMicrotask(() => f(JSON.parse(JSON.stringify(p))));
        },
        onMessage: (f) => void members.push((mine = f)),
        onPresence() {},
        onStatus: (f: (s: ChannelStatus) => void) => void queueMicrotask(() => f("connected")),
        track() {},
        leave: () => void (mine && members.splice(members.indexOf(mine), 1)),
      };
    },
  };
}
const KEY = "VM1.00000000-0000-4000-8000-000000000001." + "ab".repeat(32);
const later = <T>() => {
  let done!: (v: T) => void;
  return { promise: new Promise<T>((r) => (done = r)), done };
};
const enc = (t: string) => new TextEncoder().encode(t);
const dec = (b: Uint8Array) => new TextDecoder().decode(b);
const never = () => assert.fail("the code ran out");

test("the key crosses encrypted, after both screens show the same digits", async () => {
  const t = topic();
  const got = later<string>(), a = later<string>(), b = later<string>(), done = later<boolean>();
  const tv = receive(t.join(), { digits: a.done, expired: never, take: async (k) => (got.done(dec(k)), true) });
  const phone = send(t.join(), { digits: b.done, expired: never, done: done.done });
  const [x, y] = await Promise.all([a.promise, b.promise]);
  assert.equal(x, y);
  assert.match(x, /^\d{4}$/);
  await phone.send(enc(KEY));
  assert.equal(await got.promise, KEY);
  assert.equal(await done.promise, true);
  assert.ok(!JSON.stringify(t.heard).includes("abababab"), "the secret was readable on the channel");
  tv.close();
});

test("junk and a second sender do not disturb the first, and nothing is taken without send", async () => {
  const t = topic();
  const a = later<string>(), b = later<string>();
  let taken = 0;
  const tv = receive(t.join(), { digits: a.done, expired: never, take: async () => (taken++, true) });
  const stranger = t.join();
  const phone = send(t.join(), { digits: b.done, expired: never, done: () => {} });
  assert.equal(await a.promise, await b.promise);
  stranger.send(null);
  stranger.send({ t: "hello", commit: "nope" });
  stranger.send({ t: "part", i: 0, n: 1, iv: "AAAA", data: "AAAA" });
  await new Promise((r) => setTimeout(r, 30));
  assert.equal(taken, 0);
  tv.close();
  phone.close();
});

test("a public key that does not match what was committed to is refused", async () => {
  const t = topic();
  let shown = 0;
  const tv = receive(t.join(), { digits: () => shown++, expired: never, take: async () => true });
  const liar = t.join();
  liar.onMessage(() => {});
  liar.send({ t: "hello", commit: "AAAA" });
  liar.send({ t: "reveal", pub: "BBBB" });
  await new Promise((r) => setTimeout(r, 30));
  assert.equal(shown, 0);
  tv.close();
});

test("an unused code runs out", async () => {
  const gone = later<void>();
  receive(topic().join(), { digits: () => {}, expired: () => gone.done(), take: async () => true }, 20);
  await gone.promise;
});

test("codes are easy to type back", () => {
  const c = newLinkCode();
  assert.equal(c.length, CODE_LEN);
  assert.doesNotMatch(c, /[01OI]/);
  assert.equal(normalizeLinkCode(showLinkCode(c).toLowerCase() + " "), c);
});

test("a whole save crosses in parts, and a part that is lost is asked for again", async () => {
  let dropped = false;
  const t = topic((p) => {
    const m = p as { t?: string; i?: number };
    if (m?.t !== "part" || m.i !== 1 || dropped) return false;
    return (dropped = true);
  });
  const save = new Uint8Array(PART_BYTES * 3 + 123).map((_, i) => i * 7);
  const got = later<Uint8Array>(), a = later<string>(), b = later<string>(), done = later<boolean>();
  const shares: number[] = [];
  const tv = receive(t.join(), { digits: a.done, expired: never, progress: (x) => shares.push(x), take: async (d) => (got.done(d), true) });
  const phone = send(t.join(), { digits: b.done, expired: never, done: done.done });
  await Promise.all([a.promise, b.promise]);
  await phone.send(save);
  assert.deepEqual(Buffer.from(await got.promise), Buffer.from(save));
  assert.equal(await done.promise, true);
  assert.ok(dropped);
  assert.equal(shares.at(-1), 1);
  tv.close();
  phone.close();
});

test("keys and saves use different topics", () => {
  assert.notEqual(linkTopic("ABCD2345"), linkTopic("ABCD2345", "save"));
});
