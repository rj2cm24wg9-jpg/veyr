class_name BagKinds
extends HBoxContainer
## The kinds the bag can be narrowed to, over its list (web/src/ui/bagCategory.ts): a picture each, and the chosen one's
## name and how many. LT and RT go round, as in the web game; a mouse chooses.

signal chosen

const PICTURE := 26

var kind := "all"

var _chips := {}
var _plain := Plate.of(Hud._box(0.5, 0.3, 1, 8, 4))
var _lit := Plate.of(Hud._box(0.8, 1.0, 2, 8, 4))


static func _rules() -> Dictionary:
	return GameData.table("ui_rules").bagCategory


static func of(id: String) -> String:
	match GameData.item(id).get("kind", ""):
		"weapon":
			return "weapons"
		"armour":
			return "armour"
		"consumable":
			return "consumables"
		"mat":
			return "resources" if _rules().RESOURCE_IDS.has(id) else "materials"
		"key":
			return "quest"
	return "misc"


func _ready() -> void:
	add_theme_constant_override("separation", 6)
	add_child(PadGlyph.fixed(6, "Click"))
	for row: Array in _rules().BAG_CATS:
		var b := Button.new()
		b.focus_mode = Control.FOCUS_NONE # up and down stay in the list
		b.custom_minimum_size = Vector2(44, 40)
		b.add_theme_constant_override("icon_max_width", PICTURE)
		b.texture_filter = CanvasItem.TEXTURE_FILTER_LINEAR_WITH_MIPMAPS
		b.icon = ItemIcon.of(row[2]) if row[2] else null
		b.pressed.connect(_choose.bind(row[0]))
		add_child(b)
		_chips[row[0]] = b
	add_child(PadGlyph.fixed(7, "Click"))


func holds(id: String) -> bool:
	return kind == "all" or of(id) == kind


func turn(by: int) -> void:
	var all := _chips.keys()
	_choose(all[posmod(all.find(kind) + by, all.size())])


func _choose(to: String) -> void:
	kind = to
	chosen.emit()


func tell(items: Array[Dictionary]) -> void:
	for row: Array in _rules().BAG_CATS:
		var n := items.size() if row[0] == "all" else items.filter(func(s: Dictionary) -> bool: return of(s.def) == row[0]).size()
		var b: Button = _chips[row[0]]
		var on: bool = row[0] == kind
		b.text = "%s  %d" % [row[1], n] if on else ("" if row[2] else str(row[1]))
		b.modulate.a = 1.0 if on or n > 0 else 0.4
		for state: String in ["normal", "hover", "pressed"]:
			b.add_theme_stylebox_override(state, _lit if on else _plain)
