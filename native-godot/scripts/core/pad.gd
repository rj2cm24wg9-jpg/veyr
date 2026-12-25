extends Node
## Autoload. Names every action once and binds it to the controller and the keyboard. The controller layout is the
## shipping game's (web/src/input/pad.ts), LB layer included: LB + a button is a second action, and LB alone acts
## when it is let go, unless it was used with another button.

signal action(name: String, down: bool)

const SHIFT := 100
const LB := 4
const TAP_SECONDS := 0.45

## W3C button number (what the shared table uses) -> Godot button. LT (6) and RT (7) are axes.
const BUTTONS := {
	0: JOY_BUTTON_A, 1: JOY_BUTTON_B, 2: JOY_BUTTON_X, 3: JOY_BUTTON_Y,
	4: JOY_BUTTON_LEFT_SHOULDER, 5: JOY_BUTTON_RIGHT_SHOULDER,
	8: JOY_BUTTON_BACK, 9: JOY_BUTTON_START, 10: JOY_BUTTON_LEFT_STICK, 11: JOY_BUTTON_RIGHT_STICK,
	12: JOY_BUTTON_DPAD_UP, 13: JOY_BUTTON_DPAD_DOWN, 14: JOY_BUTTON_DPAD_LEFT, 15: JOY_BUTTON_DPAD_RIGHT,
}
const TRIGGERS := {6: JOY_AXIS_TRIGGER_LEFT, 7: JOY_AXIS_TRIGGER_RIGHT}
const NAMES := ["A", "B", "X", "Y", "LB", "RB", "LT", "RT", "View", "Menu", "L3", "R3", "D-pad up", "D-pad down", "D-pad left", "D-pad right"]

const STICKS := {
	"move_left": [JOY_AXIS_LEFT_X, -1.0], "move_right": [JOY_AXIS_LEFT_X, 1.0],
	"move_forward": [JOY_AXIS_LEFT_Y, -1.0], "move_back": [JOY_AXIS_LEFT_Y, 1.0],
	"look_left": [JOY_AXIS_RIGHT_X, -1.0], "look_right": [JOY_AXIS_RIGHT_X, 1.0],
	"look_up": [JOY_AXIS_RIGHT_Y, -1.0], "look_down": [JOY_AXIS_RIGHT_Y, 1.0],
}
## Keyboard, as web/src/game/bindings.ts has it where that game has the action.
const KEYS := {
	"move_forward": [KEY_W, KEY_UP], "move_back": [KEY_S, KEY_DOWN], "move_left": [KEY_A, KEY_LEFT], "move_right": [KEY_D, KEY_RIGHT],
	"sprint": [KEY_SHIFT], "attack": [KEY_J], "dodge": [KEY_SPACE, KEY_K], "block": [KEY_F], "ember": [KEY_Q], "heal": [KEY_H],
	"steed": [KEY_G], "lock": [KEY_T], "interact": [KEY_E], "bag": [KEY_I, KEY_TAB], "perspective": [KEY_V], "map": [KEY_M],
	"build": [KEY_B], "swap": [KEY_R], "journal": [KEY_L], "pause": [KEY_ESCAPE], "hotNext": [KEY_BRACKETRIGHT], "hotPrevious": [KEY_BRACKETLEFT],
}

var _by_code: Dictionary = {}
var _live: Dictionary = {}
var _keys_live: Dictionary = {}
var _held: Dictionary = {}
var _shift := false
var _chord := false
var _shift_time := 0.0
var _listener := Callable()


func _ready() -> void:
	process_mode = Node.PROCESS_MODE_ALWAYS
	_bind()
	Settings.changed.connect(func(id: String) -> void:
		if id == "buttons":
			_bind()
		elif id.begins_with("dead_"):
			_dead())
	for a: String in STICKS:
		_add(a, Settings.part("dead_left" if a.begins_with("move") else "dead_right"))
		var e := InputEventJoypadMotion.new()
		e.device = -1
		e.axis = STICKS[a][0]
		e.axis_value = STICKS[a][1]
		InputMap.action_add_event(a, e)
	for code: int in BUTTONS:
		_add(raw(code), 0.5)
		var b := InputEventJoypadButton.new()
		b.device = -1
		b.button_index = BUTTONS[code]
		InputMap.action_add_event(raw(code), b)
	for code: int in TRIGGERS:
		_add(raw(code), 0.35)
		var t := InputEventJoypadMotion.new()
		t.device = -1
		t.axis = TRIGGERS[code]
		t.axis_value = 1.0
		InputMap.action_add_event(raw(code), t)
	for a: String in KEYS:
		var name_: String = a if STICKS.has(a) else "key_" + a
		_add(name_, 0.5)
		for k: Key in KEYS[a]:
			var e := InputEventKey.new()
			e.physical_keycode = k
			InputMap.action_add_event(name_, e)
	Input.joy_connection_changed.connect(func(_id: int, connected: bool) -> void:
		if not connected:
			release_all())


