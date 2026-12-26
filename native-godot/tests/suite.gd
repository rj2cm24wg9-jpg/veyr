class_name Suite
extends Node
## A file of checks: extend this, name the file tests/<area>/test_<what>.gd, and every `test_` method in it runs in order.
## tests/run.sh runs each file in its own process beside the rest. One by hand:
##   godot --headless --fixed-fps 60 --path native-godot res://tests/one_suite.tscn -- tests/core/test_systems.gd [test_name...]

var SAVES := "user://test_saves_%d" % OS.get_process_id()

var _checks := 0
var _failed: Array[String] = []
var _now := ""


## Runs every test in this file (or only those named) and says how it went.
func run(only: PackedStringArray) -> bool:
	Main.saving = false
	Engine.max_fps = 0 # as fast as this machine goes
	SaveGame.folder = SAVES
	Settings.file = SAVES + "_settings.json" # never the player's own, nor another run's
	Settings.read()
	await get_tree().process_frame
	for m: Dictionary in get_script().get_script_method_list():
		if not str(m.name).begins_with("test_") or not (only.is_empty() or only.has(m.name)):
			continue
		_now = m.name
		var bad := _failed.size()
		var had := _checks
		_clear_saves()
		await call(m.name)
		Pad.release_all()
		if _checks == had:
			_failed.append(_now + ": checked nothing")
		print("%s %s (%d)" % ["ok  " if _failed.size() == bad else "FAIL", _now, _checks - had])
	_clear_saves()
	DirAccess.remove_absolute(SAVES)
	Settings.write()
	DirAccess.remove_absolute(Settings.file)
	if _checks == 0:
		_failed.append("no test ran")
	for f in _failed:
		print("  ", f)
	print("RESULT %s: %d checks, %d failed" % ["PASS" if _failed.is_empty() else "FAIL", _checks, _failed.size()])
	return _failed.is_empty()


func check(ok: bool, what: String) -> void:
	_checks += 1
	if not ok:
		_failed.append("%s: %s" % [_now, what])


func same(got: Variant, want: Variant, what: String) -> void:
	check(got == want, "%s: got %s, want %s" % [what, got, want])


func near(got: float, want: float, give: float, what: String) -> void:
	check(absf(got - want) <= give, "%s: got %.3f, want %.3f within %.3f" % [what, got, want, give])


func frames(n: int) -> void:
	for i in n:
		await get_tree().physics_frame


## A controller button, by Godot's name for it. tap() presses and lets go.
func press(button: JoyButton, down: bool) -> void:
	var e := InputEventJoypadButton.new()
	e.button_index = button
	e.pressed = down
	e.pressure = 1.0 if down else 0.0
	Input.parse_input_event(e)


func tap(button: JoyButton, wait := 3) -> void:
	press(button, true)
	await frames(wait)
	press(button, false)
	await frames(wait)


## A stick or a trigger, -1 to 1.
func axis(a: JoyAxis, value: float) -> void:
	var e := InputEventJoypadMotion.new()
	e.axis = a
	e.axis_value = value
	Input.parse_input_event(e)


## The whole game, with the hero standing in Hearthfen.
func start() -> Main:
	var m := (load("res://scenes/main.tscn") as PackedScene).instantiate() as Main
	add_child(m)
	m.systems.weather.turn("clear") # the sky is given, like the hour: a test that wants rain asks for it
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
