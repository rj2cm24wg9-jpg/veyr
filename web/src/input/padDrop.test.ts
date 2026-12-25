// A button held while the controller goes, or while the window loses the screen: it must not stick, and when the
// controller is back it must not fire until it has been let go and pressed again. Read as the game reads it (pollPad),
// in a stand-in browser and in a stand-in Xbox app.
import assert from "node:assert/strict";
import { test } from "node:test";
import type { PadEvent, PadFrame } from "./pad.ts";

const A = 0, LB = 4, LT = 6, RT = 7;
const FLAG: Record<number, number> = { [A]: 4, [LB]: 1024 };
type Values = Record<number, number>;
let copies = 0;

/** A fresh copy of the module, so that no test sees another's controller. */
async function start(app = false) {
  const slots: (object | null)[] = [];
  let blur = () => {};
  let hear = (_: { data: unknown }) => {};
  const put = (i: number, v: Values | null) => {
    slots[i] = v && { index: i, connected: true, id: app ? "Xbox controller (Veyrmarch shell, STANDARD GAMEPAD)" : "Xbox", axes: [0, 0, 0, 0],
      buttons: Array.from({ length: 16 }, (_, n) => ({ value: v[n] ?? 0, pressed: (v[n] ?? 0) > 0.12 })) };
  };
  Object.defineProperty(globalThis, "navigator", { configurable: true, value: { getGamepads: () => slots } });
  Object.assign(globalThis, {
    addEventListener: (type: string, f: () => void) => { if (type === "blur") blur = f; },
    chrome: app ? { webview: { addEventListener: (_: string, f: typeof hear) => { hear = f; } } } : undefined,
  });
  const url = `./pad.ts?copy=${copies++}`;
  const { pollPad, PadLayers } = (await import(url)) as typeof import("./pad.ts");
  const layers = new PadLayers();
  return {
    /** the controller as it now stands, or null once it has gone */
    pad(v: Values | null, i = 0) {
      put(i, v);
      if (!app) return;
      const b = Object.keys(v ?? {}).reduce((n, k) => n | (v![+k] ? FLAG[+k] ?? 0 : 0), 0);
      hear({ data: v ? { t: "pad", v: 1, i, on: true, b, l: v[LT] ?? 0, r: v[RT] ?? 0 } : { t: "pad", v: 1, i, on: false } });
    },
    /** the console's own menu came over the game */
    rest() { slots.forEach((s, i) => s && put(i, {})); hear({ data: { t: "rest" } }); },
    blur: () => blur(),
    look(): PadFrame & { events: PadEvent[] } { const f = pollPad(); return { ...f, events: layers.events(f, 1 / 60, {}) }; },
  };
}
const ups = (f: { events: PadEvent[] }) => f.events.map((e) => `${e.action} ${e.down ? "down" : "up"}`);

for (const app of [false, true]) {
  const where = app ? "Xbox app" : "browser";
  for (const [name, b, action] of [["A", A, "lock"], ["LT", LT, "block"], ["RT", RT, "attack"]] as const) {
    test(`${where}: ${name} held when the controller goes is let go, once`, async () => {
      const g = await start(app);
      g.pad({ [b]: 1 });
      assert.deepEqual(ups(g.look()), [`${action} down`], "a controller's very first press counts");
      g.pad(null);
      const f = g.look();
      assert.deepEqual([f.down.size, f.lost, ups(f)], [0, true, [`${action} up`]]);
      assert.deepEqual(ups(g.look()), []);
    });

    test(`${where}: ${name} still held when it is back waits to be let go and pressed again`, async () => {
      const g = await start(app);
      g.pad({ [b]: 1 }); g.look();
      g.pad(null); g.look();
      g.pad({ [b]: 1 });
      for (let i = 0; i < 5; i++) { const f = g.look(); assert.deepEqual([f.pressed, f.down.size], [[], 0], `look ${i}`); }
      g.pad({}); assert.deepEqual(ups(g.look()), []);
      g.pad({ [b]: 1 }); assert.deepEqual(ups(g.look()), [`${action} down`]);
    });

    test(`${where}: ${name} held when the window loses the screen is let go, and waits the same way`, async () => {
      const g = await start(app);
      g.pad({ [b]: 1 }); g.look();
      g.blur();
      const f = g.look();
      assert.deepEqual([f.down.size, f.pressed, ups(f)], [0, [], [`${action} up`]]);
      assert.deepEqual(ups(g.look()), []);
      g.pad({}); g.look();
      g.pad({ [b]: 1 }); assert.deepEqual(ups(g.look()), [`${action} down`]);
    });
  }

  test(`${where}: another button works while the held one waits`, async () => {
    const g = await start(app);
    g.pad({ [RT]: 1 }); g.look(); g.pad(null); g.look();
    g.pad({ [RT]: 1 }); g.look();
    g.pad({ [RT]: 1, [A]: 1 });
    assert.deepEqual(g.look().pressed, [A]);
  });

  test(`${where}: a trigger easing off after the return is not a press as it wavers`, async () => {
    const g = await start(app);
    g.pad({ [RT]: 1 }); g.look(); g.pad(null); g.look();
    for (const v of [0.4, 0.34, 0.36, 0.3, 0.4]) { g.pad({ [RT]: v }); assert.deepEqual(g.look().pressed, [], String(v)); }
    g.pad({ [RT]: 0.1 }); g.look();
    g.pad({ [RT]: 0.4 }); assert.deepEqual(g.look().pressed, [RT]);
  });

  test(`${where}: LB cut short by a lost screen does not step the hotbar`, async () => {
    const g = await start(app);
    g.pad({ [LB]: 1 }); g.look();
    g.blur();
    assert.deepEqual(ups(g.look()), []);
    g.pad({}); assert.deepEqual(ups(g.look()), []);
    g.pad({ [LB]: 1 }); g.look(); g.pad({});
    assert.deepEqual(ups(g.look()), ["hotPrevious down", "hotPrevious up"], "a real tap still does");
  });

  test(`${where}: back with a button held while a second controller stayed on`, async () => {
    const g = await start(app);
    g.pad({}, 1); g.pad({ [RT]: 1 }); g.look();
    g.pad(null); assert.deepEqual([g.look().down.size, g.look().lost], [0, false]);
    g.pad({ [RT]: 1 }); assert.deepEqual(g.look().pressed, []);
    g.pad({}); g.look();
    g.pad({ [RT]: 1 }); assert.deepEqual(g.look().pressed, [RT]);
  });

  test(`${where}: back untouched, the first press counts`, async () => {
    const g = await start(app);
    g.pad({}); g.look(); g.pad(null); g.look();
    g.pad({}); g.look();
    g.pad({ [A]: 1 }); assert.deepEqual(g.look().pressed, [A]);
  });
}

test("Xbox app: gone and back between two looks, with a button held", async () => {
  const g = await start(true);
  g.pad({}); g.look();
  g.pad(null); g.pad({ [A]: 1 });
  assert.deepEqual([g.look().pressed, g.look().pressed], [[], []]);
  g.pad({}); g.pad({ [A]: 1 });
  assert.deepEqual(g.look().pressed, [A], "let go and pressed again between two looks");
});

test("Xbox app: the console's menu over a held trigger", async () => {
  const g = await start(true);
  g.pad({ [RT]: 1 }); g.look();
  g.rest(); assert.deepEqual(ups(g.look()), ["attack up"]);
  g.pad({ [RT]: 1 }); assert.deepEqual(g.look().pressed, []);
  g.pad({}); g.look();
  g.pad({ [RT]: 1 }); assert.deepEqual(g.look().pressed, [RT]);
});
