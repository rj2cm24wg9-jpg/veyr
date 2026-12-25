import { test } from "node:test";
import assert from "node:assert/strict";
import { localWhisper } from "./whisper.ts";

test("native local Whisper releases on stop, emits one final and drops cancelled decodes", async () => {
  for (const mode of ["normal", "cancel", "blank", "denied"]) {
    const events: string[] = [];
    const create = localWhisper({
      listen(signal) {
        events.push("listen");
        signal.addEventListener("abort", () => events.push("abort"));
        return { async finish() {
          events.push("release");
          if (mode === "denied") throw Error("denied");
          return mode === "blank" ? " " : "hello";
        } };
      },
    });
    const engine = create();
    assert.equal(events.length, 0);
    engine.onresult = event => {
      assert.ok(event.results[0].isFinal);
      events.push(event.results[0][0].transcript);
    };
    engine.onerror = () => events.push("error");
    const ended = new Promise<void>(resolve => { engine.onend = resolve; });
    engine.start();
    engine.stop();
    engine.stop();
    assert.deepEqual(events, ["listen", "release"]);
    if (mode === "cancel") engine.abort();
    await ended;
    const result = mode === "cancel" ? [] : [mode === "normal" ? "hello" : "error"];
    assert.deepEqual(events, ["listen", "release", ...result, "abort"]);
  }
});
