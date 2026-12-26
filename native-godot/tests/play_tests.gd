extends Node
## What the tests that play the game share: a controller, a walk, a count of what held. A script beside a scene extends
## this and its test_ functions run in order. Exit code 0 only when every check held.

var SAVES := "user://test_play_%d" % OS.get_process_id()

var _checks := 0
var _failed: Array[String] = []
var _now := ""


func _ready() -> void:
	Main.saving = false
	Engine.max_fps = 0
	SaveGame.folder = SAVES
	Game.folder = SAVES
	Settings.file = SAVES + "_settings.json" # never the player's own, nor that of the tests beside this one
	Settings.reset("Interface")
	Settings.read()
	await get_tree().process_frame
	for m: Dictionary in get_script().get_script_method_list():
		if not str(m.name).begins_with("test_"):
			continue
		_now = m.name
		var bad := _failed.size()
		var had := _checks
		_clear_saves()
		await call(m.name)
		Main.saving = false
		Pad.release_all()
		if _checks == had:
			_failed.append(_now + ": checked nothing")
		print("%s %s (%d)" % ["ok  " if _failed.size() == bad else "FAIL", _now, _checks - had])
	_clear_saves()
	DirAccess.remove_absolute(SAVES)
	Settings.write()
	DirAccess.remove_absolute(Settings.file)
	for f in _failed:
		print("  ", f)
	print("RESULT %s: %d checks, %d failed" % ["PASS" if _failed.is_empty() else "FAIL", _checks, _failed.size()])
	get_tree().quit(0 if _failed.is_empty() else 1)


func check(ok: bool, what: String) -> void:
	_checks += 1
	if not ok:
		_failed.append("%s: %s" % [_now, what])


func same(got: Variant, want: Variant, what: String) -> void:
	check(got == want, "%s: got %s, want %s" % [what, got, want])


func frames(n: int) -> void:
	for i in n:
		await get_tree().physics_frame


func tap(button: JoyButton) -> void:
	for down: bool in [true, false]:
		var e := InputEventJoypadButton.new()
		e.button_index = button
		e.pressed = down
		Input.parse_input_event(e)
		await frames(3)


func axis(a: JoyAxis, value: float) -> void:
	var e := InputEventJoypadMotion.new()
	e.axis = a
	e.axis_value = value
	Input.parse_input_event(e)


func start() -> Main:
	var m := (load("res://scenes/main.tscn") as PackedScene).instantiate() as Main
	add_child(m)
	await frames(20)
	return m


func stop(m: Main) -> void:
	get_tree().paused = false
	m.queue_free()
	await frames(2)


func _clear_saves() -> void:
	var d := DirAccess.open(SAVES)
	if d:
		for f in d.get_files():
			d.remove(f)


## Pushes the left stick until the hero stands near a place, turning as a player would. False if it takes too long.
func walk(m: Main, to: Vector3, near := 1.9) -> bool:
	var p: VillageHero = m.player
	var ok := false
	var was := p.global_position
	var aside := 0.0
	axis(JOY_AXIS_LEFT_Y, -1.0)
	for i in 60 * 40:
		var way := (to - p.global_position) * Vector3(1, 0, 1)
		if way.length() < near:
			ok = true
			break
		if i % 10 == 9: # round whatever is in the way: less than half a walk was made
			aside = 0.9 if p.global_position.distance_to(was) < 0.35 else 0.0
			was = p.global_position
		p.face(way.rotated(Vector3.UP, aside))
		await get_tree().physics_frame
	axis(JOY_AXIS_LEFT_Y, 0.0)
	await frames(12)
	return ok


## Walks up to somebody, who may be walking too, until X would speak with them and not with a neighbour.
func meet(m: Main, id: String) -> bool:
	var who: Villager = m.story.people[id]
	_others_walk(m, id, true)
	for i in 12:
		# well within reach, or somebody walking on is out of it before the button is down
		if prompt(m) == "Talk · " + GameData.npc(id).name and m.player.global_position.distance_to(who.global_position) < Main.TALK_REACH - 0.3:
			_others_walk(m, id, false)
			return true
		if i == 0:
			await walk(m, who.global_position, 1.4)
			continue
		# a neighbour between them waits for the hero to move: step round to another side, as a player would
		await walk(m, who.global_position + Vector3(0, 0, 1.3).rotated(Vector3.UP, i * 2.1), 0.5)
		m.player.face((who.global_position - m.player.global_position) * Vector3(1, 0, 1))
		await frames(6)
	return false


## Stops everybody but one, or lets them go on: a child who runs up as X goes down would be spoken to instead.
func _others_walk(m: Main, id: String, on: bool) -> void:
	for v: Villager in m.story.people.values():
		if v.id != id:
			v.set_physics_process(on)


func prompt(m: Main) -> String:
	return m.hud._prompt.text if m.hud._prompt_row.visible else ""


func title(m: Main) -> String:
	return str(m.hud._card._shown.get("title", ""))


func hear_out(m: Main) -> int:
	var n := 0
	while not m._lines.is_empty() and n < 12:
		n += 1
		await tap(JOY_BUTTON_X)
	return n
