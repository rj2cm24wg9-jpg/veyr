extends Node
## Autoload. Names every action once and binds it to the controller and the keyboard. The controller layout is the
## shipping game's (web/src/input/pad.ts), LB layer included: LB + a button is a second action, and LB alone acts when it
## is let go, unless it was used with another button. The player's own layout and stick settings come from Settings.
##
## One press goes to one place. While `mode` is "play" presses come out as `action`; in a menu, as `menu`; in build mode,
## as `build`. A release always comes out of the place its press went to, so nothing sticks and nothing fires twice.

signal action(name: String, down: bool)
## accept, back, use, other, up, down, left, right, section_next, section_previous, page_next, page_previous, extra, pause
signal menu(name: String, down: bool)
## place, leave, remove, rotate, next, previous, nearer, farther
signal build(name: String, down: bool)
## "pad" or "keys": which one the player touched last, so prompts show the right buttons
signal method_changed(method: String)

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
## Kept down rather than tapped, so they cannot live on LB or in its layer.
const HELD: Array[String] = ["attack", "block", "sprint"]
const MENU := {0: "accept", 1: "back", 2: "use", 3: "other", 4: "section_previous", 5: "section_next", 6: "page_previous", 7: "page_next", 8: "extra", 9: "pause", 12: "up", 13: "down", 14: "left", 15: "right"}
const BUILD := {0: "place", 7: "place", 1: "leave", 2: "remove", 3: "rotate", 5: "next", 4: "previous", 14: "previous", 15: "next", 12: "farther", 13: "nearer"}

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
	"craft": [KEY_C], "gear": [KEY_P], "earth": [KEY_U],
}
const MENU_KEYS := {
	"accept": [KEY_ENTER, KEY_SPACE], "back": [KEY_ESCAPE, KEY_BACKSPACE], "use": [KEY_X], "other": [KEY_Y], "up": [KEY_UP, KEY_W], "down": [KEY_DOWN, KEY_S],
	"left": [KEY_LEFT, KEY_A], "right": [KEY_RIGHT, KEY_D], "section_previous": [KEY_Q], "section_next": [KEY_E], "page_previous": [KEY_Z], "page_next": [KEY_C],
}
const BUILD_KEYS := {"place": [KEY_E, KEY_J], "leave": [KEY_B, KEY_ESCAPE], "remove": [KEY_X], "rotate": [KEY_R], "next": [KEY_BRACKETRIGHT], "previous": [KEY_BRACKETLEFT], "farther": [KEY_PAGEUP], "nearer": [KEY_PAGEDOWN]}

## "play", "menu" or "build". Changing it lets go of everything held.
var mode := "play":
	set(m):
		if m != mode:
			release_all()
			mode = m
var method := "pad"
## true while the weapon ring is up: the right stick points at a place on it instead of turning the view
var look_taken := false
## the controller in use, or -1
var device := -1

var _by_code: Dictionary = {}
var _live: Dictionary = {} ## code -> [signal name, action]
var _keys_live: Dictionary = {}
var _held: Dictionary = {}
var _shift := false
var _chord := false
var _shift_time := 0.0
var _repeat := 0.0
var _way := ""


func _ready() -> void:
	process_mode = Node.PROCESS_MODE_ALWAYS
	read_layout()
	for a: String in STICKS:
		_add(a, 0.0)
		var e := InputEventJoypadMotion.new()
		e.device = -1
		e.axis = STICKS[a][0]
		e.axis_value = STICKS[a][1]
		InputMap.action_add_event(a, e)
	for a: String in ["move_forward", "move_back", "move_left", "move_right"]:
		for k: Key in KEYS[a]:
			var e := InputEventKey.new()
			e.physical_keycode = k
			InputMap.action_add_event(a, e)
	Settings.changed.connect(func(key: String) -> void:
		if key == "pad":
			read_layout())
	for id in Input.get_connected_joypads():
		device = id
	Input.joy_connection_changed.connect(func(id: int, connected: bool) -> void:
		if connected:
			device = id
		elif id == device:
			release_all()
			var left := Input.get_connected_joypads()
			device = left[0] if not left.is_empty() else -1
			if left.is_empty() and mode == "play":
				Events.screen_wanted.emit("pause", {"why": "controller"}))


