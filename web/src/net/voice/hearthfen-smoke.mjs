// Check the proposed wiring in a disposable copy of the other lane. No writes to
// its branch, release files, application data or WebView2 permission settings.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const base = process.env.HEARTHFEN_REF || "a64c86f077d5a9068a212f031474c561147ebfc1";
const root = fileURLToPath(new URL("../../../../",import.meta.url));
const source = name => fileURLToPath(new URL(name,import.meta.url));
const tmp = mkdtempSync(join(tmpdir(),"hearthfen-voice-"));
const game = join(tmp,"godot");
try {
  const archive = execFileSync("git",["archive",base,"godot/*.gd","godot/*.tscn","godot/project.godot",
    "godot/village_lines.json","godot/release_web.py"],{cwd:root});
  execFileSync("tar",["-xf","-"],{cwd:tmp,input:archive});
  execFileSync("git",["apply","--unidiff-zero",source("hearthfen.patch")],{cwd:tmp});
  mkdirSync(join(game,"voice"));
  for (const file of ["VoiceRoom.gd","VoiceShell.gd","VoicePanel.gd"])
    copyFileSync(source(file),join(game,"voice",file));
  await build({entryPoints:[source("bridge.ts")],format:"iife",globalName:"VeyrVoice",bundle:true,
    target:"es2022",outfile:join(game,"build/proximity.js")});
  writeFileSync(join(game,"voice_check.gd"),`extends SceneTree
func _initialize():
    run.call_deferred()

func run():
    var scene = load("res://hearthfen.tscn").instantiate()
    root.add_child(scene)
    var display = load("res://display_state.gd")
    display.apply(root,0)
    assert(scene.comms == null)
    assert(not scene.attach_chat(WebSocketPeer.new(),"player",{}))
    assert(not scene.chat.online)
    assert(not scene.comms.shell.start("player",true))
    assert(scene.comms.shell.failure.contains("web export"))
    scene.paused = true
    var event := InputEventAction.new()
    event.pressed = true
    event.action = "bag"
    scene._unhandled_input(event)
    assert(scene.chatting and not scene.comms.panel.visible)
    assert(not scene.chat.send_text("no public fallback"))
    assert(scene.chat.feedback == "Chat offline")
    assert(Engine.max_fps == 30 and is_equal_approx(root.scaling_3d_scale,0.55))
    scene.interrupt("Controller disconnected")
    assert(scene.paused and not scene.chatting and not scene.chat.online)
    scene.queue_free()
    print("VOICE_SAFE startup, offline menu, failed attachment, Low and disconnect passed")
    quit()
`);
  function run(...args) {
    const output = execFileSync("godot",["--headless","--path",game,...args],
      {cwd:tmp,env:{...process.env,HOME:tmp,XDG_DATA_HOME:tmp},encoding:"utf8",timeout:30000});
    return output.trim().split("\n").at(-1);
  }
  run("--import");
  for (const name of ["chat_tests","loop_tests","menu_tests","voice_check"]) {
    const result = run("--script","res://"+name+".gd");
    console.log(name,result);
    assert.match(result,/passed/i);
  }
  if (process.env.GODOT_WEB_TEMPLATE) {
    execFileSync(process.execPath,["--experimental-strip-types",source("godot-smoke.mjs")],{
      env:{...process.env,VOICE_HEARTHFEN_CHAT:join(game,"chat.gd")},stdio:"inherit",
    });
  }
} finally {
  rmSync(tmp,{recursive:true,force:true});
}
