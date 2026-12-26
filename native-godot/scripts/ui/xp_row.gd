class_name XpRow
extends VBoxContainer
## The level, the crowns, and how far it is to the next level: always in sight, as in the live game (web/src/ui/xpLabel.ts, App.tsx vm-xp-row).
## It counts from the level reached and not from nothing. From nine tenths on it glows gold; at the last level it says MAX.

const FILL := Color("d9cbb0")
const NEAR := 0.9
const BEAT := 2.4 ## seconds from glow to glow

var progress: Progress

var _level := Label.new()
var _count := Label.new()
var _purse := Crowns.new()
var _bar := ProgressBar.new()
## Another look is another plate: the one that is drawn never changes its colour.
var _far := _plate(FILL)
var _close := _plate(Ui.GOLD)
var _near := false
var _age := 0.0


## What is gathered since the last level and what the next one asks for: x of y. No next level: y is 0.
static func span(p: Progress) -> Vector2i:
	var l := p.level()
	if l >= GameData.level_xp.size():
		return Vector2i.ZERO
	var low := int(GameData.level_xp[l - 1])
	return Vector2i(p.xp - low, int(GameData.level_xp[l]) - low)


static func counted(p: Progress) -> String:
	var s := span(p)
	return "%d / %d XP" % [s.x, s.y] if s.y else "MAX"


static func _plate(color: Color) -> StyleBox:
	var b := StyleBoxFlat.new()
	b.bg_color = color
	b.set_corner_radius_all(3)
	return Plate.of(b)


func _ready() -> void:
	mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_theme_constant_override("separation", 3)
	var words := HFlowContainer.new() # the largest text needs two lines
	words.add_theme_constant_override("h_separation", 8)
	words.add_theme_constant_override("v_separation", 0)
	for l: Label in [_level, _count]:
		l.add_theme_font_size_override("font_size", HudLayout.TEXT)
		l.add_theme_constant_override("line_spacing", -2)
		l.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_count.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT
	for c: Control in [_level, _purse, _count]:
		words.add_child(c)
	add_child(words)
	var back := StyleBoxFlat.new()
	back.bg_color = Color(Ui.SOOT, 0.8)
	back.set_corner_radius_all(4)
	back.set_expand_margin_all(3)
	_bar.show_percentage = false
	_bar.custom_minimum_size.y = 8
	_bar.add_theme_stylebox_override("fill", _far)
	_bar.add_theme_stylebox_override("background", back)
	add_child(_bar)
	progress.changed.connect(tell)
	tell()


func tell() -> void:
	var s := span(progress)
	_level.text = "Level %d" % progress.level()
	_count.text = counted(progress)
	_purse.tell(progress.crowns)
	_bar.max_value = maxi(1, s.y)
	_bar.value = s.x if s.y else 1
	_near = s.y > 0 and s.x >= s.y * NEAR
	_bar.add_theme_stylebox_override("fill", _close if _near else _far)
	_level.add_theme_color_override("font_color", Ui.GOLD if _near else Ui.BONE)
	_age = 0.0
	_bar.self_modulate = Color.WHITE
	set_process(_near)


func _process(dt: float) -> void:
	_age += dt
	_bar.self_modulate = Color.WHITE.lerp(Color(1.3, 1.25, 1.1), 0.5 - 0.5 * cos(_age * TAU / BEAT))
