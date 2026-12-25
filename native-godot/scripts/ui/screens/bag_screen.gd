extends MenuScreen
## The hotbar's seven places and the backpack's twenty. A uses or wears, X moves, Y drops, LT and RT change what is lit.

const RESOURCES := ["mat_wood", "mat_flint", "mat_fibre", "mat_stone", "mat_copper", "mat_iron", "mat_coal", "mat_wheat", "mat_black_iron", "mat_grave_iron",
	"mat_tin", "mat_silver", "mat_gold", "mat_oak", "mat_ironwood", "herb_marigold", "herb_rotcap", "herb_widowsveil", "gem_amethyst", "gem_sapphire", "gem_ruby"]
const KINDS := ["All", "Weapons", "Armour", "Consumables", "Materials", "Resources", "Quest", "Misc"]

var _slots: Array[ItemSlot] = []
var _card := ItemCard.new()
var _kind := Ui.words("", Ui.HEAD, Ui.BONE)
var _load := Ui.words("", Ui.BODY, Ui.DUST)
var _cat := 0
## the place something is being moved from, or -1
var _from := -1


func _init() -> void:
	title = "Bag"
	var row := Ui.row(24)
	add_child(row)
	Ui.fill(row)
	var left := Ui.column(6)
	row.add_child(left)
	var head := Ui.row(8)
	head.add_child(Glyph.make("page_previous", "menu", 24))
	_kind.custom_minimum_size.x = 140
	_kind.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	head.add_child(_kind)
	head.add_child(Glyph.make("page_next", "menu", 24))
	_load.size_flags_horizontal = SIZE_EXPAND_FILL
	_load.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT
	head.add_child(_load)
	left.add_child(head)
	left.add_child(Ui.words("Hotbar", Ui.SMALL, Ui.GOLD))
	left.add_child(_grid(0, Inventory.HOTBAR))
	left.add_child(Ui.words("Backpack", Ui.SMALL, Ui.GOLD))
	left.add_child(_grid(Inventory.HOTBAR, Inventory.SLOTS))
	var plate := PanelContainer.new()
	plate.size_flags_horizontal = SIZE_EXPAND_FILL
	row.add_child(plate)
	plate.add_child(_card)


func _grid(from: int, to: int) -> GridContainer:
	var g := GridContainer.new()
	g.columns = 7
	g.add_theme_constant_override("h_separation", 6)
	g.add_theme_constant_override("v_separation", 6)
	for i in range(from, to):
		var s := ItemSlot.make(72)
		s.pressed.connect(_use.bind(i))
		s.focus_entered.connect(_chosen.bind(i))
		_slots.append(s)
		g.add_child(s)
	return g


func _ready() -> void:
	Events.view_changed.connect(func(_w: String) -> void:
		if visible:
			_draw_bag())


func open(_args: Dictionary) -> void:
	_from = -1
	_draw_bag()


func first() -> Control:
	return _slots[0]


func hints() -> Array:
	if _from >= 0:
		return [["accept", "Put it here"], ["back", "Leave it where it was"]]
	var s := _stack()
	if s.is_empty():
		return []
	var d := GameData.item(s.def)
	var out: Array = []
	if GearMath.usable(d):
		out.append(["accept", "Eat" if GearMath.fills(d) else "Use"])
	elif d.get("slot", "none") != "none":
		out.append(["accept", "Take off" if s.equipped else ("Hold" if d.slot == "main" else "Wear")])
	out.append(["use", "Move"])
	if not d.get("soulbound", false):
		out.append(["other", "Drop"])
	return out


func on_menu(a: String) -> bool:
	match a:
		"page_next", "page_previous":
			_cat = posmod(_cat + (1 if a == "page_next" else -1), KINDS.size())
			_draw_bag()
			# go to the first of them
			for i in _slots.size():
				if _cat > 0 and _in_kind(i):
					_slots[i].grab_focus()
					break
			return true
		"use":
			if _from < 0 and not _stack().is_empty():
				_from = _at()
				_draw_bag()
				menus.rehint()
			return true
		"other":
			if _from < 0:
				_drop()
			return true
		"back":
			if _from >= 0:
				_from = -1
				_draw_bag()
				menus.rehint()
				return true
	return false


func _at() -> int:
	return _slots.find(get_viewport().gui_get_focus_owner())


func _stack() -> Dictionary:
	var i := _at()
	return Play.items()[i] if i >= 0 and i < Play.items().size() else {}


func _chosen(_i: int) -> void:
	_tell()
	if menus and menus.screen == "bag":
		menus.rehint()


func _tell() -> void:
	var s := _stack()
	_card.show_item(s.get("def", ""), s.get("equipped", false), "An empty place")


func _use(i: int) -> void:
	if _from >= 0:
		var from := _from
		_from = -1
		if i != from:
			_answer(await Play.ask("swap_places", {"a": from, "b": mini(i, Play.items().size() - 1)}))
		_draw_bag()
		menus.rehint()
		return
	var s: Dictionary = Play.items()[i] if i < Play.items().size() else {}
	var d := GameData.item(s.get("def", ""))
	if d.is_empty():
		return
	if GearMath.usable(d):
		if Play.hero:
			Play.hero.use(s.uid)
	elif d.slot != "none":
		_answer(await Play.ask("take_off" if s.equipped else "equip", {"uid": s.uid}))
	else:
		Play.say("That is for making things with." if d.kind == "mat" else "That is not something to use.")
	menus.rehint()


func _drop() -> void:
	var s := _stack()
	if s.is_empty():
		return
	var d := GameData.item(s.def)
	if d.get("soulbound", false):
		Play.say("That will not leave you.", "bad")
		return
	var n := int(s.count)
	menus.open("confirm", {"title": "Drop it?", "text": "%s%s will be gone from your bag." % [d.name, " x%d" % n if n > 1 else ""], "yes": "Drop", "act": func() -> void:
		_answer(await Play.ask("drop", {"uid": s.uid, "n": n}))
		menus.back()})


func _answer(r: Dictionary) -> void:
	if r.has("error"):
		Play.say(r.error, "bad")


func _in_kind(i: int) -> bool:
	if i >= Play.items().size():
		return false
	var id: String = Play.items()[i].def
	var kind := str(GameData.item(id).get("kind", ""))
	var c: int = {"weapon": 1, "armour": 2, "consumable": 3, "key": 6}.get(kind, 7)
	if kind == "mat":
		c = 5 if id in RESOURCES else 4
	return c == _cat


func _draw_bag() -> void:
	var items := Play.items()
	for i in _slots.size():
		_slots[i].show_stack(items[i] if i < items.size() else {})
		_slots[i].modulate = Color(1, 1, 1, 1.0 if _cat == 0 or _in_kind(i) else 0.35)
		if i == _from:
			_slots[i].modulate = Color(1.0, 0.8, 0.4, 0.75)
	_kind.text = KINDS[_cat]
	var used := 0
	for s: Dictionary in items:
		if GameData.item(s.def).get("kind", "") == "mat":
			used += int(s.count)
	_load.text = "Materials %d of %d" % [used, GameData.load_limit]
	_load.add_theme_color_override("font_color", Ui.WORSE if used >= GameData.load_limit else Ui.DUST)
	_tell()
