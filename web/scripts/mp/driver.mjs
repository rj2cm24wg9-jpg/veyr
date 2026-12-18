// MP-T0: several real game clients against the local realm (PGlite + relay), in one browser.
// The library half is here; the scenarios (MPT-01..22) are in scenarios.mjs and the entry point is run.mjs.
//
// Safety: every context refuses any request that does not go to this machine, so a run can never
// reach a hosted realm whatever the build was configured with.
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { OX } from "../lib/harness.mjs";

export { OX };
const here = dirname(fileURLToPath(import.meta.url));
export const WEB = join(here, "..", "..");
export const TEST_BUILD = join(here, ".build", "test");
const GL = ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--disable-background-timer-throttling", "--disable-renderer-backgrounding", "--disable-backgrounding-occluded-windows"];
const LOCAL = /^(https?|wss?):\/\/(127\.0\.0\.1|localhost|\[::1\])(:\d+)?(\/|$)/;

/** where a run's time went: fixed sleeps, and polls that ran out (with the line that asked) */
export const waits = { slept: 0, timedOut: [] };
const _nap = (ms) => new Promise((r) => setTimeout(r, ms));
export const sleep = (ms) => { waits.slept += Math.max(0, ms); return _nap(ms); };
/** Polls `fn` until it returns something truthy; never relies on frame timing. Returns { ok, value, ms }. */
export async function until(fn, { timeout = 20000, every = 200 } = {}) {
  const t0 = Date.now();
  let value;
  for (;;) {
    try { value = await fn(); } catch (e) { value = undefined; }
    if (value) return { ok: true, value, ms: Date.now() - t0 };
    if (Date.now() - t0 >= timeout) {
      waits.timedOut.push({ ms: Date.now() - t0, at: (new Error().stack.split("\n").find((l) => /scenarios\.mjs/.test(l)) || "").replace(/^.*scenarios\.mjs:(\d+).*$/, "scenarios.mjs:$1") });
      return { ok: false, value, ms: Date.now() - t0 };
    }
    await _nap(every);
  }
}

async function waitHttp(url, ms = 30000) {
  const r = await until(() => fetch(url).then(() => true, () => false), { timeout: ms, every: 250 });
  if (!r.ok) throw new Error("nothing answered at " + url);
}

/** The local realm and a static server for the test build. Both die with the driver. */
export async function startStack({ realmPort = 8787, webPort = 4174, log = () => {} } = {}) {
  if (!existsSync(join(TEST_BUILD, "index.html"))) throw new Error("no test build: run `npm run mp:build` first");
  const procs = [];
  const run = (args, name) => {
    const p = spawn(process.execPath, args, { cwd: WEB, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, REALM_STATS: "" } });
    p.stdout.on("data", (d) => log(`[${name}] ${String(d).trim()}`));
    p.stderr.on("data", (d) => log(`[${name}] ${String(d).trim()}`));
    procs.push(p);
    return p;
  };
  run(["--experimental-strip-types", "--no-warnings", "server/dev-server.mjs", "--port", String(realmPort)], "realm");
  run([join(WEB, "node_modules", "vite", "bin", "vite.js"), "preview", "--outDir", TEST_BUILD, "--host", "127.0.0.1", "--port", String(webPort), "--strictPort"], "web");
  const realm = `http://127.0.0.1:${realmPort}`;
  const web = `http://127.0.0.1:${webPort}/`;
  await waitHttp(web);
  await waitHttp(realm + "/rpc/none");
  const stop = () => { for (const p of procs) p.kill("SIGKILL"); };
  process.on("exit", stop);
  return {
    realm, web, stop,
    /** the page address that points a client at this realm (honoured only because the page is served from this machine) */
    url: `${web}?realm=ws://127.0.0.1:${realmPort}`,
    /** a realm call made outside any browser, as the forging client or the test itself would */
    async rpc(fn, args = {}) {
      const res = await fetch(`${realm}/rpc/${fn}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(args) });
      const body = await res.json().catch(() => ({}));
      if (!res.ok || body.error) throw new Error(body.error || "realm " + res.status);
      return body.data;
    },
    /** the realm's own test helpers (they exist only on the local server) */
    async dev(path, body) {
      const res = await fetch(`${realm}/dev/${path}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
      if (!res.ok) throw new Error(`/dev/${path}: ${await res.text()}`);
    },
  };
}

