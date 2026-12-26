extends Node
## Stands under the game's own first scene, which is started here as the console starts it: from the command line, and not
## put into a tree that is running already, as every other test does. What listens to the game must be there then too.
##   godot --headless --fixed-fps 60 --path native-godot res://tests/heard/village_start.tscn   (or deep_start.tscn)

var _checks := 0
var _failed: Array[String] = []
var _heard: Dictionary[StringName, int] = {}


func _init() -> void:
	Main.saving = false


func _ready() -> void:
	Engine.max_fps = 0
	Sound.heard.connect(func(cue: StringName, _at: Variant) -> void:
		_heard[cue] = _heard.get(cue, 0) + 1)
	await _frames(30)
	var m: Main = get_parent()
	check(get_tree().current_scene == m, "this is the scene the game was started with")
	check(_under(m, VillageSound) == 1, "one listener for the place")
	check(_under(m, HeroSound) == int(m.player is Player), "and one for the deep's hero; the village's sounds by itself")
	var foes := get_tree().get_nodes_in_group("foes")
	check(foes.all(func(f: Node) -> bool: return _under(f, FoeSound) == 1), "each of the %d foes has its own" % foes.size())
	check(Sound.beds.live and Sound.theme != &"none", "the place has its air and its music: %s" % Sound.theme)
	Foes.clear()
	for f in foes: # so that nobody interrupts the walk
		f.queue_free()
	var began := Time.get_ticks_msec()
	while not m.player.is_on_floor() and Time.get_ticks_msec() - began < 60000: # in the deep other threads make the rock first
		await _frames(1)
	_heard.clear()
	for quarter in 4: # there may be a wall before us
		_stick(-1.0)
		await _frames(60)
		_stick(0.0)
		m.player.look(PI / 2.0 / Settings.part("look_speed"), 0.0)
	check(_heard.keys().any(func(c: StringName) -> bool: return c.begins_with("step_")), "the hero is heard to walk: %s" % [_heard.keys()])
	_heard.clear()
	m.show_screen("pause")
	await _frames(8)
	check(_heard.has(&"ui"), "a menu is heard to open")
	m.show_screen("")
	await _frames(4)
	for f in _failed:
		print("  ", f)
	print("RESULT %s: %d checks, %d failed" % ["PASS" if _failed.is_empty() else "FAIL", _checks, _failed.size()])
	get_tree().quit(0 if _failed.is_empty() else 1)


func check(ok: bool, what: String) -> void:
	_checks += 1
	if not ok:
		_failed.append(what)


func _under(n: Node, listener: GDScript) -> int:
	return n.get_children().reduce(func(sum: int, c: Node) -> int: return sum + int(is_instance_of(c, listener)) + _under(c, listener), 0)


func _frames(n: int) -> void:
	for i in n:
		await get_tree().process_frame


func _stick(to: float) -> void:
	var e := InputEventJoypadMotion.new()
	e.axis = JOY_AXIS_LEFT_Y
	e.axis_value = to
	Input.parse_input_event(e)
