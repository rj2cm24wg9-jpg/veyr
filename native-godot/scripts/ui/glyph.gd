class_name Glyph
extends Control
## One controller button as it looks on the pad: coloured letters, bumpers, triggers, sticks, a D-pad arm. Two are drawn
## with a plus between them for the LB layer. With the keyboard in use it draws the key instead.

const FACE := [Color("6fae4a"), Color("d2473e"), Color("3f7fd0"), Color("e3b03a")]

var action := ""
## "play", "menu" or "build": whose button the action is
var where := "menu"
var tall := 28.0
## a fixed button instead of an action's
var code := -1


static func make(p_action: String, p_where := "menu", p_tall := 28.0) -> Glyph:
	var g := Glyph.new()
	g.action = p_action
	g.where = p_where
	g.tall = p_tall
	return g


func _ready() -> void:
	mouse_filter = Control.MOUSE_FILTER_IGNORE
	size_flags_vertical = Control.SIZE_SHRINK_CENTER
	Pad.method_changed.connect(func(_m: String) -> void: refresh())
	Settings.changed.connect(func(key: String) -> void:
		if key == "pad":
			refresh())
	refresh()


func show_action(a: String) -> void:
	if a != action:
		action = a
		refresh()


func refresh() -> void:
	custom_minimum_size = Vector2(_wide(), tall)
	queue_redraw()


func _codes() -> Array[int]:
	var out: Array[int] = []
	if code >= 0:
		if code >= Pad.SHIFT:
			out.append(Pad.LB)
		out.append(code % Pad.SHIFT)
		return out
	return Pad.codes_for(action, where)


func _key() -> String:
	if Pad.method != "keys" or code >= 0:
		return ""
	var table: Dictionary = Pad.KEYS if where == "play" else (Pad.MENU_KEYS if where == "menu" else Pad.BUILD_KEYS)
	return OS.get_keycode_string(table[action][0]) if table.has(action) else ""


func _wide() -> float:
	var key := _key()
	if key:
		return maxf(tall, Ui.BOLD.get_string_size(key, HORIZONTAL_ALIGNMENT_LEFT, -1, _letters()).x + 14.0)
	var w := 0.0
	for c in _codes():
		w += (0.0 if w == 0.0 else tall * 0.5) + _one(c)
	return w


func _one(c: int) -> float:
	return tall * (1.45 if c in [4, 5, 6, 7] else 1.0)


func _letters() -> int:
	return maxi(12, int(tall * 0.62))


func _draw() -> void:
	var key := _key()
	if key:
		draw_style_box(Ui.box(Color("ece4d3"), Color("8d8172"), 2, 0), Rect2(0, 0, _wide(), tall))
		_word(key, Rect2(0, 0, _wide(), tall), Ui.SOOT)
		return
	var x := 0.0
	for c in _codes():
		if x > 0.0:
			_word("+", Rect2(x, 0, tall * 0.5, tall), Ui.BONE)
			x += tall * 0.5
		_button(c, Rect2(x, 0, _one(c), tall))
		x += _one(c)


func _button(c: int, r: Rect2) -> void:
	var mid := r.get_center()
	var half := tall * 0.5
	if c < 4:
		draw_circle(mid, half, Ui.SOOT, true, -1.0, true)
		draw_circle(mid, half - 1.5, FACE[c], true, -1.0, true)
		draw_circle(mid + Vector2(0, -half * 0.12), half * 0.72, FACE[c].lightened(0.14), true, -1.0, true)
		_word(Pad.NAMES[c], r, Color.WHITE)
	elif c < 8:
		var b := Ui.box(Color("ddd6c8"), Ui.SOOT, 1, 0)
		b.set_corner_radius_all(4)
		if c >= 6:
			b.corner_radius_top_left = int(half * 0.9)
			b.corner_radius_top_right = int(half * 0.9)
		draw_style_box(b, r.grow_individual(0, -tall * 0.06, 0, -tall * 0.06))
		_word(Pad.NAMES[c], r, Ui.SOOT)
	elif c < 10:
		draw_circle(mid, half - 1, Color("ddd6c8"), true, -1.0, true)
		var s := tall / 24.0
		if c == 9:
			for y: float in [-4.0, 0.0, 4.0]:
				draw_line(mid + Vector2(-5, y) * s, mid + Vector2(5, y) * s, Ui.SOOT, 2.0 * s)
		else:
			draw_rect(Rect2(mid + Vector2(-6, -5) * s, Vector2(8, 7) * s), Ui.SOOT, false, 1.6 * s)
			draw_rect(Rect2(mid + Vector2(-2, -2) * s, Vector2(8, 7) * s), Ui.SOOT, true)
	elif c < 12:
		draw_circle(mid, half - 1, Color("ddd6c8"), true, -1.0, true)
		draw_circle(mid, half * 0.74, Color("8d8172"), false, 1.5, true)
		_word("L" if c == 10 else "R", r, Ui.SOOT)
	else:
		var arm := tall * 0.34
		draw_rect(Rect2(mid.x - arm * 0.5, r.position.y + 1, arm, tall - 2), Color("ddd6c8"))
		draw_rect(Rect2(r.position.x + 1, mid.y - arm * 0.5, tall - 2, arm), Color("ddd6c8"))
		var way: Vector2 = [Vector2.UP, Vector2.DOWN, Vector2.LEFT, Vector2.RIGHT][c - 12]
		var side := Vector2(-way.y, way.x)
		var tip := mid + way * (half - 2.0)
		draw_colored_polygon(PackedVector2Array([tip, tip - way * arm + side * arm * 0.5, tip - way * arm - side * arm * 0.5]), Ui.BLOOD)


func _word(text: String, r: Rect2, color: Color) -> void:
	var size_ := _letters()
	var w := Ui.BOLD.get_string_size(text, HORIZONTAL_ALIGNMENT_LEFT, -1, size_).x
	var up := (Ui.BOLD.get_ascent(size_) - Ui.BOLD.get_descent(size_)) * 0.5
	draw_string(Ui.BOLD, r.get_center() + Vector2(-w * 0.5, up), text, HORIZONTAL_ALIGNMENT_LEFT, -1, size_, color)
