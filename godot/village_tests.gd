extends SceneTree

var checks := 0
var failures := 0

func check(ok: bool, name: String):
	checks += 1
	if not ok:
		failures += 1
		push_error(name)

func press(game, action: String, down := true):
	var e := InputEventAction.new()
	e.action = action
	e.pressed = down
	game._unhandled_input(e)

func _initialize():
	run.call_deferred()

func run():
	var game = load("res://hearthfen.tscn").instantiate()
	root.add_child(game)
	var v = game.village
	var ids := ["tanic","mara","penn","bramble","sera","corrin","child1","child2","v1","v2","v3","miners_wife"]
	check(v.actors.size() == ids.size() and v.lines.size() == ids.size(),"roster")
	var original = game.quarry.holes.duplicate()
	for id in ids:
		game.player.position = v.actors[id].position + Vector3(0,0,0.6)
		game._physics_process(0.01)
		check(game.hud.text.contains("Talk to "+v.CAST[id][0]),id+" prompt")
		for index in 2:
			press(game,"talk")
			game._physics_process(0.01)
			var entry = v.lines[id][index]
			check(v.speaker == id and game.hud.text.contains(entry.subtitle),entry.id)
			check(v.audio.position == v.actors[id].position + Vector3.UP*1.5 and v.audio.max_distance == entry.range,id+" spatial")
		var deadzone = game.controls.deadzone
		press(game,"less")
		check(v.line == 1 and game.controls.deadzone == deadzone,id+" repeat consumes D-pad")
		check(v.choices().repeat.id == v.lines[id][1].id and v.choices().greet.id == v.lines[id][0].id,id+" choices")
		var greeting = v.lines[id][0]
		var caption = greeting.name + " — " + greeting.subtitle
		v.apply_status({"caption":caption,"mic":"idle","audio":"caption-only"})
		check(v.line == 0 and v.subtitle == caption and v.clip_status == "Subtitles only",id+" greeting fallback")
		v.apply_status({"caption":"untrusted transcript","mic":"denied"})
		check(not v.consent and v.subtitle == caption,id+" denial preserves approved caption")
		press(game,"more")
		check(v.line == 1 and game.controls.deadzone == deadzone,id+" D-pad advances")
		press(game,"bag")
		check(not v.holding and not game.bag and v.reply.contains("unavailable"),"offline fallback")
		press(game,"bag",false)
		press(game,"dodge")
		check(v.speaker == "" and game.dash == 0,"close consumes B")
	game.player.position = Vector3(6,1,6)
	press(game,"talk")
	game.player.position = Vector3(8,1,9)
	game._physics_process(0.01)
	check(v.speaker == "" and not v.audio.playing,"range exit")
	press(game,"talk")
	check(v.speaker == "","no distant talk")
	v.apply_status({"caption":"Tanic — Good to see you up and about.","mic":"listening"})
	check(v.subtitle.is_empty() and not v.holding,"late reply ignored after range exit")
	check(original == game.quarry.holes,"no item writes")
	game.free()
	print(checks-failures,"/",checks," NPC checks passed")
	quit(1 if failures else 0)
