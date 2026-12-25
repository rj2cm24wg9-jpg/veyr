// Build a disposable Godot web export. No game assets, room credentials or external services.
import { WebSocketServer } from "ws";
import { randomUUID } from "node:crypto";
import { privateRoom } from "./room-host.ts";
import { createServer } from "node:http";
import { readFile } from "node:fs";
import { chromium } from "playwright";
import { build } from "esbuild";
import { execFileSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { join, resolve } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";

const template = process.env.GODOT_WEB_TEMPLATE;
assert.ok(template, "Set GODOT_WEB_TEMPLATE to the matching web_nothreads_release.zip");
const dir = mkdtempSync(join(tmpdir(), "voice-web-"));
const game = join(dir, "game");
const out = join(dir, "out");
let browser, server, sockets, refresh;
try {
  mkdirSync(game);
  mkdirSync(out);
  copyFileSync(new URL("VoiceShell.gd", import.meta.url), join(game, "VoiceShell.gd"));
  const write = (name, text) => writeFileSync(join(game, name), text);
  write("project.godot", `config_version=5
[application]
config/name="VoiceSmoke"
run/main_scene="res://Main.tscn"
[rendering]
renderer/rendering_method="gl_compatibility"
`);
  write("export_presets.cfg", `[preset.0]
name="Web"
platform="Web"
runnable=true
export_filter="all_resources"
include_filter=""
exclude_filter=""
[preset.0.options]
custom_template/release=${JSON.stringify(resolve(template))}
variant/thread_support=false
html/head_include="<script src='voice.js'></script>"
`);
  write("Main.tscn", `[gd_scene load_steps=2 format=3]
[ext_resource type="Script" path="res://Main.gd" id="1"]
[node name="Main" type="Node"]
script = ExtResource("1")
`);
  write("Main.gd", `extends Node
const Shell = preload("res://VoiceShell.gd")
var a = Shell.new()
var b = Shell.new()
var secure = Shell.new()
var socket := WebSocketPeer.new()
var authenticated := false
var queued := false
var received := false
var listener = {"x":0,"y":1,"z":2,"zone":"over","rightX":1,"rightZ":0}

func tick(client, other):
    var peer = listener.duplicate()
    peer.cid = other
    return client.tick(listener, [peer], true, {"id":"team","members":["a","b"]})

func _ready():
    var window = JavaScriptBridge.get_interface("window")
    socket.connect_to_url("ws://" + str(window.location.host) + "/voice")
    if not a.start("a") or not b.start("b"):
        push_error("Missing voice bridge")
        return
    var first = tick(a,"b")
    tick(b,"a")
    b.link.approve("a",false,true)
    a.link.say("Hello from Godot")
    var packet = tick(a,"b").events[0]
    b.incoming("a",packet)
    b.incoming("a",packet)
    var lines = tick(b,"a").messages
    a.link.approve("b",false,true)
    b.send_text("party","party only")
    var party = tick(b,"a").direct[0]
    var broadcast = a.incoming("b",party)
    var accepted = a.direct("b",party)
    var team = tick(a,"b").messages[0]
    var c = Shell.new()
    c.start("c")
    var peer = listener.duplicate()
    peer.cid = "a"
    c.tick(listener,[peer],true)
    c.send_text("proximity","near")
    var near = c.tick(listener,[peer],true).direct[0]
    tick(a,"c")
    a.link.approve("c",false,true)
    var local = a.direct("c",near)
    a.mute_text("c",true)
    var remaining = tick(a,"c").messages.size()
    a.block_peer("c",true)
    var denied = not a.link.approve("c",true,true)
    c.stop()
    print("VOICE_ROUTES=" + JSON.stringify([broadcast,accepted,team.channel,team.text,local,remaining,denied]))
    print("VOICE_TEXT=" + JSON.stringify([first.state.status,lines]))

func _input(event):
    if event is InputEventMouseButton and event.pressed and a.link != null:
        a.link.join()
        b.link.join()

func _process(_delta):
    if not received:
        socket.poll()
        if socket.get_ready_state() == WebSocketPeer.STATE_OPEN:
            if not authenticated:
                var window = JavaScriptBridge.get_interface("window")
                socket.send_text(str(window.fixtureTicket))
                authenticated = secure.start("player",true)
            var batch = secure.pump(socket,Vector3.RIGHT)
            if not queued and secure.link.approve("friend",false,true):
                queued = secure.send_text("party","from Godot")
            if not batch.get("messages",[]).is_empty():
                received = true
                print("VOICE_SOCKET=" + JSON.stringify(batch.messages))
                secure.stop()
                socket.close()
    if a.link == null:
        return
    var state = tick(a,"b").state
    var other = tick(b,"a").state
    if state.status == "ready" and other.status == "ready":
        a.link.approve("b",true,true)
        b.link.approve("a",true,true)
        var invitation = tick(b,"a").direct[0]
        var accepted = not a.incoming("b",invitation) and a.direct("b",invitation)
        a.link.mode("ptt")
        a.pad_ptt(2,true)
        var active = tick(a,"b").state
        Input.joy_connection_changed.emit(1,false)
        var other_pad = tick(a,"b").state.pttHeld
        Input.joy_connection_changed.emit(2,false)
        var released = tick(a,"b").state.pttHeld
        Input.joy_connection_changed.emit(2,true)
        var reconnected = tick(a,"b").state.pttHeld
        print("VOICE_PAD=" + JSON.stringify([active.pttHeld,other_pad,released,reconnected]))
        a.stop()
        b.stop()
        print("VOICE_DONE=" + JSON.stringify([state.mode,active.mode,active.transmitting,a.link == null,b.link == null,invitation.op,accepted]))
`);
  await build({ entryPoints: [fileURLToPath(new URL("bridge.ts", import.meta.url))],
    bundle: true, format: "iife", globalName: "VeyrVoice", target: "es2022", outfile: join(out,"voice.js") });
  const run = (...args) => execFileSync("godot", ["--headless", "--path", game, ...args],
    { env: { ...process.env, HOME: dir }, timeout: 60000 });
  run("--import");
  run("--export-release", "Web", join(out, "index.html"));
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH,
    args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream", "--enable-unsafe-swiftshader"] });
  const page = await browser.newPage();
  const errors = [];
  let text, routes, pad;
  page.on("pageerror", e => errors.push(e.message));
  page.on("console", m => {
    if (m.text().startsWith("VOICE_PAD=")) pad = JSON.parse(m.text().split("=")[1]);
    if (m.text().startsWith("VOICE_ROUTES=")) routes = JSON.parse(m.text().split("=")[1]);
    if (m.text().startsWith("VOICE_TEXT=")) text = JSON.parse(m.text().split("=")[1]);
    if (m.type() === "error") console.error(m.text().slice(0, 240));
  });
  // Worklet fetches need a real origin, outside Playwright route interception.
  const mime = { js: "text/javascript", html: "text/html", wasm: "application/wasm", png: "image/png" };
  server = createServer((req, res) => {
    const name = new URL(req.url, "http://localhost").pathname.slice(1);
    if (!/^(?:index|voice)[.][a-z.]+$/.test(name)) return res.writeHead(404).end();
    readFile(join(out, name), (error, data) => {
      if (error) return res.writeHead(404).end();
      res.writeHead(200, { "Content-Type": mime[name.split(".").pop()] ?? "application/octet-stream" }).end(data);
    });
  });
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  // Single-use test fixture, delivered only to this Playwright page. No real credentials.
  let ticket = randomUUID();
  await page.addInitScript(value => { window.fixtureTicket = value; }, ticket);
  const hub = privateRoom("fixture", {
    resolve: h => ({ cid:h.cid, world:"fixture", party:h.cid === "observer" ? "other" : "team", expires:Infinity,
      positionAt:Date.now()-100, position:{x:0,y:0,z:0,zone:h.cid} }),
    permitted: (a,b) => a.cid !== "blocked" && b.cid !== "blocked",
  });
  const observer = [];
  for (const cid of ["observer","blocked"]) hub.attach({cid}, raw => {
    if (JSON.parse(raw).k === "direct1") observer.push(raw);
  });
  const friend = hub.attach({cid:"friend"}, raw => {
    const message = JSON.parse(raw);
    if (message.k !== "direct1") return;
    assert.equal(message.from,"player");
    assert.equal(message.packet.text,"from Godot");
    assert.ok(friend.receive(JSON.stringify({ ...message.packet, to:"player", text:"from host" })));
  });
  sockets = new WebSocketServer({ server, path:"/voice", maxPayload:65536 });
  sockets.on("connection", socket => {
    socket.once("message", data => {
      if (!ticket || data.toString() !== ticket) { socket.close(); return; }
      ticket = null;
      const player = hub.attach({cid:"player"}, raw => socket.send(raw));
      socket.on("message", msg => player.receive(msg.toString()));
      socket.on("close", player.close);
      hub.refresh();
    });
  });
  refresh = setInterval(()=>hub.refresh(),200);
  const reply = page.waitForEvent("console", { predicate: m => m.text().startsWith("VOICE_SOCKET=") });
  const ready = page.waitForEvent("console", { predicate: m => m.text().startsWith("VOICE_TEXT=") });
  await page.goto("http://127.0.0.1:" + server.address().port + "/index.html");
  await ready;
  assert.deepEqual(JSON.parse((await reply).text().split("=")[1]),
    [{from:"friend",text:"from host",channel:"party",scope:"team"}]);
  assert.deepEqual(observer,[]);
  const done = page.waitForEvent("console", { predicate: m => m.text().startsWith("VOICE_DONE="), timeout: 20000 });
  await page.mouse.click(100, 100);
  const result = await done;
  assert.deepEqual(pad, [true, true, false, false]);
  assert.deepEqual(routes, [false, true, "party", "party only", true, 0, true]);
  assert.deepEqual(text, ["off", [{ from: "a", text: "Hello from Godot" }]]);
  assert.deepEqual(JSON.parse(result.text().split("=")[1]), ["mute", "ptt", false, true, true, "hello", true]);
  assert.deepEqual(errors, []);
  console.log(browser.version(), "Godot WASM private socket round trip, observer isolation, text, duplicate suppression, voice invitation, fake mic, PTT and disposal passed");
} finally {
  clearInterval(refresh);
  for (const socket of sockets?.clients ?? []) socket.terminate();
  sockets?.close();
  server?.close();
  await browser?.close();
  rmSync(dir, { recursive: true, force: true });
}
