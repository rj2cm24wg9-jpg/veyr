class_name ItemSlot
extends Button
## One place in a bag: the picture, how many, a gold corner when it is worn and a line in the colour of its rarity.
## In the HUD it is only looked at; in a menu it can be chosen.

var stack: Dictionary = {}
var _icon := ItemIcon.new()
var _count: Label
var _worn := false
var _line := Color.TRANSPARENT


static func make(side: float, chosen := true) -> ItemSlot:
	var s := ItemSlot.new()
	s.custom_minimum_size = Vector2(side, side)
	s.focus_mode = Control.FOCUS_ALL if chosen else Control.FOCUS_NONE
	if not chosen:
		s.mouse_filter = Control.MOUSE_FILTER_IGNORE
	s._icon.mouse_filter = Control.MOUSE_FILTER_IGNORE
	s.add_child(s._icon)
	s._icon.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT, Control.PRESET_MODE_MINSIZE, int(side * 0.14))
	s._count = Ui.bare("", Ui.HUD if not chosen else Ui.BODY, Ui.BONE, Ui.BOLD)
	s._count.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT
	s._count.vertical_alignment = VERTICAL_ALIGNMENT_BOTTOM
	s.add_child(s._count)
	s._count.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT, Control.PRESET_MODE_MINSIZE, 2)
	return s


func show_stack(s: Dictionary) -> void:
	stack = s
	var id: String = s.get("def", "")
	_icon.show_item(id)
	var n := int(s.get("count", 0))
	_count.text = str(n) if n > 1 else ""
	_worn = s.get("equipped", false)
	var d := GameData.item(id)
	_line = Ui.rarity(d) if d.get("rarity", "common") != "common" else Color.TRANSPARENT
	queue_redraw()


func _draw() -> void:
	if _line.a > 0.0:
		draw_line(Vector2(5, size.y - 3), Vector2(size.x - 5, size.y - 3), Color(_line, 0.9), 2.0)
	if _worn:
		draw_rect(Rect2(Vector2.ZERO, size), Ui.GOLD, false, 2.0)
		draw_colored_polygon(PackedVector2Array([Vector2.ZERO, Vector2(16, 0), Vector2(0, 16)]), Ui.GOLD)
