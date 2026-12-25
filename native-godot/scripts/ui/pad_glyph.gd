class_name PadGlyph
extends Control
## A button as it looks on an Xbox controller, or the key when the keyboard is in use. It follows the player's own
## layout and changes the moment they pick up the other device.

const INK := Color("1c1720")
const BONE := Color("e8e0d0")
const EDGE := Color("8f8796")
## A, B, X, Y in the controller's colours, dimmed for dusk.
const FACE := [Color("8fae5c"), Color("c4574c"), Color("5d8fb8"), Color("d2a548")]
const SHORT := {4: "LB", 5: "RB", 6: "LT", 7: "RT", 10: "L3", 11: "R3"}
const HIGH := 30.0

var action_name := ""
## A button that means the same in every layout (menus), with its key. Used when there is no action.
var code := -1
var key := ""

var _parts: Array[int] = []
var _text := ""


static func of(action_: String) -> PadGlyph:
	var g := PadGlyph.new()
	g.action_name = action_
	return g


static func fixed(code_: int, key_: String) -> PadGlyph:
	var g := PadGlyph.new()
	g.code = code_
	g.key = key_
	return g


func _ready() -> void:
	mouse_filter = Control.MOUSE_FILTER_IGNORE
	size_flags_vertical = Control.SIZE_SHRINK_CENTER
	Pad.device_changed.connect(refresh)
	Settings.changed.connect(_on_setting)
	refresh()


func _on_setting(id: String) -> void:
	if id == "buttons":
		refresh()


## What it stands for, in words.
func words() -> String:
	return _text


func refresh() -> void:
	_parts.clear()
	var it := Pad.code_of(action_name) if action_name else code
	_text = Pad.key_label(action_name) if action_name else key
	# an action with no key still shows its button
	if Pad.using_pad or not _text:
		if it >= Pad.SHIFT:
			_parts.append(Pad.LB)
		_parts.append(it % Pad.SHIFT)
		_text = ("LB + " if it >= Pad.SHIFT else "") + str(Pad.NAMES[it % Pad.SHIFT])
	var wide := 0.0
	for p in _parts:
		wide += _width(p)
	if _parts.size() > 1:
		wide += 18.0
	if _parts.is_empty():
		wide = maxf(HIGH, _measure(_text, 15) + 16.0)
	custom_minimum_size = Vector2(wide, HIGH)
	queue_redraw()


func _width(p: int) -> float:
	return 42.0 if SHORT.has(p) and p < 10 else HIGH


func _measure(t: String, size_: int) -> float:
	return get_theme_default_font().get_string_size(t, HORIZONTAL_ALIGNMENT_LEFT, -1, size_).x


func _draw() -> void:
	if _parts.is_empty():
		_plate(Rect2(Vector2.ZERO, Vector2(custom_minimum_size.x, HIGH)), 4)
		_write(_text, Vector2(custom_minimum_size.x / 2.0, HIGH / 2.0), 15, BONE)
		return
	var x := 0.0
	for i in _parts.size():
		if i > 0:
			_write("+", Vector2(x + 9.0, HIGH / 2.0), 18, BONE)
			x += 18.0
		var w := _width(_parts[i])
		_one(_parts[i], Rect2(x, 0, w, HIGH))
		x += w


func _one(p: int, r: Rect2) -> void:
	var mid := r.get_center()
	if p < 4:
		draw_circle(mid, 14.5, FACE[p], true, -1.0, true)
		draw_circle(mid, 12.5, INK, true, -1.0, true)
		_write(Pad.NAMES[p], mid, 18, FACE[p])
	elif p in [6, 7]: # a trigger is taller at its outer side
		_plate(r.grow_individual(-1, -1, -1, -1), 11)
		_write(SHORT[p], mid, 15, BONE)
	elif p in [4, 5]: # a bumper is flat
		_plate(r.grow_individual(-1, -4, -1, -4), 6)
		_write(SHORT[p], mid, 15, BONE)
	elif p in [10, 11]:
		draw_circle(mid, 14.0, EDGE, true, -1.0, true)
		draw_circle(mid, 12.0, INK, true, -1.0, true)
		_write(SHORT[p], mid, 13, BONE)
	elif p >= 12:
		_cross(p, mid)
	else:
		draw_circle(mid, 13.5, EDGE, true, -1.0, true)
		draw_circle(mid, 12.0, INK, true, -1.0, true)
		if p == 9:
			for y: float in [-4.0, 0.0, 4.0]:
				draw_line(mid + Vector2(-6, y), mid + Vector2(6, y), BONE, 2.0)
		else:
			draw_rect(Rect2(mid + Vector2(-6, -5), Vector2(8, 7)), BONE, false, 1.5)
			draw_rect(Rect2(mid + Vector2(-2, -2), Vector2(8, 7)), BONE, true)


func _cross(p: int, mid: Vector2) -> void:
	draw_rect(Rect2(mid - Vector2(14, 5), Vector2(28, 10)), EDGE)
	draw_rect(Rect2(mid - Vector2(5, 14), Vector2(10, 28)), EDGE)
	draw_rect(Rect2(mid - Vector2(12.5, 3.5), Vector2(25, 7)), INK)
	draw_rect(Rect2(mid - Vector2(3.5, 12.5), Vector2(7, 25)), INK)
	var way: Vector2 = [Vector2.UP, Vector2.DOWN, Vector2.LEFT, Vector2.RIGHT][p - 12]
	var side := way.orthogonal() * 5.0
	draw_colored_polygon([mid + way * 13.0, mid + way * 4.0 + side, mid + way * 4.0 - side], BONE)


func _plate(r: Rect2, round_: int) -> void:
	var s := StyleBoxFlat.new()
	s.bg_color = INK
	s.border_color = EDGE
	s.set_border_width_all(2)
	s.set_corner_radius_all(round_)
	draw_style_box(s, r)


func _write(t: String, mid: Vector2, size_: int, color: Color) -> void:
	var f := get_theme_default_font()
	var at := mid + Vector2(-_measure(t, size_) / 2.0, (f.get_ascent(size_) - f.get_descent(size_)) / 2.0)
	draw_string(f, at, t, HORIZONTAL_ALIGNMENT_LEFT, -1, size_, color)
