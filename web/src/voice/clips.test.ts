import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { Clips } from "./clips.ts";

/** A server and a decoder that answer when told to. */
class Source {
  t = 0;
  asked: string[] = [];
  missing = new Set<string>();
  broken = new Set<string>();
  offline = false;
  seconds = 10;
  private held: (() => void)[] = [];
  hold = false;
  now = () => this.t;
  fetch = async (url: string) => {
    this.asked.push(url);
    if (this.hold) await new Promise<void>((go) => this.held.push(go));
    if (this.offline) throw new TypeError("offline");
    return { ok: !this.missing.has(url), arrayBuffer: async () => new TextEncoder().encode(url).buffer as ArrayBuffer };
  };
  decode = async (d: ArrayBuffer) => {
    const url = new TextDecoder().decode(d);
    if (this.broken.has(url)) throw new Error("not sound");
    return { duration: this.seconds, url } as unknown as AudioBuffer;
  };
  async let(n = Infinity) {
    for (; n > 0 && this.held.length; n--) this.held.shift()!();
    await settle();
  }
}
const settle = () => new Promise((r) => setTimeout(r, 0));
const make = (exts = ["opus", "m4a"]) => {
  const src = new Source();
  return { src, clips: new Clips(src, exts) };
};
const url = (b: AudioBuffer | null) => (b as unknown as { url: string } | null)?.url;

describe("a recording", () => {
  it("is fetched once, however often it is wanted, and then is there at once", async () => {
    const { src, clips } = make();
    assert.equal(clips.ready("/a"), null);
    const [x, y] = await Promise.all([clips.get("/a"), clips.get("/a")]);
    assert.equal(x, y);
    assert.equal(url(clips.ready("/a")), "/a.opus");
    await clips.get("/a");
    assert.deepEqual(src.asked, ["/a.opus"]);
  });
  it("comes in the other format when the first cannot be had or played", async () => {
    const { src, clips } = make();
    src.missing.add("/a.opus");
    src.broken.add("/b.opus");
    assert.equal(url(await clips.get("/a")), "/a.m4a");
    assert.equal(url(await clips.get("/b")), "/b.m4a");
  });
  it("is silence, never an error, when there is none; and is asked for again a while later", async () => {
    const { src, clips } = make();
    src.offline = true;
    assert.equal(await clips.get("/a"), null);
    src.offline = false;
    assert.equal(await clips.get("/a"), null, "not every frame");
    assert.equal(src.asked.length, 2);
    src.t = 21_000;
    assert.equal(url(await clips.get("/a")), "/a.opus");
    assert.deepEqual(clips.stats, { fetched: 1, failed: 1 });
  });
});

describe("many recordings", () => {
  it("are fetched three at a time, and the one being said goes ahead of those only kept ready", async () => {
    const { src, clips } = make();
    src.hold = true;
    clips.want(["/1", "/2", "/3", "/4", "/5"]);
    assert.deepEqual(src.asked, ["/1.opus", "/2.opus", "/3.opus"]);
    void clips.get("/6");
    void clips.get("/5");
    await src.let(2);
    assert.deepEqual(src.asked.slice(3), ["/5.opus", "/6.opus"]);
  });
  it("are dropped from the queue when the talk moves on, except those already coming", async () => {
    const { src, clips } = make();
    src.hold = true;
    clips.want(["/1", "/2", "/3", "/4"]);
    const waiting = clips.get("/4", false);
    clips.forget();
    assert.equal(await waiting, null);
    await src.let();
    assert.ok(clips.ready("/1") && clips.ready("/3"));
    assert.equal(src.asked.length, 3);
    // and may be wanted again at once
    src.hold = false;
    assert.equal(url(await clips.get("/4")), "/4.opus");
  });
  it("are kept while there is room: the ones used longest ago make way", async () => {
    const { clips } = make();
    for (let i = 0; i < 9; i++) await clips.get(`/${i}`);
    assert.equal(clips.held.seconds, 90);
    clips.ready("/0");
    await clips.get("/9");
    assert.equal(clips.held.seconds, 90);
    assert.ok(clips.ready("/0") && !clips.ready("/1"));
  });
});