func read_layout() -> void:
	_by_code.clear()
	for a: String in GameData.pad:
		_by_code[code_of(a)] = a


func code_of(a: String) -> int:
	return int(Settings.map("pad").get(a, GameData.pad[a].code))


## Puts an action on a button; whatever was there takes the old place. "" when done, else why not.
func rebind(a: String, code: int) -> String:
	var old := code_of(a)
	if code == old:
		return ""
	if code == SHIFT + LB or code % SHIFT >= NAMES.size():
		return "That button cannot be used."
	var other: String = _by_code.get(code, "")
	if a in HELD and (code == LB or code >= SHIFT):
		return "%s is held down, so it cannot share LB." % GameData.pad[a].label
	if other in HELD and (old == LB or old >= SHIFT):
		return "%s is held down, so it cannot move to %s." % [GameData.pad[other].label, name_of(old)]
	var next := Settings.map("pad").duplicate()
	next[a] = code
	if other:
		next[other] = old
	for k: String in next.keys():
		if int(next[k]) == int(GameData.pad[k].code):
			next.erase(k)
	Settings.put("pad", next)
	return ""


# ------------------------------------------------------------------ sticks

## Left stick or WASD: x right, y forward. A round dead zone, then a smooth climb to 1 at the rim.
func move() -> Vector2:
	var v := _stick(Input.get_vector("move_left", "move_right", "move_back", "move_forward", 0.0), Settings.num("dead_left"))
	return v if mode != "menu" else Vector2.ZERO


## Right stick: x right, y up, eased so small leans aim finely, with the player's speed and inversion in it already.
## Multiply by a turning rate and by dt.
func look(aiming := false) -> Vector2:
	if mode == "menu" or look_taken:
		return Vector2.ZERO
	var v := _stick(Input.get_vector("look_left", "look_right", "look_down", "look_up", 0.0), Settings.num("dead_right"))
	v = Vector2(v.x * (0.35 + 0.65 * absf(v.x)), v.y * (0.35 + 0.65 * absf(v.y)))
	v *= Settings.num("aim" if aiming else "look") / 100.0
	return Vector2(-v.x if Settings.on("invert_x") else v.x, -v.y if Settings.on("invert_y") else v.y)


static func _stick(v: Vector2, dead: float) -> Vector2:
	var m := v.length()
	var d := dead / 100.0
	return Vector2.ZERO if m <= d else v / m * minf(1.0, (m - d) / (1.0 - d))


## A shake of the controller, 0 to 1 each. Off, or weaker, by the player's setting.
func rumble(strong: float, weak: float, seconds: float) -> void:
	var k := Settings.num("vibration") / 100.0
	if device >= 0 and k > 0.0 and method == "pad":
		Input.start_joy_vibration(device, clampf(weak * k, 0, 1), clampf(strong * k, 0, 1), seconds)


# ------------------------------------------------------------------ buttons

func held(a: String) -> bool:
	return _held.get(a, false)


## One controller button going down or up, by its W3C number. Tests drive this directly.
func button(code: int, down: bool) -> void:
	if down:
		_use("pad")
	if mode != "play":
		_flat(code, down)
		return
	if code == LB:
		if down:
			_shift = true
			_chord = false
			_shift_time = 0.0
		elif _shift:
			_shift = false
			if not _chord and _shift_time < TAP_SECONDS and _by_code.has(LB):
				send(_by_code[LB], true)
				send(_by_code[LB], false)
		return
	if down:
		var layered: String = _by_code.get(SHIFT + code, "") if _shift else ""
		if layered:
			_chord = true
		var a: String = layered if layered else _by_code.get(code, "")
		if a:
			_live[code] = [&"action", a]
			send(a, true)
	else:
		_let_go(code)


## An action starting or ending, from any device.
func send(a: String, down: bool) -> void:
	_held[a] = down
	action.emit(a, down)


## A menu opening, a lost controller or a lost window must not leave a trigger stuck down.
func release_all() -> void:
	_shift = false
	_way = ""
	for code: Variant in _live.keys():
		_let_go(code)
	_keys_live.clear()
	for a: String in _held.keys():
		if _held[a]:
			send(a, false)


