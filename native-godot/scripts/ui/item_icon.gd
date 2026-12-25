class_name ItemIcon
extends Control
## A small picture of an item, drawn from its table entry: its kind gives the shape, its name the metal. If a painted
## icon is there (art/icons/<id>.webp) that is used instead.

const METALS := {
	"copper": Color("c77b4a"), "tin": Color("b9b7ae"), "bronze": Color("b98a45"), "black_iron": Color("6c6a78"), "grave": Color("7f8f8c"),
	"iron": Color("a3a5ab"), "steel": Color("c3cbd4"), "silver": Color("dfe5ea"), "gold": Color("e3b03a"), "stone": Color("9a948b"), "flint": Color("7d7f88"),
	"wood": Color("a5754a"), "oak": Color("8f6238"), "ironwood": Color("6f5344"), "coal": Color("4a4650"), "leather": Color("8d5c3a"), "hide": Color("9c7350"),
	"cloth": Color("b7a78a"), "wool": Color("cfc4ae"), "fibre": Color("a8a667"), "wheat": Color("d9b95c"), "bone": Color("e0d6bf"), "cookie": Color("d9924a"),
	"amethyst": Color("a57bd0"), "sapphire": Color("5b8bd6"), "ruby": Color("cf4a55"), "marigold": Color("e2a23a"), "rotcap": Color("8f9a5a"), "widowsveil": Color("a99ac9"),
	"king": Color("d7b65a"), "crown": Color("e3b03a"),
}

static var _painted: Dictionary = {}

var id := ""


static func make(size_: float) -> ItemIcon:
	var i := ItemIcon.new()
	i.custom_minimum_size = Vector2(size_, size_)
	i.mouse_filter = Control.MOUSE_FILTER_IGNORE
	i.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	return i


func show_item(def: String) -> void:
	if def != id:
		id = def
		if def and not _painted.has(def):
			var path := "res://art/icons/%s.webp" % def
			_painted[def] = load(path) if ResourceLoader.exists(path) else null
		queue_redraw()


static func colour_of(def: String) -> Color:
	for m: String in METALS:
		if def.contains(m):
			return METALS[m]
	return Color("a99f92")


func _draw() -> void:
	var d := GameData.item(id)
	if d.is_empty():
		return
	if _painted.get(id):
		draw_texture_rect(_painted[id], Rect2(Vector2.ZERO, size), false)
		return
	var k := minf(size.x, size.y) / 32.0
	draw_set_transform((size - Vector2(32, 32) * k) * 0.5, 0.0, Vector2(k, k))
	var c := colour_of(id)
	var dark := c.darkened(0.45)
	var wood := Color("8a6242")
	match str(d.kind):
		"weapon": _weapon(str(d.family) + " " + str(d.moveset), c, dark, wood)
		"armour": _armour(str(d.slot), c, dark)
		"consumable": _consumable(c)
		"mat": _stuff(c, dark, wood)
		"coin", "key": _coin(c if str(d.kind) == "key" else Color("e3b03a"))
		_: _coin(c)


func _weapon(what: String, c: Color, dark: Color, wood: Color) -> void:
	if what.contains("pick"):
		_line([[7, 27], [21, 11]], wood, 3.0)
		_poly([[8, 9], [15, 5], [24, 6], [28, 14], [26, 22], [23, 14], [17, 9]], c, dark)
	elif what.contains("axe") or what.contains("hatchet"):
		_line([[8, 28], [20, 6]], wood, 3.0)
		_poly([[17, 6], [27, 5], [28, 17], [20, 15], [14, 12]], c, dark)
	elif what.contains("hammer") or what.contains("maul") or what.contains("mace") or what.contains("blunt"):
		_line([[7, 28], [19, 11]], wood, 3.0)
		_poly([[12, 6], [18, 3], [28, 12], [24, 18]], c, dark)
	elif what.contains("bow"):
		draw_arc(Vector2(8, 16), 15.0, -1.2, 1.2, 16, wood, 3.0, true)
		_line([[13.4, 2], [13.4, 30]], Color("ddd6c8"), 1.0)
		_line([[6, 16], [27, 16]], c, 1.6)
	elif what.contains("staff") or what.contains("wand"):
		_line([[8, 29], [21, 9]], wood, 3.0)
		draw_circle(Vector2(23, 7), 4.5, c, true, -1.0, true)
	elif what.contains("spear") or what.contains("halberd") or what.contains("polearm"):
		_line([[4, 29], [22, 9]], wood, 2.4)
		_poly([[20, 6], [29, 2], [26, 11]], c, dark)
	elif what.contains("shield"):
		_shield(c, dark)
	elif what.contains("dagger") or what.contains("knife"):
		_line([[8, 25], [12, 20]], wood, 3.5)
		_line([[9, 17], [15, 23]], dark, 2.4)
		_poly([[12, 18], [24, 6], [15, 20]], c, dark)
	else:
		_line([[5, 27], [10, 22]], wood, 3.6)
		_line([[6, 18], [14, 26]], dark, 2.6)
		_poly([[9, 20], [24, 4], [28, 4], [28, 8], [12, 23]], c, dark)


