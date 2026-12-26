class_name ItemCard
extends PanelContainer
## Beside the bag: what the lit thing is, what it does, and how it stands against what is worn, in the live game's words
## (the bag's detail pane in web/src/App.tsx).

const KIND := {"weapon": "Weapon", "armour": "Armour", "consumable": "Consumable", "mat": "Material", "key": "Quest item", "trinket": "Trinket", "coin": "Currency"}
const PICTURE := 72.0

var _picture := TextureRect.new()
var _name := _line(Ui.BONE, 22)
var _rank := _line(Ui.DUST)
var _kind := _line(Ui.BONE)
var _than := _line(Ui.BONE)
var _does := _line(Ui.GOLD)
var _about := _line(Ui.DUST)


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
	for l: Label in [_kind, _than, _does, _about]:
		all.add_child(l)


## `s` is one of `items`, the bag's own stacks.
func tell(s: Dictionary, items: Array) -> void:
	var d := GameData.item(s.def)
	_picture.texture = ItemIcon.of(s.def)
	_put(_name, d.name)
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
	_put(_does, d.get("passive", ""))
	_put(_about, GameData.table("item_descriptions").get(s.def, ""))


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