# ------------------------------------------------------------------ words

func label(a: String) -> String:
	if method == "keys" and KEYS.has(a):
		return OS.get_keycode_string(KEYS[a][0])
	return name_of(code_of(a)) if GameData.pad.has(a) else ""


static func name_of(code: int) -> String:
	return ("LB + " if code >= SHIFT else "") + str(NAMES[code % SHIFT])


## The button codes to draw for an action in play, or for a menu or build word: [4, 2] is LB then X.
func codes_for(a: String, where := "play") -> Array[int]:
	var out: Array[int] = []
	if where == "play":
		if GameData.pad.has(a):
			var c := code_of(a)
			if c >= SHIFT:
				out.append(LB)
			out.append(c % SHIFT)
		return out
	var table: Dictionary = MENU if where == "menu" else BUILD
	for c: int in table:
		if table[c] == a:
			out.append(c)
			break
	return out


# ------------------------------------------------------------------ from the devices

func _unhandled_input(e: InputEvent) -> void:
	if e is InputEventJoypadButton:
		for code: int in BUTTONS:
			if BUTTONS[code] == e.button_index:
				device = e.device
				button(code, e.pressed)
	elif e is InputEventJoypadMotion:
		for code: int in TRIGGERS:
			if TRIGGERS[code] == e.axis:
				var was := _keys_live.has(code)
				if e.axis_value > (0.25 if was else 0.35) != was:
					if was:
						_keys_live.erase(code)
					else:
						_keys_live[code] = true
						device = e.device
					button(code, not was)
		if absf(e.axis_value) > 0.5:
			_use("pad")
	elif e is InputEventKey and not e.echo:
		_key(e.physical_keycode, e.pressed)


func _key(k: Key, down: bool) -> void:
	var table: Dictionary = KEYS if mode == "play" else (MENU_KEYS if mode == "menu" else BUILD_KEYS)
	if not down:
		_let_go("key%d" % k)
		return
	_use("keys")
	for a: String in table:
		if STICKS.has(a) or not table[a].has(k):
			continue
		var sig: StringName = &"action" if mode == "play" else (&"menu" if mode == "menu" else &"build")
		_live["key%d" % k] = [sig, a]
		_out(sig, a, true)
		return


func _process(dt: float) -> void:
	if _shift:
		_shift_time += dt
	# the left stick walks a menu too, and repeats while it is held over; so does the D-pad
	if mode != "menu":
		return
	var v := Input.get_vector("move_left", "move_right", "move_forward", "move_back", 0.0)
	var way := ""
	if v.length() > 0.55:
		way = ("right" if v.x > 0 else "left") if absf(v.x) > absf(v.y) else ("down" if v.y > 0 else "up")
	for code: int in [12, 13, 14, 15]:
		if _live.has(code):
			way = MENU[code]
	if way != _way:
		_way = way
		_repeat = 0.38
		if way and not _live.values().any(func(l: Array) -> bool: return l[1] == way):
			menu.emit(way, true)
			menu.emit(way, false)
	elif way:
		_repeat -= dt
		if _repeat <= 0.0:
			_repeat = 0.11
			menu.emit(way, true)
			menu.emit(way, false)


func _flat(code: int, down: bool) -> void:
	if not down:
		_let_go(code)
		return
	var table: Dictionary = MENU if mode == "menu" else BUILD
	if table.has(code):
		var sig: StringName = &"menu" if mode == "menu" else &"build"
		_live[code] = [sig, table[code]]
		_out(sig, table[code], true)


func _let_go(code: Variant) -> void:
	if _live.has(code):
		var l: Array = _live[code]
		_live.erase(code)
		_out(l[0], l[1], false)


func _out(sig: StringName, a: String, down: bool) -> void:
	if sig == &"action":
		send(a, down)
	else:
		emit_signal(sig, a, down)


func _use(m: String) -> void:
	if m != method:
		method = m
		method_changed.emit(m)


func _add(a: String, dead: float) -> void:
	if not InputMap.has_action(a):
		InputMap.add_action(a, dead)


func _notification(what: int) -> void:
	if what == NOTIFICATION_APPLICATION_FOCUS_OUT:
		release_all()