func _process(dt: float) -> void:
	var codes: Array[int] = []
	codes.assign(BUTTONS.keys() + TRIGGERS.keys())
	for code in codes:
		if Input.is_action_just_pressed(raw(code)):
			button(code, true)
		if Input.is_action_just_released(raw(code)):
			button(code, false)
	for a: String in KEYS:
		if STICKS.has(a):
			continue
		if Input.is_action_just_pressed("key_" + a):
			_keys_live[a] = true
			send(a, true)
		elif Input.is_action_just_released("key_" + a) and _keys_live.erase(a):
			send(a, false)
	if _shift:
		_shift_time += dt


## One controller button going down or up, by its W3C number. Tests drive this directly.
func button(code: int, down: bool) -> void:
	if _listener.is_valid():
		if down:
			var tell := _listener
			_listener = Callable()
			tell.call(code)
		return
	if code == LB:
		if down:
			_shift = true
			_chord = false
			_shift_time = 0.0
		elif _shift:
			_shift = false
			if not _chord and _shift_time < TAP_SECONDS:
				send(_by_code[LB], true)
				send(_by_code[LB], false)
		return
	if down:
		var layered: String = _by_code.get(SHIFT + code, "") if _shift else ""
		if layered:
			_chord = true
		var a: String = layered if layered else _by_code.get(code, "")
		if a:
			_live[code] = a
			send(a, true)
	elif _live.has(code):
		var a: String = _live[code]
		_live.erase(code)
		send(a, false)


func held(a: String) -> bool:
	return _held.get(a, false)


## A menu opening, a lost controller or a lost window must not leave a trigger stuck down.
func release_all() -> void:
	_shift = false
	_live.clear()
	_keys_live.clear()
	for a: String in _held.keys():
		if _held[a]:
			send(a, false)


func label(a: String) -> String:
	if not GameData.pad.has(a):
		return ""
	var code := code_of(a)
	return ("LB + " if code >= SHIFT else "") + str(NAMES[code % SHIFT])


func code_of(a: String) -> int:
	return int(Settings.buttons.get(a, GameData.pad[a].code))


## The next button pressed goes to `tell` and does nothing else.
func listen(tell: Callable) -> void:
	release_all()
	_listener = tell


## Gives an action a button. Whatever had that button gets the old one, so nothing is ever without.
func give(a: String, code: int) -> bool:
	if code in [LB, 8, 9] or code >= SHIFT or not GameData.pad.has(a):
		return false
	var to := Settings.buttons.duplicate()
	var other: String = _by_code.get(code, "")
	if other and other != a:
		to[other] = code_of(a)
	to[a] = code
	Settings.set_buttons(to)
	return true


## The pad shakes: `low` is the heavy motor, `high` the light one, 0..1.
func rumble(low: float, high: float, seconds: float) -> void:
	var much := Settings.part("vibration")
	if much > 0.0:
		for id in Input.get_connected_joypads():
			Input.start_joy_vibration(id, high * much, low * much, seconds)


func _bind() -> void:
	release_all()
	_by_code.clear()
	for a: String in GameData.pad:
		_by_code[code_of(a)] = a


func _dead() -> void:
	for a: String in STICKS:
		InputMap.action_set_deadzone(a, Settings.part("dead_left" if a.begins_with("move") else "dead_right"))


static func raw(code: int) -> String:
	return "pad_%d" % code


## An action starting or ending, from any device.
func send(a: String, down: bool) -> void:
	_held[a] = down
	action.emit(a, down)


func _add(a: String, dead: float) -> void:
	if not InputMap.has_action(a):
		InputMap.add_action(a, dead)


func _notification(what: int) -> void:
	if what == NOTIFICATION_APPLICATION_FOCUS_OUT:
		release_all()
