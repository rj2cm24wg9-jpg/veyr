import test from "node:test";
import assert from "node:assert/strict";
import type { Channel, ChannelStatus } from "./backend.ts";
import { CODE_LEN, newLinkCode, normalizeLinkCode, receiveKey, sendKey, showLinkCode } from "./key-link.ts";

/** A broadcast topic in memory: everyone but the speaker hears, as Realtime does with self:false. */
function topic() {
  const members: ((p: unknown) => void)[] = [];
  const heard: unknown[] = [];
  return {
    heard,
    join(): Channel {
      let mine: ((p: unknown) => void) | null = null;
      return {
        send(p) {
          heard.push(p);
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
const never = () => assert.fail("the code ran out");

test("the key crosses encrypted, after both screens show the same digits", async () => {
  const t = topic();
  const got = later<string>(), a = later<string>(), b = later<string>(), done = later<boolean>();
  const tv = receiveKey(t.join(), { digits: a.done, expired: never, take: async (k) => (got.done(k), true) });
  const phone = sendKey(t.join(), { digits: b.done, expired: never, done: done.done });
  const [x, y] = await Promise.all([a.promise, b.promise]);
  assert.equal(x, y);
  assert.match(x, /^\d{4}$/);
  await phone.send(KEY);
  assert.equal(await got.promise, KEY);
  assert.equal(await done.promise, true);
  assert.ok(!JSON.stringify(t.heard).includes("abababab"), "the secret was readable on the channel");
  tv.close();
});

test("junk and a second sender do not disturb the first, and nothing is taken without send", async () => {
  const t = topic();
  const a = later<string>(), b = later<string>();
  let taken = 0;
  const tv = receiveKey(t.join(), { digits: a.done, expired: never, take: async () => (taken++, true) });
  const stranger = t.join();
  const phone = sendKey(t.join(), { digits: b.done, expired: never, done: () => {} });
  assert.equal(await a.promise, await b.promise);
  stranger.send(null);
  stranger.send({ t: "hello", commit: "nope" });
  stranger.send({ t: "key", iv: "AAAA", data: "AAAA" });
  await new Promise((r) => setTimeout(r, 30));
  assert.equal(taken, 0);
  tv.close();
  phone.close();
});

test("a public key that does not match what was committed to is refused", async () => {
  const t = topic();
  let shown = 0;
  const tv = receiveKey(t.join(), { digits: () => shown++, expired: never, take: async () => true });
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
  receiveKey(topic().join(), { digits: () => {}, expired: () => gone.done(), take: async () => true }, 20);
  await gone.promise;
});

test("codes are easy to type back", () => {
  const c = newLinkCode();
  assert.equal(c.length, CODE_LEN);
  assert.doesNotMatch(c, /[01OI]/);
  assert.equal(normalizeLinkCode(showLinkCode(c).toLowerCase() + " "), c);
});
