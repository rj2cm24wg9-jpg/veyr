extends Node
## Autoload. Names every action once and binds it to the controller and the keyboard. The controller layout is the
## shipping game's (web/src/input/pad.ts), LB layer included: LB + a button is a second action, and LB alone acts
## when it is let go, unless it was used with another button.

signal action(name: String, down: bool)
## The player picked up the controller, or went to the keyboard: prompts redraw.
signal device_changed
## The controller in use went away. `missing` stays true until one is back.
signal lost

const SHIFT := PadLayout.SHIFT
const LB := PadLayout.LB
const MENU := PadLayout.MENU
const TAP_SECONDS := 0.45
## Running ends when the stick leans less than this.
const LEAN := 0.3

## W3C button number (what the shared table uses) -> Godot button. LT (6) and RT (7) are axes.
const BUTTONS := {
	0: JOY_BUTTON_A, 1: JOY_BUTTON_B, 2: JOY_BUTTON_X, 3: JOY_BUTTON_Y,
	4: JOY_BUTTON_LEFT_SHOULDER, 5: JOY_BUTTON_RIGHT_SHOULDER,
	8: JOY_BUTTON_BACK, 9: JOY_BUTTON_START, 10: JOY_BUTTON_LEFT_STICK, 11: JOY_BUTTON_RIGHT_STICK,
	12: JOY_BUTTON_DPAD_UP, 13: JOY_BUTTON_DPAD_DOWN, 14: JOY_BUTTON_DPAD_LEFT, 15: JOY_BUTTON_DPAD_RIGHT,
}
const TRIGGERS := {6: JOY_AXIS_TRIGGER_LEFT, 7: JOY_AXIS_TRIGGER_RIGHT}
const NAMES := ["A", "B", "X", "Y", "LB", "RB", "LT", "RT", "View", "Menu", "L3", "R3", "D-pad up", "D-pad down", "D-pad left", "D-pad right"]

const OPENERS := ["bag", "journal", "map", "craft", "gear"]
const MOUSE := {"attack": "Left mouse", "block": "Right mouse"}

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
	"steed": [KEY_G], "lock": [KEY_T], "interact": [KEY_E], "bag": [KEY_I, KEY_TAB], "perspective": [KEY_V], "map": [KEY_M], "craft": [KEY_O],
	"build": [KEY_B], "swap": [KEY_R], "journal": [KEY_L], "pause": [KEY_ESCAPE], "talk": [KEY_ENTER], "hotNext": [KEY_BRACKETRIGHT], "hotPrevious": [KEY_BRACKETLEFT],
}

## A screen is open: the buttons mean what PadLayout.IN_MENU says, wherever the player has moved them.
var menu := false
## Buttons a page inside a screen asks for while it is open (the letter board takes X and Y): code -> name.
var also := {}
## The last thing touched was a controller. The first target is an Xbox, so that is what a new game assumes.
var using_pad := true
## True only while an action from a D-pad arrow is being told: the same press may also have moved the focus.
var from_arrow := false
## The controller that was in use is gone and none has taken its place.
var missing := false

var _codes: Dictionary = {}
var _by_code: Dictionary = {}
var _pulled: Dictionary = {}
var _live: Dictionary = {}
var _keys_live: Dictionary = {}
var _held: Dictionary = {}
## L3 was pressed to run, and the stick has not come back since.
var _running := false
var _shift := false
var _chord := false
var _shift_time := 0.0
var _listener := Callable()
## The controller last touched, or -1.
var _device := -1
## Action names, made once: the frame clock below asks for each of them every frame.
var _raw: Dictionary[int, StringName] = {}
var _keyed: Dictionary[String, StringName] = {}


func _ready() -> void:
	process_mode = Node.PROCESS_MODE_ALWAYS
	_bind()
	Settings.changed.connect(func(id: String) -> void:
		if id == "buttons":
			_bind()
		elif id.begins_with("dead_"):
			_dead()
		elif id == "swap_sticks":
			_sticks())
	for a: String in STICKS:
		_add(a, 0.15)
	_sticks()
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
	# the engine's own menu keys have no controller button for "choose"
	var choose := InputEventJoypadButton.new()
	choose.device = -1
	choose.button_index = JOY_BUTTON_A
	InputMap.action_add_event("ui_accept", choose)
	for code: int in BUTTONS.keys() + TRIGGERS.keys():
		_raw[code] = StringName(raw(code))
	for a: String in KEYS:
		# a stick's keys are read as the stick
		if not STICKS.has(a):
			_keyed[a] = StringName("key_" + a)
	Input.joy_connection_changed.connect(_on_connection)


func _process(dt: float) -> void:
	for code: int in BUTTONS:
		var it := _raw[code]
		if Input.is_action_just_pressed(it):
			button(code, true)
		if Input.is_action_just_released(it):
			button(code, false)
	var point := Settings.part("trigger_point")
	for code: int in TRIGGERS:
		var was: bool = _pulled.get(code, false)
		var now := PadLayout.pulled(was, Input.get_action_raw_strength(_raw[code]), point)
		if now != was:
			_pulled[code] = now
			button(code, now)
	for a: String in _keyed:
		# in a menu Space chooses, so it must not also be the dodge that goes back
		if menu and a == "dodge":
			continue
		if Input.is_action_just_pressed(_keyed[a]):
			_keys_live[a] = true
			send(a, true)
		elif Input.is_action_just_released(_keyed[a]) and _keys_live.erase(a):
			send(a, false)
	if _shift:
		_shift_time += dt
	if _running and Input.get_vector("move_left", "move_right", "move_forward", "move_back").length() < LEAN:
		_run(false)


