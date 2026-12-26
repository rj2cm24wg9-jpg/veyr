class_name SoundCaptions
extends CanvasLayer
## What is heard, in words, for whoever plays with the sound low or cannot hear it: only sounds that say something the
## eye may miss, and the side they come from. Shown when Captions is on All sounds; what is said aloud is written from Speech
## on. Keeps to the edge of the television.
## They stand at the right, half way up, where the HUD has nothing.

## A sound -> its words, and the seconds of quiet before the same sound is news again. The words stand in square brackets,
## as the design notes ask (Systems 7.6, Bosses); most are the web game's (audio/cues.ts).
const WORDS := {
	"shriek": ["a shriek", 8.0], "growl": ["growl", 0.5], "howl": ["a howl", 10.0], "roar": ["a roar", 10.0],
	"screech": ["a thin screech", 10.0], "chitter": ["something chitters", 10.0], "gurgle": ["a wet gurgle", 10.0],
	"wail": ["a wail", 10.0], "draw": ["a bowstring, drawn back", 0.5],
	"clack": ["brass key ticking", 1.0], "squeak": ["a squeak of springs", 1.0], "bell_660": ["a small bright bell", 6.0],
	"boe_breath": ["Boe breathes in", 3.0], "lift_answer": ["the lift answers", 6.0], "lift_creak": ["rock creaks above", 6.0],
	"box": ["music box winds", 40.0], "bell": ["a bell", 6.0], "second_bell": ["the second bell", 6.0],
	"knocks": ["knocks, from below", 6.0], "picks": ["picks at work, far below", 10.0],
	"parry": ["steel rings", 2.0], "block": ["a blow is blocked", 4.0],
	"spent_wood": ["timber falls", 4.0], "spent_fibre": ["stems tear free", 4.0], "spent_rock": ["rock breaks loose", 4.0],
	"quest": ["a quest chime", 3.0], "reward": ["a reward chime", 3.0],
	"thunder": ["thunder", 20.0], "wolf": ["a wolf, far off", 60.0], "owl": ["an owl, far off", 90.0], "crow": ["crows, far off", 90.0],
}
## What means danger. Anything else makes way for these, never the other way round (web: audio/cues.ts).
const WARNINGS: Array[String] = ["growl", "howl", "shriek", "screech", "chitter", "gurgle", "roar", "wail", "draw", "clack", "boe_breath", "lift_creak"]
## A thud or a pick so far under the ears comes from below the hill: the three knocks, and the miners after the bell.
const BELOW := 3.0
const FAR_BELOW := 5.5
## Rows end this far down the picture: under it stand speech and the hotbar, which grow with the text.
const LOWEST := 0.56
const SHOWN := 3.2
const FADE := 0.5
const MOST := 3


class Row:
	var plate: PanelContainer
	var label: Label
	var left := 0.0
	var warns := false
	var kind := ""


var _rows: Array[Row] = []
var _told: Dictionary[String, float] = {}
var _clock := 0.0
static var _widest := 0.0
var _edge := MarginContainer.new()
var _stack := VBoxContainer.new()


func _ready() -> void:
	process_mode = Node.PROCESS_MODE_ALWAYS
	_edge.set_anchors_preset(Control.PRESET_FULL_RECT)
	_edge.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_edge.theme = Ui.theme()
	add_child(_edge)
	_stack.alignment = BoxContainer.ALIGNMENT_END
	_stack.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_stack.add_theme_constant_override("separation", 6)
	_edge.add_child(_stack)
	var plate := StyleBoxFlat.new()
	plate.bg_color = Color(Ui.SOOT, 0.72)
	plate.set_corner_radius_all(4)
	plate.content_margin_left = 12
	plate.content_margin_right = 12
	plate.content_margin_top = 4
	plate.content_margin_bottom = 4
	for i in MOST:
		var r := Row.new()
		r.plate = PanelContainer.new()
		r.plate.add_theme_stylebox_override("panel", plate)
		r.plate.size_flags_horizontal = Control.SIZE_SHRINK_END
		r.plate.mouse_filter = Control.MOUSE_FILTER_IGNORE
		r.plate.visible = false
		r.label = Ui.words("", HudLayout.TEXT)
		r.plate.add_child(r.label)
		_stack.add_child(r.plate)
		_rows.append(r)
	_edges()
	get_viewport().size_changed.connect(_edges)
	Settings.changed.connect(func(id: String) -> void:
		if id in ["safe_area", "hud_scale"]:
			_edges()
		elif id == "captions" and Settings.value(id) != "all":
			for r in _rows:
				r.left = 0.0)
	Sound.heard.connect(_on_heard)
	Sound.subtitle.connect(_on_said)