func _armour(slot: String, c: Color, dark: Color) -> void:
	match slot:
		"head":
			_poly([[7, 25], [6, 15], [10, 7], [16, 4], [22, 7], [26, 15], [25, 25], [20, 27], [20, 18], [12, 18], [12, 27]], c, dark)
		"hands":
			_poly([[9, 28], [8, 15], [10, 7], [13, 7], [14, 12], [16, 5], [19, 5], [20, 12], [23, 8], [25, 10], [23, 20], [21, 28]], c, dark)
		"legs":
			_poly([[8, 4], [24, 4], [26, 28], [19, 28], [16, 13], [13, 28], [6, 28]], c, dark)
		"feet":
			_poly([[9, 5], [18, 5], [18, 18], [27, 22], [27, 27], [8, 27]], c, dark)
		"off":
			_shield(c, dark)
		"trinket":
			_coin(c)
		_:
			_poly([[10, 4], [13, 7], [19, 7], [22, 4], [29, 9], [26, 15], [23, 13], [23, 28], [9, 28], [9, 13], [6, 15], [3, 9]], c, dark)


func _shield(c: Color, dark: Color) -> void:
	_poly([[5, 5], [16, 3], [27, 5], [26, 17], [16, 29], [6, 17]], c, dark)
	draw_circle(Vector2(16, 13), 3.5, dark, true, -1.0, true)


func _consumable(c: Color) -> void:
	if id.contains("bandage"):
		_poly([[5, 11], [22, 7], [27, 12], [27, 22], [10, 26], [5, 21]], Color("ddd2ba"), Color("8d8172"))
		draw_circle(Vector2(8.5, 18), 3.4, Color("8d8172"), true, -1.0, true)
	elif id.contains("tonic") or id.contains("potion") or id.contains("draught") or id.contains("elixir") or id.contains("flask") or id.contains("oil") or id.contains("salve"):
		_poly([[13, 4], [19, 4], [19, 11], [25, 20], [22, 28], [10, 28], [7, 20], [13, 11]], Color("7f97a0"), Color("4c5a63"))
		_poly([[9, 19], [23, 19], [24, 21], [21, 27], [11, 27], [8, 21]], Color("b5473d") if c == Color("a99f92") else c, Color("4c5a63"))
	else:
		_poly([[5, 17], [27, 17], [23, 27], [9, 27]], Color("8a6242"), Color("553a26"))
		draw_arc(Vector2(16, 17), 9.0, PI, TAU, 16, Color("d9924a"), 5.0, true)


func _stuff(c: Color, dark: Color, wood: Color) -> void:
	if id.contains("wood") or id.contains("oak"):
		_line([[4, 21], [25, 10]], c.darkened(0.15), 6.0)
		_line([[8, 27], [28, 17]], c, 6.0)
		draw_circle(Vector2(28, 17), 3.0, Color("d9b88a"), true, -1.0, true)
	elif id.begins_with("herb"):
		_line([[16, 29], [16, 14]], Color("6f8a45"), 2.4)
		for p: Array in [[16, 9], [10, 13], [22, 13]]:
			draw_circle(Vector2(p[0], p[1]), 4.6, c, true, -1.0, true)
	elif id.contains("fibre") or id.contains("wheat"):
		for x: float in [9.0, 13.0, 17.0, 21.0]:
			_line([[16, 28], [x + 1.5, 5]], c, 2.0)
		_line([[11, 19], [21, 19]], wood, 2.6)
	elif id.begins_with("gem"):
		_poly([[9, 6], [23, 6], [28, 13], [16, 28], [4, 13]], c, c.lightened(0.4))
	elif id.contains("leather") or id.contains("hide") or id.contains("cloth") or id.contains("pelt") or id.contains("wool"):
		_poly([[6, 7], [13, 9], [19, 7], [26, 6], [24, 16], [27, 26], [17, 24], [6, 27], [8, 16]], c, dark)
	elif id.contains("steel") or id.contains("ingot") or id.contains("bar"):
		_poly([[4, 23], [9, 13], [23, 13], [28, 23]], c, dark)
	else:
		_poly([[5, 20], [9, 9], [18, 5], [27, 12], [27, 23], [17, 28], [8, 26]], c, dark)
		_line([[9, 10], [16, 15], [27, 13]], c.lightened(0.25), 1.4)
		_line([[16, 15], [16, 27]], dark, 1.4)


func _coin(c: Color) -> void:
	draw_circle(Vector2(16, 16), 11.0, c.darkened(0.35), true, -1.0, true)
	draw_circle(Vector2(16, 16), 9.0, c, true, -1.0, true)
	_poly([[10, 20], [10, 12], [13, 15], [16, 11], [19, 15], [22, 12], [22, 20]], c.darkened(0.4), c.darkened(0.4))


func _line(points: Array, c: Color, w: float) -> void:
	draw_polyline(_points(points), c, w, true)


func _poly(points: Array, c: Color, edge: Color) -> void:
	var p := _points(points)
	draw_colored_polygon(p, c)
	p.append(p[0])
	draw_polyline(p, edge, 1.4, true)


func _points(points: Array) -> PackedVector2Array:
	var out := PackedVector2Array()
	for p: Array in points:
		out.append(Vector2(p[0], p[1]))
	return out