## With two controllers on, only the one being played with counts: the other must not keep the game running alone.
func _on_connection(id: int, connected: bool) -> void:
	if connected:
		missing = false
		return
	release_all()
	if using_pad and not missing and (id == _device or Input.get_connected_joypads().is_empty()):
		_device = -1
		missing = true
		lost.emit()


## One controller button going down or up, by its W3C number. Tests drive this directly.
func button(code: int, down: bool) -> void:
	if _listener.is_valid():
		# LB alone is only an answer once it is let go: until then it may be the start of LB + a button
		if code == LB and down:
			_shift = true
		elif down or code == LB and _shift:
			var tell := _listener
			var with_lb := _shift and code != LB
			stop_listening()
			tell.call(SHIFT + code if with_lb else code)
		return
	if menu:
		if down:
			var said: String = also.get(code, PadLayout.IN_MENU.get(code, ""))
			# the button that opened a screen closes it, except A, which chooses
			if not said and code != PadLayout.A and _by_code.get(code, "") in OPENERS:
				said = _by_code[code]
			if said:
				from_arrow = code >= 12
				send(said, true)
				send(said, false)
				from_arrow = false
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
		if a == "sprint" and not Settings.value("hold_sprint"):
			_run(not _running)
		elif a:
			_live[code] = a
			send(a, true)
	elif _live.has(code):
		var a: String = _live[code]
		_live.erase(code)
		send(a, false)


func _run(on: bool) -> void:
	_running = on
	send("sprint", on)


func held(a: String) -> bool:
	return _held.get(a, false)


## A menu opening, a lost controller or a lost window must not leave a trigger stuck down.
func release_all() -> void:
	_shift = false
	_running = false
	_live.clear()
	_keys_live.clear()
	for a: String in _held.keys():
		if _held[a]:
			send(a, false)


func label(a: String) -> String:
	return named(code_of(a)) if GameData.pad.has(a) else ""


## What a button is called.
func named(code: int) -> String:
	return ("LB + " if code >= SHIFT else "") + str(NAMES[code % SHIFT])


func code_of(a: String) -> int:
	return int(_codes[a])


## The key for an action, or "" if the keyboard has none.
func key_label(a: String) -> String:
	if MOUSE.has(a):
		return MOUSE[a]
	return OS.get_keycode_string(KEYS[a][0]) if KEYS.has(a) else ""


## The camera stick after its dead zone and the player's curve.
func look_stick() -> Vector2:
	return PadLayout.bend(Input.get_vector("look_left", "look_right", "look_up", "look_down"), Settings.value("look_curve"))


## The next button pressed goes to `tell` and does nothing else. With LB held it is told as SHIFT + the button.
func listen(tell: Callable) -> void:
	release_all()
	_listener = tell


func stop_listening() -> void:
	_listener = Callable()
	_shift = false


## Gives an action a button. Whatever had that button gets the old one, so nothing is ever without.
func give(a: String, code: int) -> bool:
	var next := PadLayout.trade(GameData.pad, _codes, a, code)
	if next.is_empty():
		return false
	Settings.set_buttons(PadLayout.changes(GameData.pad, next))
	return true


## The same, and what to tell the player: what moved where, or why nothing did.
func move(a: String, code: int) -> String:
	var no := PadLayout.refusal(GameData.pad, _codes, a, code, named)
	if no:
		return no
	var other := PadLayout.on(_codes, code)
	give(a, code)
	var said := "%s is now %s." % [GameData.pad[a].label, named(code)]
	return said if other in ["", a] else "%s %s moved to %s." % [said, GameData.pad[other].label, label(other)]


## The pad shakes: `low` is the heavy motor, `high` the light one, 0..1.
func rumble(low: float, high: float, seconds: float) -> void:
	var much := Settings.part("vibration")
	if much > 0.0:
		for id in Input.get_connected_joypads():
			Input.start_joy_vibration(id, high * much, low * much, seconds)


func _bind() -> void:
	release_all()
	_codes = PadLayout.codes(GameData.pad, Settings.buttons)
	_by_code.clear()
	for a: String in _codes:
		_by_code[_codes[a]] = a


## Which stick moves and which looks. A dead zone belongs to the stick itself, so it stays with the thumb.
## The right stick up and down, for pages: what the player swaps for play changes nothing in menus.
func reading_on() -> float:
	return Input.get_axis("move_forward", "move_back") if Settings.value("swap_sticks") else Input.get_axis("look_up", "look_down")


func _sticks() -> void:
	for a: String in STICKS:
		for old in InputMap.action_get_events(a):
			if old is InputEventJoypadMotion:
				InputMap.action_erase_event(a, old)
		var e := InputEventJoypadMotion.new()
		e.device = -1
		e.axis = (int(STICKS[a][0]) + 2) % 4 if Settings.value("swap_sticks") else STICKS[a][0]
		e.axis_value = STICKS[a][1]
		InputMap.action_add_event(a, e)
	_dead()


func _dead() -> void:
	for a: String in STICKS:
		var left: bool = a.begins_with("move") != Settings.value("swap_sticks")
		InputMap.action_set_deadzone(a, Settings.part("dead_left" if left else "dead_right"))


func _input(e: InputEvent) -> void:
	var pad := using_pad
	if e is InputEventJoypadButton or e is InputEventJoypadMotion and absf(e.axis_value) > 0.5:
		_device = e.device
		missing = false
	elif missing and (e is InputEventKey or e is InputEventMouseButton):
		missing = false # they went on with the keyboard
	if e is InputEventJoypadButton or e is InputEventJoypadMotion and absf(e.axis_value) > 0.5:
		pad = true
	elif e is InputEventKey or e is InputEventMouseButton or e is InputEventMouseMotion and e.relative.length() > 3.0:
		pad = false
	if pad != using_pad:
		using_pad = pad
		device_changed.emit()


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
