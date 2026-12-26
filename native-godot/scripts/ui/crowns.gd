class_name Crowns
extends HBoxContainer
## The hero's crowns: the number and one of the coins, in gold, as the live game has them under its bars (web/src/App.tsx, Crowns).

const SIZE := Vector2(24, 21)

var many := -1

var _count := Label.new()


func _init() -> void:
	mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_theme_constant_override("separation", 5)
	_count.add_theme_font_size_override("font_size", HudLayout.TEXT)
	_count.add_theme_constant_override("line_spacing", -2)
	_count.add_theme_color_override("font_color", Ui.GOLD)
	add_child(_count)
	var coin := Control.new()
	coin.mouse_filter = Control.MOUSE_FILTER_IGNORE
	coin.custom_minimum_size = SIZE
	coin.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	coin.draw.connect(_mint.bind(coin))
	add_child(coin)


func tell(n: int) -> void:
	if n != many:
		many = n
		_count.text = str(n)


## Two coins, a crown on the upper one: the live game's own drawing (web/src/ui/icons.tsx, coin_crown), 48 units across.
func _mint(on: Control) -> void:
	var small := SIZE.x / 32.0
	var corner := Vector2(8, 10)
	for c: Array in [[Vector2(20, 26), Color("c9b48a")], [Vector2(28, 22), Color("e4d2a6")]]:
		Plate.box(on, Rect2((c[0] - corner) * small, Vector2.ZERO).grow(11.0 * small), c[1], Ui.SOOT, 1.0, 11.0 * small)
	var points: PackedVector2Array = []
	for at: Vector2 in [Vector2(22, 22), Vector2(25, 17), Vector2(28, 21), Vector2(31, 17), Vector2(34, 22), Vector2(34, 26), Vector2(22, 26)]:
		points.append((at - corner) * small)
	on.draw_colored_polygon(points, Color("b5893a"))