## How wide a row can be, for whatever stands beside them.
static func widest() -> float:
	if _widest == 0.0:
		for w: Array in WORDS.values():
			_widest = maxf(_widest, Ui.SANS.get_string_size("[%s, behind]" % w[0], HORIZONTAL_ALIGNMENT_LEFT, -1, HudLayout.TEXT).x + 24.0)
	return _widest


## Where the highest of them can begin on a picture `tall` high.
static func highest(tall: float) -> float:
	return tall * LOWEST - MOST * (Ui.SANS.get_height(HudLayout.TEXT) + 8.0) - (MOST - 1) * 6.0 - 4.0


## What is on the screen now, from the top.
func shown() -> Array[String]:
	var out: Array[String] = []
	for r in _rows:
		if r.left > 0.0:
			out.append(r.label.text)
	return out


func _edges() -> void:
	var view := get_viewport().get_visible_rect().size
	var size: Vector2 = HudLayout.measure(view, Settings.part("safe_area")).edge
	for side: String in ["left", "right", "top", "bottom"]:
		_edge.add_theme_constant_override("margin_" + side, int(size.x if side in ["left", "right"] else size.y))
	_edge.add_theme_constant_override("margin_bottom", int(view.y * (1.0 - LOWEST)))


func _process(dt: float) -> void:
	_clock += dt
	visible = not Pad.menu
	for r in _rows:
		r.left = maxf(0.0, r.left - dt)
		r.plate.visible = r.left > 0.0
		r.plate.modulate.a = clampf(r.left / FADE, 0.0, 1.0)


func _on_heard(cue: StringName, at: Variant) -> void:
	if Settings.value("captions") != "all":
		return
	var kind := kind_of(cue, at)
	if not WORDS.has(kind) or _clock - _told.get(kind, -1000.0) < float(WORDS[kind][1]):
		return
	_told[kind] = _clock
	var warns := WARNINGS.has(kind)
	var row := _makes_way(kind)
	if row.left > 0.0 and row.warns and not warns:
		return
	row.warns = warns
	row.kind = kind
	row.label.text = "[%s%s]" % [WORDS[kind][0], side(at) if at is Vector3 and kind not in ["knocks", "picks"] else ""]
	row.left = SHOWN


## A line that is spoken aloud, where the game writes what people say. A page of talk that is open is not covered.
func _on_said(speaker: String, words: String, seconds: float, _channel: String, _line: String) -> void:
	if Settings.value("captions") == "off":
		return
	for m: Main in get_tree().root.find_children("*", "Main", true, false):
		if m._lines.is_empty():
			m.hud.say(words, seconds, speaker)


## What a sound is, for WORDS: some have several recordings, and some mean something only from under the ground.
static func kind_of(cue: StringName, at: Variant) -> String:
	var kind := String(cue)
	if WORDS.has(kind):
		return kind
	if kind.begins_with("box_"):
		return "box"
	if kind.begins_with("bell_"):
		return "bell"
	if kind.begins_with("spent_"):
		return "spent_rock"
	if at is Vector3:
		var under := Sound.ear().y - (at as Vector3).y
		if kind == "thud" and under > BELOW:
			return "knocks" if under < FAR_BELOW else "picks"
		if kind.begins_with("gather_") and under > FAR_BELOW:
			return "picks"
	return kind


## The row that says the same already, else a free one, else the oldest that is no warning, else the oldest.
func _makes_way(kind: String) -> Row:
	var row := _rows[0]
	for r in _rows:
		if r.left > 0.0 and r.kind == kind:
			return r
	for r in _rows:
		if r.left <= 0.0:
			return r
		if (row.warns and not r.warns) or (row.warns == r.warns and r.left < row.left):
			row = r
	return row


## Where a place is from here, in words; nothing when it is in front.
static func side(at: Vector3) -> String:
	var to := Sound.ear().direction_to(at)
	var turn := Vector2(Sound.facing().x, Sound.facing().z).angle_to(Vector2(to.x, to.z))
	if absf(turn) < PI / 5.0:
		return ""
	if absf(turn) > PI * 0.78:
		return ", behind"
	return ", right" if turn > 0.0 else ", left"
