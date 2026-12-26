class_name SoundCaptions
extends CanvasLayer
## What is heard, in words, for whoever plays with the sound low or cannot hear it: only sounds that say something the
## eye may miss, and the side they come from. Follows the Subtitles setting and keeps to the edge of the television.
## They stand at the right, half way up, where the HUD has nothing.

## A sound -> its words, and the seconds of quiet before the same sound is news again (web: voice/sounds.ts).
const WORDS := {
	"shriek": ["A shriek", 8.0], "growl": ["A growl", 6.0], "howl": ["A howl", 10.0], "roar": ["A roar", 10.0],
	"screech": ["A thin screech", 10.0], "chitter": ["Something chitters", 10.0], "gurgle": ["A wet gurgle", 10.0],
	"wail": ["A wail", 10.0], "draw": ["A bowstring, drawn back", 3.0], "box": ["A music box", 40.0], "bell": ["A bell", 6.0],
	"thunder": ["Thunder", 20.0], "wolf": ["A wolf, far off", 60.0], "owl": ["An owl, far off", 90.0], "crow": ["Crows, far off", 90.0],
}
## What means danger. Anything else makes way for these, never the other way round (web: audio/cues.ts).
const WARNINGS: Array[String] = ["growl", "howl", "shriek", "screech", "chitter", "gurgle", "roar", "wail", "draw"]
const SHOWN := 3.2
const FADE := 0.5
const MOST := 3
## 27 lines high on a 1080-line picture; the plan asks for 26.
const SIZE := 18


class Row:
	var plate: PanelContainer
	var label: Label
	var left := 0.0
	var warns := false


var _rows: Array[Row] = []
var _told: Dictionary[String, float] = {}
var _clock := 0.0
var _edge := MarginContainer.new()
var _stack := VBoxContainer.new()


func _ready() -> void:
	process_mode = Node.PROCESS_MODE_ALWAYS
	_edge.set_anchors_preset(Control.PRESET_FULL_RECT)
	_edge.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(_edge)
	_stack.alignment = BoxContainer.ALIGNMENT_CENTER
	_stack.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_stack.add_theme_constant_override("separation", 6)
	_edge.add_child(_stack)
	var plate := StyleBoxFlat.new()
	plate.bg_color = Color(Hud.INK, 0.72)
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
		r.label = Label.new()
		r.label.add_theme_font_size_override("font_size", SIZE)
		r.label.add_theme_color_override("font_color", Hud.BONE)
		r.plate.add_child(r.label)
		_stack.add_child(r.plate)
		_rows.append(r)
	_edges()
	get_viewport().size_changed.connect(_edges)
	Settings.changed.connect(func(id: String) -> void:
		if id in ["safe_area", "hud_scale"]:
			_edges()
		elif id == "subtitles" and not Settings.value(id):
			for r in _rows:
				r.left = 0.0)
	Sound.heard.connect(_on_heard)


## What is on the screen now, from the top.
func shown() -> Array[String]:
	var out: Array[String] = []
	for r in _rows:
		if r.left > 0.0:
			out.append(r.label.text)
	return out


func _edges() -> void:
	var size: Vector2 = HudLayout.measure(get_viewport().get_visible_rect().size, Settings.part("safe_area")).edge
	for side: String in ["left", "right", "top", "bottom"]:
		_edge.add_theme_constant_override("margin_" + side, int(size.x if side in ["left", "right"] else size.y))


func _process(dt: float) -> void:
	_clock += dt
	visible = not Pad.menu
	for r in _rows:
		r.left = maxf(0.0, r.left - dt)
		r.plate.visible = r.left > 0.0
		r.plate.modulate.a = clampf(r.left / FADE, 0.0, 1.0)


func _on_heard(cue: StringName, at: Variant) -> void:
	if not Settings.value("subtitles"):
		return
	var kind := String(cue)
	if kind.begins_with("box_"):
		kind = "box"
	elif kind.begins_with("bell_") or kind == "second_bell":
		kind = "bell"
	if not WORDS.has(kind) or _clock - _told.get(kind, -1000.0) < float(WORDS[kind][1]):
		return
	_told[kind] = _clock
	var warns := WARNINGS.has(kind)
	var row := _makes_way()
	if row.left > 0.0 and row.warns and not warns:
		return
	row.warns = warns
	row.label.text = str(WORDS[kind][0]) + (side(at) if at is Vector3 else "")
	row.left = SHOWN


## A free row, else the oldest that is no warning, else the oldest.
func _makes_way() -> Row:
	var row := _rows[0]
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
		return ", behind you"
	return ", to the right" if turn > 0.0 else ", to the left"
