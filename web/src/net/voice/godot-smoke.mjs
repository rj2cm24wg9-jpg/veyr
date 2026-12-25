// Build a disposable Godot web export. No game assets, room credentials or external services.
import { WebSocketServer } from "ws";
import { randomUUID } from "node:crypto";
import { privateRoom } from "./room-host.ts";
import { createServer } from "node:http";
import { readFile } from "node:fs";
import { chromium } from "playwright";
import { build } from "esbuild";
import { execFileSync } from "node:child_process";
import { readFileSync, copyFileSync, mkdirSync, mkdtempSync, writeFileSync, rmSync } from "node:fs";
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
  for (const file of ["VoiceShell.gd","VoicePanel.gd","VoiceRoom.gd"])
    copyFileSync(new URL(file, import.meta.url), join(game,file));
  const base = process.env.HEARTHFEN_REF || "a64c86f077d5a9068a212f031474c561147ebfc1";
  if (process.env.VOICE_HEARTHFEN_CHAT) copyFileSync(process.env.VOICE_HEARTHFEN_CHAT,join(game,"chat.gd"));
  else writeFileSync(join(game,"chat.gd"),execFileSync("git",["show",base+":godot/chat.gd"]));
  const write = (name, text) => writeFileSync(join(game, name), text);
  write("project.godot", `config_version=5
[application]
config/name="VoiceSmoke"
run/main_scene="res://Main.tscn"
[display]
window/size/viewport_width=1920
window/size/viewport_height=1080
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
var room = preload("res://VoiceRoom.gd").new()
var chat = preload("res://chat.gd").new()
var camera := Camera3D.new()
var secure = room.shell
var panel = room.panel
var showing := false
var elapsed := 0.0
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
    add_child(camera)
    room.process_priority = -1
    add_child(room)
    var window = JavaScriptBridge.get_interface("window")
    var probe = Shell.new()
    var bad = probe.start("bad id",true)
    JavaScriptBridge.eval("window.savedBridge = window.VeyrVoice; window.VeyrVoice = {protocolVersion: 0}",true)
    var old = probe.start("test",true)
    var old_failure = probe.failure
    JavaScriptBridge.eval("window.VeyrVoice = null",true)
    var missing = probe.start("test",true)
    JavaScriptBridge.eval("window.VeyrVoice = window.savedBridge; delete window.savedBridge",true)
    window.bridgeFailures = JSON.stringify([bad,old,old_failure,missing,probe.failure])
    socket.connect_to_url("ws://" + str(window.location.host) + "/voice")
    if not a.start("a") or not b.start("b"):
        push_error("Missing voice bridge " + a.failure + " " + b.failure + " " + str(window.bridgeFailures) + " " + str(JavaScriptBridge.eval("typeof globalThis.VeyrVoice",true)))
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
    elapsed += _delta
    if received and a.link == null and elapsed > 0.08:
        elapsed = 0.0
        var window = JavaScriptBridge.get_interface("window")
        if not showing:
            room.set_process(true)
            if not chat.online:
                return
            showing = room.open()
            if not showing:
                return
        window.chatOnline = chat.online
        window.hasNotice = room._banner.visible and room._banner.text.contains("New party message")
        if window.reopen:
            window.reopen = false
            room.open()
        window.lineOffset = panel._ui.message.lines_skipped
        var command = window.fixturePad
        if command != null:
            window.fixturePad = null
            var press = InputEventJoypadButton.new()
            press.device = 3
            press.button_index = int(command) % 100
            press.pressed = int(command) < 100
            Input.parse_input_event(press)
        var focus = get_viewport().gui_get_focus_owner()
        window.fixtureState = JSON.stringify([str(focus.name) if focus else "",panel.visible,panel._ui.message.text,panel._ui.mic.text,panel._ui.text.text,panel._ui.block.text,panel._ui.talk.text,panel._channel,panel._ui.notice.text,panel._ui.mode.text,panel._ui.hint.text,panel._ui.join.disabled])
    if not received:
        socket.poll()
        if socket.get_ready_state() == WebSocketPeer.STATE_OPEN:
            if not authenticated:
                var window = JavaScriptBridge.get_interface("window")
                socket.send_text(str(window.fixtureTicket))
                authenticated = room.attach(socket,"player",camera,{"friend":"Rowan"},chat)
                # Inspect the first exchange directly before switching to the host pump.
                room.set_process(false)
            var batch = secure.pump(socket,Vector3.RIGHT)
            if not queued and secure.link.approve("friend",false,true):
                queued = secure.send_text("party","from Godot")
            if not batch.get("messages",[]).is_empty():
                received = true
                secure.link.approve("friend",false,false)
                print("VOICE_SOCKET=" + JSON.stringify(batch.messages))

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
  const page = await browser.newPage({viewport:{width:1920,height:1080}});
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
  const observer = [], requests = [];
  for (const cid of ["observer","blocked"]) hub.attach({cid}, raw => {
    if (JSON.parse(raw).k === "direct1") observer.push(raw);
  });
  const friend = hub.attach({cid:"friend"}, raw => {
    const message = JSON.parse(raw);
    if (message.k !== "direct1") return;
    assert.equal(message.from,"player");
    if (message.packet.k === "voice1") return;
    requests.push(message.packet.text);
    const text = requests.length === 1 ? "from host" : "On my way. Meet you by the bridge.";
    assert.ok(friend.receive(JSON.stringify({ ...message.packet, to:"player", text })));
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
  const [,firstResponse] = await Promise.all([ready, reply]);
  assert.deepEqual(await page.evaluate(()=>JSON.parse(window.bridgeFailures)),
    [false,false,"Chat bridge update needed",false,"Chat bridge unavailable"]);
  assert.deepEqual(JSON.parse(firstResponse.text().split("=")[1]),
    [{from:"friend",text:"from host",channel:"party",scope:"team"}]);
  assert.deepEqual(observer,[]);
  const done = page.waitForEvent("console", { predicate: m => m.text().startsWith("VOICE_DONE="), timeout: 20000 });
  await page.mouse.click(100, 100);
  const result = await done;
  assert.deepEqual(pad, [true, true, false, false]);
  assert.deepEqual(routes, [false, true, "party", "party only", true, 0, true]);
  assert.deepEqual(text, ["off", [{ from: "a", text: "Hello from Godot" }]]);
  assert.deepEqual(JSON.parse(result.text().split("=")[1]), ["mute", "ptt", false, true, true, "hello", true]);
  await page.waitForFunction(() => window.fixtureState && window.chatOnline);
  const state = () => page.evaluate(() => JSON.parse(window.fixtureState));
  const capture = async name => {
    await page.waitForTimeout(350);
    if (process.env.VOICE_SHOTS) await page.screenshot({ path: join(process.env.VOICE_SHOTS,name+".png") });
  };
  const padEdge = async code => {
    await page.evaluate(c => {window.fixturePad = c;},code);
    await page.waitForFunction(() => window.fixturePad === null);
  };
  const tap = async code => { await padEdge(code); await padEdge(code+100); };
  await capture("nearby");
  assert.equal((await state())[0],"nearby");
  await tap(14);
  assert.equal((await state())[0],"party");
  await tap(0);
  await capture("party");

  assert.equal((await state())[7],"party");
  const move = async (code,key) => {
    await tap(code);
    assert.equal((await state())[0],key);
  };
  await move(12,"text"); // Talk and player selector disabled before joining.
  assert.equal((await state())[4],"Allow text");
  await tap(0);
  assert.equal((await state())[4],"Mute text");
  await move(14,"ready");
  await move(14,"coming");
  await tap(0);
  await page.waitForFunction(() => JSON.parse(window.fixtureState)[2] === "On my way. Meet you by the bridge.");
  assert.deepEqual(requests,["from Godot","On my way"]);
  await capture("reply");
  await move(13,"ready");
  await move(13,"text");
  await tap(0);
  assert.equal((await state())[4],"Unmute text");
  assert.equal((await state())[2],"Text muted for this player.");
  await move(12,"block");
  await tap(0);
  assert.equal((await state())[5],"Unblock player");
  await capture("blocked");
  await tap(0);
  await move(11,"text");
  assert.equal((await state())[4],"Allow text");
  await tap(0);
  assert.equal((await state())[4],"Mute text");
  await move(11,"join");
  await tap(0);
  await page.waitForFunction(() => JSON.parse(window.fixtureState)[3] === "Mic muted");
  await move(12,"voice");
  await tap(0);
  await move(11,"join");
  await move(14,"talk");
  await padEdge(0);
  await page.waitForFunction(() => JSON.parse(window.fixtureState)[6] === "Waiting");
  await capture("ptt");
  await padEdge(100);
  await page.waitForFunction(() => JSON.parse(window.fixtureState)[6] === "Hold to talk");
  await move(14,"mode");
  await tap(0);
  assert.equal((await state())[9],"Confirm");
  assert.equal((await state())[3],"Mic muted");
  await tap(0);
  assert.equal((await state())[3],"Open mic");
  await tap(0);
  assert.equal((await state())[3],"Mic muted");
  await move(13,"talk");
  await move(13,"join");
  await tap(0);
  assert.equal((await state())[3],"Mic off");
  if (process.env.VOICE_XBOX_BRIDGE) {
    // Execute the Xbox lane's actual pad script against a mock CoreWebView2 message port.
    await page.evaluate(() => {
      window.chrome.webview = new EventTarget();
      window.chrome.webview.postMessage = msg => { window.fixtureReady = msg; };
      window.micCalls = 0;
      navigator.mediaDevices.getUserMedia = () => { window.micCalls++; throw Error("Mic blocked"); };
    });
    await page.addScriptTag({content:readFileSync(process.env.VOICE_XBOX_BRIDGE,"utf8")
      .replace("%SHELL%","test").replace("%MODEL%","Xbox Series X")});
    assert.deepEqual(await page.evaluate(()=>window.fixtureReady),{t:"ready",v:1});
    await page.waitForFunction(()=>JSON.parse(window.fixtureState)[11] === true);
    const buttons = async b => {
      await page.evaluate(b => window.chrome.webview.dispatchEvent(new MessageEvent("message",
        {data:{t:"pad",v:1,i:0,on:true,b,l:0,r:0,lx:0,ly:0,rx:0,ry:0}})),b);
      await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))));
    };
    await buttons(0);
    await buttons(64);
    await buttons(0);
    assert.equal((await state())[0],"nearby");
    await buttons(128);
    await buttons(0);
    assert.equal((await state())[0],"mode");
    await buttons(4);
    await buttons(0);
    await page.waitForFunction(()=>JSON.parse(window.fixtureState)[3] === "Listening only", null, {timeout:7000});
    await capture("xbox-listening");
    assert.equal(await page.evaluate(()=>window.micCalls),0);
    await buttons(256);
    await buttons(0);
    assert.equal((await state())[0],"join");
    await buttons(4);
    await buttons(0);
    await page.waitForFunction(()=>JSON.parse(window.fixtureState)[3] === "Xbox mic blocked");
    await capture("xbox-text");
    console.log("WebView2 pad script, no capture, listen and leave passed");
  }
  await tap(1);
  assert.equal((await state())[1],false);
  const long = "Meet me near the quarry. ".repeat(9);
  assert.ok(friend.receive(JSON.stringify({ k:"chat2",channel:"party",scope:"team",to:"player",seq:10,text:long })));
  await page.waitForFunction(()=>window.hasNotice);
  await capture("notification");
  await page.evaluate(()=>{window.reopen=true;});
  await page.waitForFunction(()=>JSON.parse(window.fixtureState)[1]);
  assert.equal((await state())[2],long);
  await tap(2);
  assert.equal(await page.evaluate(()=>window.lineOffset),3);
  await capture("message-page");
  await tap(1);
  assert.equal(await page.evaluate(()=>window.hasNotice),false);
  for (const socket of sockets.clients) socket.close();
  await page.waitForFunction(() => window.chatOnline === false);
  assert.deepEqual(observer,[]);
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
