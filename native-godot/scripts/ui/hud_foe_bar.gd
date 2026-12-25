class_name HudFoeBar
extends Control
## A foe's name and health: wide for a boss, small for whoever the hero has locked on to. A pale part behind the red
## shows what the last blows took.

var big := false
var _foe: Node3D
var _part := 1.0
var _pale := 1.0
var _name := ""


func _init() -> void:
	mouse_filter = Control.MOUSE_FILTER_IGNORE


func set_wide(w: float) -> void:
	custom_minimum_size = Vector2(w, 46 if big else 38)
	size = custom_minimum_size
	queue_redraw()


func show_foe(f: Node3D) -> void:
	if f == _foe and is_instance_valid(f):
		return
	_foe = f
	visible = f != null
	if f:
		var id := str(f.get(&"boss_id")) if f.get(&"boss_id") else ""
		_name = str(GameData.bosses[id].name) if id else str(GameData.foes.get(str(f.get(&"kind")), {}).get("name", str(f.get(&"kind")).capitalize()))
		_part = clampf(float(f.hp) / maxf(1.0, f.max_hp), 0.0, 1.0)
		_pale = _part
		queue_redraw()


func follow(dt: float) -> void:
	if not visible or not is_instance_valid(_foe):
		return
	var now := clampf(float(_foe.hp) / maxf(1.0, _foe.max_hp), 0.0, 1.0)
	if now != _part or _pale > now:
		_part = now
		_pale = maxf(now, _pale - dt * 0.35)
		queue_redraw()


func _draw() -> void:
	var font: Font = Ui.SERIF if big else Ui.BOLD
	var at := Vector2(0, 20)
	var tall := 14.0 if big else 9.0
	draw_string_outline(font, at, _name, HORIZONTAL_ALIGNMENT_CENTER, size.x, Ui.HUD, 6, Color(Ui.SOOT, 0.92))
	draw_string(font, at, _name, HORIZONTAL_ALIGNMENT_CENTER, size.x, Ui.HUD, Ui.GOLD if big else Ui.BONE)
	var r := Rect2(2, 28, size.x - 4, tall)
	draw_rect(r.grow(2), Color(Ui.SOOT, 0.88))
	draw_rect(Rect2(r.position, Vector2(r.size.x * _pale, tall)), Color("e8c9a0"))
	draw_rect(Rect2(r.position, Vector2(r.size.x * _part, tall)), Ui.BLOOD)
	draw_rect(r.grow(2), Ui.COPPER if big else Color(Ui.COPPER, 0.7), false, 1.0)
	if big:
		for x: float in [r.position.x - 2, r.end.x + 2]:
			var m := Vector2(x, r.get_center().y)
			draw_colored_polygon(PackedVector2Array([m + Vector2(0, -11), m + Vector2(8, 0), m + Vector2(0, 11), m + Vector2(-8, 0)]), Ui.GOLD)
