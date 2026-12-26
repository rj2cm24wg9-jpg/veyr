class_name FightSigns
extends Control
## Draws what FightReads knows: the amber star that closes on a foe about to strike, and the plaque under the fight.
## On the HUD and not in the world: it needs no shader of its own, and is as sharp far off as near.

const TITLE := 30
const AMBER := Color("ffa62e")
const TONE := {"open": Color("ffc265"), "won": Color("ffc265"), "mark": Hud.BRIGHT, "miss": Hud.BONE}

var stars: Array[Dictionary] = []:
	set(v):
		if v or stars: # nothing is drawn anew while nothing is there
			queue_redraw()
		stars = v
var camera: Camera3D
var over: Control ## what is said, X and the hotbar: the plaque stands on it, under the hero

var _plaque := PanelContainer.new()
var _title := Label.new()
var _bar := ColorRect.new()
var _left := ColorRect.new()
var _note := Label.new()


func _ready() -> void:
	mouse_filter = Control.MOUSE_FILTER_IGNORE
	set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	_plaque.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_plaque.visible = false
	var rows := VBoxContainer.new()
	rows.add_theme_constant_override("separation", 3)
	_plaque.add_child(rows)
	add_child(_plaque)
	for l: Label in [_title, _note]:
		l.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_title.add_theme_font_size_override("font_size", TITLE)
	_note.add_theme_font_size_override("font_size", HudLayout.TEXT)
	_bar.color = Color(AMBER, 0.18)
	_bar.custom_minimum_size = Vector2(210, 8)
	_left.color = AMBER
	_left.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	_bar.add_child(_left)
	rows.add_child(_title)
	rows.add_child(_bar)
	rows.add_child(_note)


func tell(line: Dictionary) -> void:
	if _plaque.visible == line.is_empty():
		_plaque.visible = not line.is_empty()
	if line.is_empty():
		return
	if _title.text != line.title or _note.text != line.note:
		_title.text = line.title
		_note.text = line.note
		_title.add_theme_color_override("font_color", TONE[line.tone])
		_plaque.add_theme_stylebox_override("panel", Hud._box(0.84, 1.0 if line.tone in ["open", "won"] else 0.35, 2 if line.tone in ["open", "won"] else 1, 18, 8))
	_note.visible = line.note != ""
	_bar.visible = line.fill >= 0.0
	_left.anchor_right = maxf(0.0, line.fill)
	_plaque.reset_size()
	_plaque.position = Vector2((size.x - _plaque.size.x) / 2.0, over.get_global_rect().position.y - HudLayout.GAP - _plaque.size.y)


func plaque() -> Rect2:
	return _plaque.get_global_rect() if _plaque.is_visible_in_tree() else Rect2()


func words() -> String:
	return _title.text if _plaque.visible else ""


func _draw() -> void:
	if camera == null:
		return
	var scale_ := size / get_viewport_rect().size
	for s in stars:
		var at: Vector3 = s.at
		if camera.is_position_behind(at):
			continue
		var spot := camera.unproject_position(at) * scale_
		var far := camera.global_position.distance_to(at)
		# about the same on the screen near and far
		var metre := (camera.unproject_position(at + camera.global_basis.x) * scale_).distance_to(spot) * clampf(far / 6.0, 0.3, 2.0)
		_star(spot, metre, s.closed)


## Four slivers, soot under amber: they turn as they come in and meet in a star half as big again.
func _star(at: Vector2, metre: float, closed: float) -> void:
	var whole := closed >= 1.0
	var grow := 1.5 if whole else 0.6 + 0.4 * closed
	var out := (0.17 + 0.5 * (1.0 - closed)) * (1.5 if whole else 1.0) * metre
	for layer: Array in FightReads.cue.LAYERS.parry:
		var long := float(layer[1]) * grow * metre / 2.0
		var wide := float(layer[2]) * grow * metre / 2.0
		for i in 4:
			var along := Vector2.from_angle(i * PI / 2 + PI / 4 * (1.0 - closed))
			var over := along.orthogonal()
			var mid := at + along * out
			draw_colored_polygon(PackedVector2Array([mid + along * long, mid + over * wide, mid - along * long, mid - over * wide]), Color(str(layer[0])))
