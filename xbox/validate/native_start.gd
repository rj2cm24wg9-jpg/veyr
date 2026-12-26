extends Node
## Watches a packaged Godot game that starts by itself, from its own first scene, as it does on a console. accept-native.mjs
## puts this in as one more autoload (override.cfg beside the game file) and gives the game a journey of the package before it.
## native_probe.gd adds the village to a tree that is already running. What only goes wrong at a real start cannot be seen
## there: 0.2.33.0 passed all of that and was silent, because its listeners came later than the village.

var _said := {}
var _peak := {}


func _ready() -> void:
	process_mode = Node.PROCESS_MODE_ALWAYS
	Engine.max_fps = 60
	_go.call_deferred()


func _process(_delta: float) -> void:
	for b in AudioServer.bus_count:
		var bus := AudioServer.get_bus_name(b)
		_peak[bus] = maxf(_peak.get(bus, -200.0), maxf(AudioServer.get_bus_peak_volume_left_db(b, 0), AudioServer.get_bus_peak_volume_right_db(b, 0)))


func _go() -> void:
	var main := func() -> Node: return get_tree().current_scene
	await _until(20, func() -> bool: return main.call() != null and main.call().get("player") != null)
	var m: Node = main.call()
	if m != null and m.get("player") != null:
		_said.scene = m.scene_file_path
		_said.xp = m.player.progress.to_data().get("xp")
		_peak.clear()
		await _until(15, func() -> bool: return _loudest(["Master"]) > -40.0)
		if _loudest(["Master"]) > -40.0: # one sound at the start is not yet a village
			_peak.clear()
			await _until(10, func() -> bool: return _loudest(["Music"]) > -60.0 and _loudest(["Ambience"]) > -60.0)
		_said.standing = _loudest(["Master"])
		_said.music = _loudest(["Music"])
		_said.air = _loudest(["Ambience"])
		_said.driver = ProjectSettings.get_setting("audio/driver/driver", "") # without a screen none is used, whatever the game wants
		await _walk(m)
		_press(JOY_BUTTON_START)
		await _until(5, func() -> bool: return get_tree().paused)
		_said.paused = get_tree().paused
		_press(JOY_BUTTON_START)
		await _until(5, func() -> bool: return not get_tree().paused)
		_said.resumed = not get_tree().paused
		_peak.clear()
		await _until(5, func() -> bool: return _loudest(["Master"]) > -60.0)
		_said.later = _loudest(["Master"])
		var story: Node = m.get("story")
		_said.people = story.people.size() if story else 0
		_said.foes = get_tree().get_nodes_in_group("foes").size()
	print("PROBE ", JSON.stringify(_said))
	get_tree().quit()


## With the left stick, as a player would; what is heard then beside music and wind are the steps.
func _walk(m: Node) -> void:
	var from: Vector3 = m.player.global_position
	var far := func() -> float: return from.distance_to(m.player.global_position)
	_peak.clear()
	for way: Vector2 in [Vector2.UP, Vector2.RIGHT, Vector2.DOWN]: # something may stand in the way
		_stick(way)
		await _until(3, func() -> bool: return far.call() > 6.0)
		if far.call() > 6.0:
			break
	_stick(Vector2.ZERO)
	_said.walked = snappedf(far.call(), 0.1)
	_said.steps = _loudest(_peak.keys().filter(func(bus: String) -> bool: return bus not in ["Master", "Music", "Ambience"]))


func _loudest(buses: Array) -> float:
	return snappedf(buses.reduce(func(loud: float, bus: String) -> float: return maxf(loud, _peak.get(bus, -200.0)), -200.0), 0.1)


func _until(seconds: float, there: Callable) -> void:
	var end := Time.get_ticks_msec() + int(seconds * 1000)
	while not there.call() and Time.get_ticks_msec() < end:
		await get_tree().process_frame


func _stick(way: Vector2) -> void:
	for axis: int in [JOY_AXIS_LEFT_X, JOY_AXIS_LEFT_Y]:
		var e := InputEventJoypadMotion.new()
		e.axis = axis
		e.axis_value = way.x if axis == JOY_AXIS_LEFT_X else way.y
		Input.parse_input_event(e)


func _press(button: JoyButton) -> void:
	for down: bool in [true, false]:
		var e := InputEventJoypadButton.new()
		e.button_index = button
		e.pressed = down
		Input.parse_input_event(e)
