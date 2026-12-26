extends Suite
## What the tests with a controller that comes and goes share. It is told in the order a console tells it
## (xbox-native/engine/platform/uwp/joypad_uwp.cpp): a controller that goes is forgotten without a word, and one that comes
## back sends everything it holds as new presses, before anybody hears that it is there.

const BUTTONS_ := [JOY_BUTTON_A, JOY_BUTTON_B, JOY_BUTTON_X, JOY_BUTTON_Y, JOY_BUTTON_BACK, JOY_BUTTON_START, JOY_BUTTON_LEFT_STICK,
	JOY_BUTTON_RIGHT_STICK, JOY_BUTTON_LEFT_SHOULDER, JOY_BUTTON_RIGHT_SHOULDER, JOY_BUTTON_DPAD_UP, JOY_BUTTON_DPAD_DOWN, JOY_BUTTON_DPAD_LEFT, JOY_BUTTON_DPAD_RIGHT]
const LT := JOY_AXIS_TRIGGER_LEFT
const RT := JOY_AXIS_TRIGGER_RIGHT
## Longer than the moment in which whatever is down counts as held since before.
const LATER := 30
## What stands for each kind of button: how it is pressed, and what it does in play.
const KINDS := [["A", JOY_BUTTON_A, -1, "lock"], ["B", JOY_BUTTON_B, -1, "dodge"], ["LT", -1, LT, "block"], ["RT", -1, RT, "attack"]]

var _said: Array[String] = []
var _m: Main


func _hear(a: String, down: bool) -> void:
	_said.append(a + (" down" if down else " up"))


## What was told since the last look.
func said() -> Array[String]:
	var out := _said.duplicate()
	_said.clear()
	return out


func on(id: int, b: JoyButton, down: bool) -> void:
	var e := InputEventJoypadButton.new()
	e.device = id
	e.button_index = b
	e.pressed = down
	e.pressure = 1.0 if down else 0.0
	Input.parse_input_event(e)


func pull(id: int, a: JoyAxis, v: float) -> void:
	var e := InputEventJoypadMotion.new()
	e.device = id
	e.axis = a
	e.axis_value = v
	Input.parse_input_event(e)


## One of KINDS, down or up.
func hold(id: int, kind: Array, down: bool) -> void:
	if kind[1] >= 0:
		on(id, kind[1], down)
	else:
		pull(id, kind[2], 1.0 if down else 0.0)


## The controller goes. The engine forgets what it held and sends nothing about it.
func went(id: int) -> void:
	var root := get_tree().root
	Input.flush_buffered_events()
	root.gui_disable_input = true # nobody hears this
	for b: JoyButton in BUTTONS_:
		if Input.is_joy_button_pressed(id, b):
			on(id, b, false)
	for a in 6:
		if Input.get_joy_axis(id, a) != 0.0:
			pull(id, a, 0.0)
	Input.flush_buffered_events()
	root.gui_disable_input = false
	Pad._on_connection(id, false)


## The controller is there again. `held` is told first, as new presses; the word that it is there comes after.
func back(id: int, held := Callable()) -> void:
	if held.is_valid():
		held.call()
	Input.flush_buffered_events()
	Pad._on_connection.call_deferred(id, true)


## The console's menu opens over the game, or closes. `seen`: whether the game still sees the buttons under it. If not,
## everything reads as let go while it is open, and as pressed again when it closes.
func guide(open: bool) -> void:
	get_tree().notification(MainLoop.NOTIFICATION_APPLICATION_FOCUS_OUT if open else MainLoop.NOTIFICATION_APPLICATION_FOCUS_IN)


## Everything as if this were the first controller ever, all let go, and heard from here on.
func fresh() -> void:
	for id in 3:
		for b: JoyButton in BUTTONS_:
			if Input.is_joy_button_pressed(id, b):
				on(id, b, false)
		for a in 6:
			if Input.get_joy_axis(id, a) != 0.0:
				pull(id, a, 0.0)
	await frames(LATER)
	Pad.menu = false
	Pad.missing = false
	Pad._device = -1
	if not Pad.action.is_connected(_hear):
		Pad.action.connect(_hear)
	said()


func done() -> void:
	await fresh()
	Pad.action.disconnect(_hear)


## The whole game, played with a controller that nobody has touched yet.
func begin() -> void:
	_m = await start()
	await fresh()


func end() -> void:
	await done()
	await stop(_m)


func lit() -> Button:
	return get_viewport().gui_get_focus_owner() as Button


## How often the light moves on in so many frames.
func moves(n: int) -> int:
	var count := 0
	var at := lit()
	for i in n:
		await frames(1)
		if lit() != at:
			at = lit()
			count += 1
	return count


## The way with the D-pad to a row, or to a letter of the board, by what is lit after each press.
func reach(words: String) -> bool:
	var ways := {JOY_BUTTON_DPAD_UP: "focus_neighbor_top", JOY_BUTTON_DPAD_DOWN: "focus_neighbor_bottom", JOY_BUTTON_DPAD_LEFT: "focus_neighbor_left", JOY_BUTTON_DPAD_RIGHT: "focus_neighbor_right"}
	var from := lit()
	var seen := {from: []}
	var next: Array[Button] = [from]
	while from and not next.is_empty():
		var b: Button = next.pop_front()
		if b.text == words or words.length() > 1 and b.text.begins_with(words):
			for way: JoyButton in seen[b]:
				await tap(way, 2)
			check(lit() == b, "the D-pad arrives at " + words)
			return lit() == b
		for way: JoyButton in ways:
			var to := b.get_node_or_null(b.get(ways[way])) as Button
			if to and not seen.has(to):
				seen[to] = seen[b] + [way]
				next.append(to)
	check(false, "the D-pad can reach " + words)
	return false


## Out of reach for a while, and back with these held: none of it may act. Then they are let go.
func drops(held: Array) -> void:
	went(0)
	await frames(20)
	back(0, func() -> void:
		for b: Variant in held:
			if b is JoyButton:
				on(0, b, true)
			else:
				pull(0, b[0], b[1]))
	await frames(LATER)


func lets_go(held: Array) -> void:
	for b: Variant in held:
		if b is JoyButton:
			on(0, b, false)
		else:
			pull(0, b[0], 0.0)
	await frames(3)
	# lost inside a page, the first press says that somebody is there again, and does nothing else
	if Pad.missing:
		var at := lit()
		await tap(JOY_BUTTON_A)
		check(lit() == at and not Pad.missing, "A answers, and that is all")
	await frames(3)
