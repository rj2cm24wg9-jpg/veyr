class_name Hotbar
extends HBoxContainer
## The first seven things in the bag, as the live game shows them (web/src/ui/Hotbar.tsx): the picture and how many. Gold is
## in the hand, a pale edge is worn, green can be eaten, drunk or bound on. An empty place is a small mark: it is still
## counted, and hides nothing of the ground. What comes into the hand is named for a moment by `held`.

const TALL := 58.0
const PICTURE := 44.0
const NAMED := 2.5 ## seconds
const FOOD := Color("9cc06a")
const HINT := Color("b7cd8e")

## The name of what is in the hand. Stands over the bar; Hud gives it its place.
var held := PanelContainer.new()

var _bag: Inventory
var _wide := 60.0
var _left := 0.0
var _in_hand := ""
var _name := Label.new()
var _how := Label.new()
var _plain := Plate.of(Hud._box(0.62, 0.3, 1, 2, 2))
var _food := Plate.of(_edged(Hud._box(0.62, 0.3, 1, 2, 2), Color(FOOD, 0.55)))
var _worn := Plate.of(_edged(Hud._box(0.62, 0.3, 2, 2, 2), Color(Hud.BONE, 0.8)))
var _hand := Plate.of(Hud._box(0.8, 1.0, 2, 2, 2))
var _empty := Plate.of(Hud._box(0.4, 0.3, 1, 0, 0))


func _init() -> void:
	alignment = BoxContainer.ALIGNMENT_CENTER
	add_theme_constant_override("separation", 4) # as HudLayout reckons
	for i in Inventory.HOTBAR:
		var p := PanelContainer.new()
		var picture := TextureRect.new()
		picture.name = "Picture"
		picture.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
		picture.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
		picture.texture_filter = CanvasItem.TEXTURE_FILTER_LINEAR_WITH_MIPMAPS
		picture.mouse_filter = Control.MOUSE_FILTER_IGNORE
		picture.z_index = 1 # all the plates, then all the pictures, then all the numbers: each goes to the card as one
		p.add_child(picture)
		var many := Label.new()
		many.name = "Many"
		many.add_theme_font_size_override("font_size", HudLayout.TEXT)
		many.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT
		many.size_flags_vertical = Control.SIZE_SHRINK_END
		many.z_index = 2
		p.add_child(many)
		add_child(p)
	held.visible = false
	held.mouse_filter = Control.MOUSE_FILTER_IGNORE
	held.size_flags_horizontal = Control.SIZE_SHRINK_CENTER
	held.add_theme_stylebox_override("panel", Plate.of(Hud._box(0.62, 0.3, 1, 10, 2)))
	var words := HBoxContainer.new()
	words.add_theme_constant_override("separation", 14)
	for l: Label in [_name, _how]:
		l.add_theme_font_size_override("font_size", HudLayout.TEXT)
		words.add_child(l)
	_how.add_theme_color_override("font_color", HINT)
	held.add_child(words)


func carry(bag: Inventory) -> void:
	_bag = bag
	_bag.changed.connect(draw_bag)
	draw_bag()


func fit(wide: float) -> void:
	_wide = wide
	if _bag:
		draw_bag()


func _process(dt: float) -> void:
	_left = maxf(0.0, _left - dt)
	held.visible = _left > 0.0
	held.modulate.a = minf(1.0, _left * 4.0)


func draw_bag() -> void:
	var hand := ""
	var weapons := 0
	for i in Inventory.HOTBAR:
		var p := get_child(i) as PanelContainer
		var full := i < _bag.stacks.size()
		var picture := p.get_node("Picture") as TextureRect
		var many := p.get_node("Many") as Label
		picture.visible = full
		many.visible = full
		p.size_flags_vertical = Control.SIZE_FILL if full else Control.SIZE_SHRINK_END
		p.custom_minimum_size = Vector2(_wide, TALL) if full else Vector2(22, 10)
		var look := _empty
		if full:
			var s := _bag.stacks[i]
			var d := GameData.item(s.def)
			var food: bool = d.get("kind", "") == "consumable"
			picture.texture = ItemIcon.of(s.def)
			picture.custom_minimum_size = Vector2.ONE * minf(PICTURE, _wide - 6.0)
			many.text = "×%d" % s.count if s.count > 1 or food else ""
			var main: bool = d.get("slot", "") == "main"
			weapons += 1 if main else 0
			look = _food if food else _plain
			if s.equipped:
				look = _hand if main else _worn
				hand = s.def if main else hand
		p.add_theme_stylebox_override("panel", look)
	if hand != _in_hand:
		_in_hand = hand
		_left = NAMED if hand else 0.0
		_name.text = str(GameData.item(hand).get("name", ""))
		_how.text = "%s and %s switch" % [Pad.label("hotPrevious"), Pad.label("hotNext")]
		_how.visible = weapons > 1


static func _edged(b: StyleBoxFlat, edge: Color) -> StyleBoxFlat:
	b.border_color = edge
	return b
