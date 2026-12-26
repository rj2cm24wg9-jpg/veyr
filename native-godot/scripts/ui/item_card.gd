class_name ItemCard
extends PanelContainer
## Beside the bag: what the lit thing is, what it does, and how it stands against what is worn, in the live game's words
## (the bag's detail pane in web/src/App.tsx).

const KIND := {"weapon": "Weapon", "armour": "Armour", "consumable": "Consumable", "mat": "Material", "key": "Quest item", "trinket": "Trinket", "coin": "Currency"}
const PICTURE := 64.0

var _picture := TextureRect.new()
var _name := _line(Ui.BONE, 22)
var _rank := _line(Ui.DUST)
var _kind := _line(Ui.BONE)
var _than := _line(Ui.BONE)
var _does := _line(Ui.GOLD)
var _about := _line(Ui.DUST)
var _set := _line(Ui.DUST)
var _where := _line(Ui.DUST)
var _bar := HBoxContainer.new() ## the hotbar's places, small
var _place := Plate.of(Hud._box(0.5, 0.3, 1, 1, 1))
var _here := Plate.of(Hud._box(0.8, 1.0, 2, 1, 1))


func _init() -> void:
	var style := StyleBoxFlat.new()
	style.bg_color = Color(Hud.INK, 0.6)
	style.border_color = Color(Ui.GOLD, 0.4)
	style.set_border_width_all(1)
	style.set_corner_radius_all(4)
	style.set_content_margin_all(10)
	add_theme_stylebox_override("panel", Plate.of(style))
	var all := VBoxContainer.new()
	all.add_theme_constant_override("separation", 4)
	add_child(all)
	var head := HBoxContainer.new()
	head.add_theme_constant_override("separation", 10)
	all.add_child(head)
	_picture.custom_minimum_size = Vector2.ONE * PICTURE
	_picture.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	_picture.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
	_picture.texture_filter = CanvasItem.TEXTURE_FILTER_LINEAR_WITH_MIPMAPS
	_picture.size_flags_vertical = Control.SIZE_SHRINK_BEGIN
	head.add_child(_picture)
	var called := VBoxContainer.new()
	called.add_theme_constant_override("separation", 0)
	called.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	called.add_child(_name)
	called.add_child(_rank)
	head.add_child(called)
	for l: Label in [_kind, _than, _does, _set, _about]:
		all.add_child(l)
	var foot := VBoxContainer.new()
	foot.size_flags_vertical = Control.SIZE_EXPAND | Control.SIZE_SHRINK_END
	foot.add_theme_constant_override("separation", 4)
	all.add_child(foot)
	foot.add_child(_where)
	_bar.add_theme_constant_override("separation", 3)
	foot.add_child(_bar)
	for i in Inventory.HOTBAR:
		var p := PanelContainer.new()
		p.custom_minimum_size.y = 36
		p.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		var t := TextureRect.new()
		t.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
		t.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
		t.texture_filter = CanvasItem.TEXTURE_FILTER_LINEAR_WITH_MIPMAPS
		p.add_child(t)
		_bar.add_child(p)


## `s` is one of `items`, the bag's own stacks; `bar` is what stands on the hotbar.
## `hungers`: the hero can hunger, so what a food fills is worth telling.
func tell(s: Dictionary, items: Array, bar: Array, hungers := false) -> void:
	var d := GameData.item(s.def)
	_picture.texture = ItemIcon.of(s.def)
	_put(_name, Inventory.name_of(s))
	_name.add_theme_color_override("font_color", Color(str(GameData.table("rarity_color").get(d.rarity, "#e8e0d0"))))
	_put(_rank, "%s · tier %d" % [d.rarity, int(d.tier)])
	var facts: Array[String] = [KIND.get(d.kind, d.kind)]
	if d.damage > 0:
		facts.append("Damage %d" % int(d.damage))
	if d.defence > 0:
		facts.append("Defence %d" % int(d.defence))
	if s.equipped:
		facts.append("Equipped")
	_put(_kind, " · ".join(facts))
	# against everything but itself: a second pick of the same kind opens the same rock
	var than := {} if s.equipped else GearMath.compare(s.def, items.filter(func(o: Dictionary) -> bool: return not is_same(o, s)))
	_put(_than, than.get("text", ""))
	_than.add_theme_color_override("font_color", GearMath.tone(than.get("tone", "")))
	_put(_does, "\n".join([Inventory.mod(s).get("text", ""), d.get("passive", "")].filter(func(t: Variant) -> bool: return t != "")))
	var whole: Dictionary = GameData.table("set_bonus").get(d.get("set", ""), {})
	_put(_set, "Set: %s, %d pieces. %s" % [whole.name, whole.pieces, whole.text] if whole else "")
	var food: Dictionary = GameData.table("hunger").hunger.FOODS.get(s.def, {}) if hungers else {}
	if food:
		_put(_set, "Food: fills hunger by %d%s" % [int(food.nourish), " (raw: cook it for far more)" if food.kind in ["raw", "gathered"] else ""])
	_put(_about, GameData.table("item_descriptions").get(s.def, ""))
	var at := bar.find(s.def)
	_put(_where, "Hotbar, place %d" % (at + 1) if at >= 0 else ("Not on the hotbar" if Inventory.for_bar(d) else "Only weapons, tools and consumables go on the hotbar."))
	_where.visible = not Inventory.for_bar(d) # otherwise the lit place says it, and a long card needs the line
	for i in Inventory.HOTBAR:
		var p := _bar.get_child(i) as PanelContainer
		p.add_theme_stylebox_override("panel", _here if i == at else _place)
		(p.get_child(0) as TextureRect).texture = ItemIcon.of(bar[i]) if i < bar.size() and bar[i] else null


static func _put(l: Label, words: Variant) -> void:
	l.text = str(words)
	l.visible = l.text != ""


static func _line(color: Color, size_ := HudLayout.TEXT) -> Label:
	var l := Label.new()
	l.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	l.add_theme_constant_override("line_spacing", -2)
	l.add_theme_font_size_override("font_size", size_)
	l.add_theme_color_override("font_color", color)
	return l
