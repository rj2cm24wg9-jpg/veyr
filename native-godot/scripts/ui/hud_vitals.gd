class_name HudVitals
extends Control
## Level, health, stamina and hunger in the top left. Drawn again only when a number changes.

const WIDE := 236.0

var _hp := 1.0
var _hp_max := 1.0
var _breath := 1.0
var _breath_max := 1.0
var _food := 100.0
var _level := 1
var _xp := 0.0


func _init() -> void:
	custom_minimum_size = Vector2(WIDE, 66)
	size = custom_minimum_size
	mouse_filter = Control.MOUSE_FILTER_IGNORE


func put(hp: float, hp_max: float, breath: float, breath_max: float, food: float) -> void:
	_hp = hp
	_hp_max = maxf(1.0, hp_max)
	_breath = breath
	_breath_max = maxf(1.0, breath_max)
	_food = food
	queue_redraw()


func level(n: int, xp: int, lo: int, hi: int) -> void:
	var part := clampf(float(xp - lo) / maxf(1.0, hi - lo), 0.0, 1.0)
	if n != _level or part != _xp:
		_level = n
		_xp = part
		queue_redraw()


func _draw() -> void:
	# the level, in a ring that fills with experience
	var mid := Vector2(25, 27)
	draw_circle(mid, 24, Color(Ui.SOOT, 0.88), true, -1.0, true)
	draw_arc(mid, 22, 0, TAU, 40, Color(Ui.COPPER, 0.6), 2.0, true)
	if _xp > 0.0:
		draw_arc(mid, 22, -PI / 2, -PI / 2 + TAU * _xp, 40, Ui.GOLD, 3.0, true)
	var word := str(_level)
	var w := Ui.BOLD.get_string_size(word, HORIZONTAL_ALIGNMENT_LEFT, -1, 24).x
	draw_string(Ui.BOLD, mid + Vector2(-w * 0.5, 8), word, HORIZONTAL_ALIGNMENT_LEFT, -1, 24, Ui.BONE)
	var low := _hp < _hp_max * 0.3
	_bar(Rect2(56, 3, WIDE - 56, 22), _hp / _hp_max, Color("d5503f") if low else Ui.BLOOD)
	var hp := "%d / %d" % [ceili(_hp), ceili(_hp_max)]
	draw_string_outline(Ui.BOLD, Vector2(64, 21), hp, HORIZONTAL_ALIGNMENT_LEFT, -1, Ui.HUD, 5, Color(Ui.SOOT, 0.9))
	draw_string(Ui.BOLD, Vector2(64, 21), hp, HORIZONTAL_ALIGNMENT_LEFT, -1, Ui.HUD, Ui.BONE)
	_bar(Rect2(56, 29, WIDE - 84, 9), _breath / _breath_max, Ui.MOSS)
	_bar(Rect2(56, 42, WIDE - 112, 9), _food / 100.0, Ui.AMBER)


func _bar(r: Rect2, part: float, c: Color) -> void:
	draw_rect(r.grow(1.5), Color(Ui.SOOT, 0.88))
	var full := Rect2(r.position, Vector2(r.size.x * clampf(part, 0.0, 1.0), r.size.y))
	draw_rect(full, c)
	draw_rect(Rect2(full.position, Vector2(full.size.x, maxf(1.5, r.size.y * 0.22))), c.lightened(0.22))
	draw_rect(r.grow(1.5), Color(Ui.COPPER, 0.85), false, 1.0)