/** One try at typing into a menu field; the loop reads the screen again and retries when the field has gone. */
const FILL_MS = 5000;

/** After Join is pressed a player has at least this long to reach play, whatever the page load before it cost. */
const JOIN_WINDOW = 60000;

/** One browser for every player; each player is its own context (its own storage, so its own device key). */
export async function launch() {
  const pw = await import(process.env.PLAYWRIGHT || "playwright");
  return pw.chromium.launch({ args: GL });
}

export class Player {
  constructor(session, name) {
    this.session = session;
    this.name = name;
    this.errors = [];
    this.rpcFails = [];
    this.blocked = [];
    /** socket frames, counted where the page hands them to the network */
    this.msgs = { out: 0, in: 0, bytesOut: 0, bytesIn: 0 };
    /** every time this client's bundles start or stop carrying a zone snapshot: { t, zone, hs, on } */
    this.runnerLog = [];
    /** zone snapshots this client received: zone -> count (for leak checks) */
    this.snapIn = {};
    this.offline = false;
    this.sockets = new Set();
    this.lastSnapZone = null;
    this.bossHits = [];
    this.hung = [];
  }

  async open() {
    const { browser, stack, size = [480, 270] } = this.session;
    this.ctx = await browser.newContext({ viewport: { width: size[0], height: size[1] }, deviceScaleFactor: 1 });
    await this.ctx.route((u) => !LOCAL.test(u.href), (r) => { this.blocked.push(r.request().url()); return r.abort(); });
    await this.ctx.route(/\/rpc\//, (r) => (this.offline ? r.abort() : r.fallback()));
    await this.ctx.addInitScript(([every, stageA, stageB]) => {
      // render-light mode from the first frame the hooks exist (four software-rendered contexts starve a runner otherwise)
      const arm = () => { const h = window.__veyr; if (h?.renderMin) h.renderMin(every); else setTimeout(arm, 50); };
      if (every > 1) arm();
      try {
        const set = (k, v) => localStorage.getItem(k) === null && localStorage.setItem(k, v);
        set("veyrmarch.hint", "1"); set("veyrmarch.quality", "low"); set("veyrmarch.muted", "1");
        // Stage A (MP-01..03) is behind this flag until accepted; the scenarios test it switched on
        // (MP_STAGE_A=0 runs today's players' client, for the old-client-on-new-SQL check)
        if (stageA) set("veyrmarch.ff.mpA", "1");
        // Stage B (MP-11, MP-12): engagements, one death per foe, personal rewards; MP_STAGE_B=1 plays with it on
        if (stageB) set("veyrmarch.ff.mpB", "1");
      } catch {}
    }, [Math.min(12, this.session.renderEvery ?? 12), process.env.MP_STAGE_A !== "0", process.env.MP_STAGE_B === "1"]);
    // every socket goes through the driver: frames are counted, snapshots are noted, and the line can be cut
    await this.ctx.routeWebSocket(/.*/, (ws) => {
      if (!LOCAL.test(ws.url())) return void ws.close();
      // opened while the line is cut: it hangs, as a connection attempt into a dead network does
      if (this.offline) return void this.hung.push(ws);
      const server = ws.connectToServer();
      const pair = { ws, server };
      this.sockets.add(pair);
      ws.onMessage((m) => {
        if (this.offline) return;
        this.msgs.out++;
        this.msgs.bytesOut += m.length ?? 0;
        if (typeof m === "string" && m.includes('"send"')) this.noteOut(m);
        server.send(m);
      });
      server.onMessage((m) => {
        if (this.offline) return;
        this.msgs.in++;
        this.msgs.bytesIn += m.length ?? 0;
        if (typeof m === "string" && m.includes('"wz"')) {
          const z = /"wz":"([a-z]+)"/.exec(m)?.[1];
          if (z) this.snapIn[z] = (this.snapIn[z] ?? 0) + 1;
        }
        ws.send(m);
      });
      ws.onClose(() => this.sockets.delete(pair));
    });
    await this.newPage();
    return this;
  }

  noteOut(m) {
    // only the regular tick bundle (it carries the player state) says whether this client is running a zone
    if (!m.includes('"s":{')) return;
    const z = /"wz":"([a-z]+)"/.exec(m)?.[1] ?? null;
    if (z !== this.lastSnapZone) {
      const hs = Number(/"hs":(\d+)/.exec(m)?.[1] ?? 0);
      if (this.lastSnapZone) this.runnerLog.push({ t: Date.now(), zone: this.lastSnapZone, on: false });
      if (z) this.runnerLog.push({ t: Date.now(), zone: z, hs, on: true });
      this.lastSnapZone = z;
    }
    this.lastSnapAt = z ? Date.now() : this.lastSnapAt;
  }

  async newPage() {
    this.page = await this.ctx.newPage();
    this.page.setDefaultTimeout(120000);
    this.page.on("pageerror", (e) => this.errors.push(e.message));
    this.page.on("console", (m) => m.type() === "error" && this.errors.push(m.text()));
    this.page.on("response", async (r) => {
      if (!/\/rpc\//.test(r.url())) return;
      const fn = r.url().split("/rpc/")[1];
      // what the server priced each boss blow at, as the client was told
      if (fn === "vm_boss_hit" && r.ok()) return void r.json().then((b) => b.data && this.bossHits.push({ t: Date.now(), ...b.data, character: undefined }), () => {});
      if (r.ok()) return;
      this.rpcFails.push({ fn, error: await r.json().then((b) => b.error, () => String(r.status())) });
    });
    this.page.on("requestfailed", (r) => /\/rpc\//.test(r.url()) && this.rpcFails.push({ fn: r.url().split("/rpc/")[1], error: "network" }));
  }

  /** Calls a `window.__veyr` hook. */
  V(fn, ...a) {
    return this.page.evaluate(([f, a]) => { const h = window.__veyr?.[f]; if (!h) throw new Error("no hook " + f); return h(...a); }, [fn, a]);
  }
  has(fn) { return this.page.evaluate((f) => typeof window.__veyr?.[f] === "function", fn); }
  state() { return this.V("state"); }
  net() { return this.V("net"); }
  online() { return this.V("online"); }
  encounter(id) { return this.V("encounter", id); }
  forge(ev) { return this.V("forge", ev); }
  /** the device key the page registered */
  ident() { return this.page.evaluate(() => JSON.parse(localStorage.getItem("veyrmarch.player") || "null")); }
  /** a realm call as this player, made from outside the game client */
  async rpc(fn, args = {}) {
    const me = this.me ?? (this.me = await this.ident());
    const scope = fn === "vm_profile" ? {} : fn === "vm_character" ? { p_char: this.char } : { p_world: this.world, p_char: this.char };
    return this.session.stack.rpc(fn, { p_player: me.id, p_secret: me.secret, ...scope, ...args });
  }
  /** the character as the server has it */
  character() { return this.rpc("vm_character"); }

  /** What the menu shows right now: enough to choose the next press. */
  screen() {
    return this.page.evaluate(() => {
      const vis = (e) => e && e.offsetParent !== null;
      const btn = [...document.querySelectorAll("button")].filter(vis).map((b) => b.textContent.trim());
      const q = (s) => vis(document.querySelector(s));
      return {
        mode: window.__veyr?.state?.().mode ?? null, btn, title: q(".vm-title"), creator: q(".vm-creator:not(.vm-select)"), select: q(".vm-select"), codein: q(".vm-codein"),
        code: document.querySelector(".vm-bigcode b")?.textContent ?? null, err: document.querySelector(".vm-err")?.textContent ?? null,
        head: document.querySelector(".vm-panel h2")?.textContent ?? null,
      };
    }).catch(() => ({ mode: null, btn: [] }));
  }
  /** Presses the first visible, enabled button whose text matches (through the DOM: a software-rendered game cannot spare the frames Playwright's click waits for). */
  press(re) {
    return this.page.evaluate((s) => {
      const r = new RegExp(s);
      const b = [...document.querySelectorAll("button")].find((x) => !x.disabled && x.offsetParent !== null && r.test(x.textContent.trim()));
      if (b) b.click();
      return !!b;
    }, re.source);
  }
  /**
   * On the character-selection screen: Play this player's own card (the card
   * whose name matches), else false so the caller makes a character instead.
   * The selection screen shares the creator's .vm-creator class, so it is
   * matched on its own .vm-select marker and never through the creator branch.
   */
  playOwn() {
    return this.page.evaluate((name) => {
      const card = [...document.querySelectorAll(".vm-select .vm-card")].find((c) => c.querySelector(".vm-card-main b")?.textContent.trim() === name);
      const b = card && [...card.querySelectorAll("button")].find((x) => !x.disabled && x.offsetParent !== null && /^Play$/.test(x.textContent.trim()));
      if (b) b.click();
      return !!b;
    }, this.name);
  }

  /**
   * Title → Play → character (made if the device has none) → world. `code` joins a friend's world;
   * `create` makes one; neither re-enters the first world on the list. Resolves to { code } once in
   * play, or { refused } with the message the game showed.
   */
  async enter({ code = null, create = false, timeout = 180000, gate = null } = {}) {
    const t0 = Date.now();
    await this.page.goto(this.session.stack.url);
    let made = null, typed = false, asked = false, askedAt = 0;
    // The limit is on this player's own progress. Time held at the gate is another player's turn, and a Join pressed
    // late on a slow runner still gets a full window to land (the scenarios' own limits on joinMs are unchanged).
    let deadline = t0 + timeout;
    while (Date.now() < deadline) {
      const s = await this.screen();
      // MP_TRACE=1 prints each screen change with its time: where a slow entry spent its time
      if (process.env.MP_TRACE) { const k = JSON.stringify([s.mode, s.title, s.select, s.creator, s.codein, s.code, s.head, s.btn, s.err]); if (k !== this._lastK) { this._lastK = k; console.log(`TRACE ${((Date.now() - t0) / 1000).toFixed(1)}s ${this.name} ${k.slice(0, 220)}`); } }
      if (s.mode === "play") {
        const n = await until(() => this.net(), { timeout: 20000 });
        if (!n.ok) throw new Error(this.name + ": in play but not online");
        this.world = n.value.world; this.char = n.value.char; this.code = n.value.code; this.me = await this.ident();
        // loading and the menus keep one frame in 12; a lighter setting applies once the player is in play
        const every = this.session.renderEvery ?? 12;
        if (every > 12) await this.page.evaluate((e) => window.__veyr.renderMin(e), every);
        return { code: this.code, ms: Date.now() - t0, joinMs: askedAt ? Date.now() - askedAt : null };
      }
      // a refusal can land before the Join click reports back, so a typed code counts as asked
      if ((asked || (code && typed)) && s.err && (code || create)) return { refused: s.err, ms: Date.now() - t0 };
      if (s.select) { if (!(await this.playOwn())) await this.press(/^New Character$/); }
      // a fill is short and scoped to the creator itself: the selection screen that replaces it shares .vm-creator and
      // has no name field, and a fill left waiting on it held this loop for the page's whole default timeout (120 s)
      else if (s.creator) { await this.page.fill(".vm-creator:not(.vm-select) input", this.name, { timeout: FILL_MS }).catch(() => {}); await this.press(/^(Create|Wake in Hearthfen)$/); }
      else if (s.codein) {
        if (!typed) typed = await this.page.fill(".vm-codein", code, { timeout: FILL_MS }).then(() => true, () => false);
        else {
          // the caller decides when this player's turn to join comes (the page is loaded and waiting until then)
          // parked meanwhile: a waiting page runs no tasks and draws no frames, so it costs the players under test nothing
          if (gate) { const held = Date.now(); await this.park(true); await gate(); await this.park(false); gate = null; deadline += Date.now() - held; }
          if (await this.press(/^Join$/)) { asked = true; askedAt = Date.now(); deadline = Math.max(deadline, askedAt + JOIN_WINDOW); }
        }
      }
      else if (s.code) { made = s.code; if (await this.press(/^Enter World$/)) askedAt = Date.now(); }
      else if (s.title && s.btn.some((b) => /^Play\s*Your characters/.test(b))) await this.press(/^Play\s*Your characters/);
      else if (s.btn.includes("Create World")) {
        if (code) await this.press(/^Join World$/);
        else if (create) await this.press(/^Create World$/);
        else if (await this.press(/^Play$/)) askedAt = askedAt || Date.now();
      }
      else if (s.btn.includes("Create") && s.head === "Create World") { if (await this.press(/^Create$/)) asked = true; }
      else if (s.btn.includes("Continue")) await this.press(/^Continue$/);
      else if (s.btn.includes("New Character")) await this.press(/^New Character$/);
      else if (s.btn.includes("Try again")) await this.press(/^Try again$/);
      await sleep(400);
    }
    throw new Error(`${this.name}: never reached play (last screen ${JSON.stringify(await this.screen())}; made ${made})`);
  }

  /**
   * Freezes this page (Chromium's page lifecycle: no tasks, timers or frames) while it waits at the code field for its
   * turn, and wakes it again. Four software-rendered pages share one runner; a menu page left running costs most of a
   * core, which the players whose joins and presence are being timed then lack. Nothing reads a page while it is frozen.
   */
  async park(on) {
    this.cdp ??= await this.ctx.newCDPSession(this.page);
    // a pause request takes effect at the page's next script; disabling the debugger resumes a paused page and drops a
    // request still pending (resume alone fails on a page that has not paused yet, and the request would stay armed)
    if (on) { await this.cdp.send("Debugger.enable"); await this.cdp.send("Debugger.pause"); }
    else await this.cdp.send("Debugger.disable");
  }

  /** Closes a boss's reward card or the ending card: while one is up the character cannot act or be hurt. */
  clearModals() {
    return this.page.evaluate(() => { const h = window.__veyr, m = h.state().mode; if (m === "reward") h.press("rewardClose"); else if (m === "end") h.press("endClose"); return m; }).catch(() => null);
  }

  /** Waits for the game to draw `n` more frames (a liveness check, not a timing assumption). */
  async frames(n = 3, timeout = 30000) {
    const f0 = (await this.state()).frameN;
    return until(async () => (await this.state()).frameN >= f0 + n, { timeout, every: 100 });
  }

  /**
   * Puts the character at a zone-local spot without the walk: the realm's position helper saves it
   * (as if a heartbeat had), the client moves there, and a heartbeat confirms the server agrees.
   */
  async teleport(zone, x, z) {
    await this.clearModals();
    await this.V("loadZone", zone);
    await this.session.stack.dev("place", { char: this.char, x: OX[zone] + x, z, zone });
    await this.V("teleport", OX[zone] + x, z, zone);
    await this.V("beat");
    return until(async () => { const s = await this.state(); return s.zone === zone && Math.hypot(s.x - OX[zone] - x, s.z - z) < 3; }, { timeout: 15000 });
  }

  /** Walks (holding the forward key, re-aimed at every poll) to a world spot. Resolves to { ok, ms, x, z }. */
  async walkTo(x, z, { timeout = 60000, near = 0.9, sprint = false } = {}) {
    const t0 = Date.now();
    const kb = this.page.keyboard;
    let ok = false, s;
    try {
      if (sprint) await kb.down("ShiftLeft");
      while (Date.now() - t0 < timeout) {
        s = await this.state();
        if (Math.hypot(s.x - x, s.z - z) < near) { ok = true; break; }
        await this.V("face", Math.atan2(x - s.x, z - s.z));
        await kb.down("KeyW");
        await sleep(120);
      }
    } finally {
      await kb.up("KeyW").catch(() => {});
      if (sprint) await kb.up("ShiftLeft").catch(() => {});
    }
    s = await this.state();
    return { ok, ms: Date.now() - t0, x: s.x, z: s.z };
  }

  /** One real swing at the nearest living foe of `kind` (or the foe with `key`): step beside it, aim, swing. Resolves to the foe as it was, or null. */
  async attack(kind, { heavy = false, key = null } = {}) {
    const s = await this.state();
    let t;
    if (key) t = (await this.V("zoneMobs", s.zone)).find((m) => m.key === key && m.alive);
    else t = (await this.V("zoneMobs", s.zone)).filter((m) => m.k === kind && m.alive).sort((a, b) => Math.hypot(a.x - s.x, a.z - s.z) - Math.hypot(b.x - s.x, b.z - s.z))[0];
    if (!t) return null;
    if (Math.hypot(t.x - s.x, t.z - s.z) > 1.6) await this.V("teleport", t.x, t.z - 1.3, s.zone);
    await this.V("aim", t.x, t.z);
    await this.V("swing", heavy);
    return t;
  }
  /** Raises the guard for a moment at the right time is the game's parry; this presses block down and up. */
  async parry() { await this.V("press", "blockDown"); await sleep(150); await this.V("press", "blockUp"); }
  /** Takes a blow big enough to fall. */
  async down() {
    await this.V("god", false);
    // a blow can be shrugged off (the moment after standing up is invulnerable): keep at it until the fall is seen
    return until(async () => { if ((await this.net()).dead) return true; await this.V("takeBlow", 9999, "test"); return (await this.net()).dead; }, { timeout: 12000, every: 250 });
  }
  /** Stands by a fallen friend and uses the game's own interaction. */
  async revive(target) {
    const t = await target.state();
    await this.V("teleport", t.x + 0.8, t.z, t.zone);
    await this.frames(3);
    await this.V("interact");
  }
  /**
   * Cuts this client's network until reconnect(): every realm call fails and nothing passes on its sockets in
   * either direction, with no close (a dead line, not a goodbye). `close: true` closes the sockets instead,
   * which the relay treats as leaving at once.
   */
  async disconnect({ close = false } = {}) {
    this.offline = true;
    if (!close) return;
    for (const { ws, server } of [...this.sockets]) { try { ws.close(); } catch {} try { server.close(); } catch {} }
    this.sockets.clear();
  }
  async reconnect() {
    this.offline = false;
    for (const ws of this.hung.splice(0)) { try { ws.close(); } catch {} }
  }
  /** After a fall: the game's own "wake" press, then wait to be standing again. */
  async wake() {
    await this.V("press", "wake");
    return until(async () => { const s = await this.state(); return s.mode === "play" && !(await this.net()).dead; }, { timeout: 20000 });
  }
  /** One foe as this client shows it. */
  async mob(zone, key) { return (await this.V("zoneMobs", zone)).find((m) => m.key === key) ?? null; }
  /** Closes the tab (the context and its device key stay, so reopen() is the same player). */
  async closeTab() { await this.page.close({ runBeforeUnload: false }); this.sockets.clear(); if (this.lastSnapZone) { this.runnerLog.push({ t: Date.now(), zone: this.lastSnapZone, on: false }); this.lastSnapZone = null; } }
  async reopen() { await this.newPage(); return this.enter(); }
  async close() { await this.ctx?.close().catch(() => {}); }

  /** counters for the report */
  summary() {
    return { name: this.name, msgs: { ...this.msgs }, rpcFailures: this.rpcFails.slice(), runnerChanges: this.runnerLog.slice(), consoleErrors: this.errors.slice(), blockedRequests: this.blocked.length };
  }
}

/** `newPlayer(name)`: a context, a device key and a character, in a world (made, joined by code, or refused). */
export async function newPlayer(session, name, opts = {}) {
  const p = await new Player(session, name).open();
  session.players.push(p);
  p.entered = await p.enter(opts.code ? { code: opts.code, gate: opts.gate } : { create: true });
  return p;
}
