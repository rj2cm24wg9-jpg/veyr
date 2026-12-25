class_name ShopPanel
extends CanvasLayer
## A counter: what is sold and what they will buy, with the count, the price, the crowns carried and what is worn beside
## it. LB and RB change sides, up and down the thing, left and right how many, A trades, B leaves.

const INK := DialoguePanel.INK
const BONE := DialoguePanel.BONE
const GOLD := DialoguePanel.GOLD
const ROWS := 9
const SLOT_WORDS := {"main": "In hand", "off": "Off hand", "head": "Head", "chest": "Chest", "hands": "Hands", "legs": "Legs", "feet": "Feet"}

var open := false
var shop_id := ""
var selling := false
var at := 0
var n := 1
var face: Node3D
## {item, price, uid, count} on the side shown
var goods: Array[Dictionary] = []

var _title := Label.new()
var _sides := Label.new()
var _purse := Label.new()
var _rows: Array[Label] = []
var _detail := Label.new()
var _said := Label.new()
var _hint := Label.new()


func _ready() -> void:
	layer = 10
	process_mode = Node.PROCESS_MODE_ALWAYS
	visible = false
	var plate := PanelContainer.new()
	plate.add_theme_stylebox_override("panel", DialoguePanel.plate(Color(INK, 0.95), 20))
	plate.custom_minimum_size = Vector2(980, 0)
	plate.set_anchors_and_offsets_preset(Control.PRESET_CENTER)
	plate.grow_horizontal = Control.GROW_DIRECTION_BOTH
	plate.grow_vertical = Control.GROW_DIRECTION_BOTH
	add_child(plate)
	var box := VBoxContainer.new()
	box.add_theme_constant_override("separation", 8)
	plate.add_child(box)
	var head := HBoxContainer.new()
	box.add_child(head)
	DialoguePanel.words(_title, 28, GOLD, head)
	_title.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	DialoguePanel.words(_purse, 24, BONE, head)
	DialoguePanel.words(_sides, 21, BONE, box)
	var middle := HBoxContainer.new()
	middle.add_theme_constant_override("separation", 24)
	box.add_child(middle)
	var list := VBoxContainer.new()
	list.custom_minimum_size = Vector2(560, 340)
	middle.add_child(list)
	for i in ROWS:
		var l := Label.new()
		l.clip_text = true
		DialoguePanel.words(l, 21, BONE, list)
		_rows.append(l)
	DialoguePanel.words(_detail, 20, BONE, middle)
	_detail.custom_minimum_size.x = 360
	_detail.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	DialoguePanel.words(_said, 20, GOLD, box)
	DialoguePanel.words(_hint, 18, Color(BONE, 0.7), box)
	Pad.menu.connect(_on_menu)
	Events.hero_struck.connect(func(_a: int, _b: String, _c: Vector3) -> void: close())


func open_shop(id: String) -> void:
	shop_id = id
	selling = false
	at = 0
	n = 1
	_said.text = ""
	open = true
	visible = true
	Pad.mode = "menu"
	Events.screen_opened.emit("shop")
	_refresh()


func close() -> void:
	if not open:
		return
	open = false
	visible = false
	face = null
	Pad.mode = "play"
	Events.screen_closed.emit("shop")


func _on_menu(a: String, down: bool) -> void:
	if not down or not open:
		return
	match a:
		"back", "pause":
			close()
			return
		"section_previous", "section_next":
			if PeopleRules.shop_def(shop_id).buys:
				selling = not selling
				at = 0
				n = 1
		"up", "down":
			if not goods.is_empty():
				at = posmod(at + (1 if a == "down" else -1), goods.size())
				n = 1
		"left", "right":
			n += 1 if a == "right" else -1
		"accept":
			_trade()
			return
	_refresh()


func _trade() -> void:
	if goods.is_empty():
		return
	var g := goods[at]
	var many := n
	var r: Dictionary = await Game.ask("sell" if selling else "buy",
		{"shop": shop_id, "uid": g.uid, "n": many} if selling else {"shop": shop_id, "item": g.item, "n": many})
	var thing: String = GameData.item(g.item).name
	_said.text = str(r.error) if r.has("error") else "%s %s%s for %d crowns." % ["Sold" if selling else "Bought", "%d " % many if many > 1 else "", thing, g.price * many]
	n = 1
	_refresh()


func _refresh() -> void:
	var s := PeopleRules.shop_def(shop_id)
	goods.clear()
	if selling:
		for stack: Dictionary in Game.items():
			var d := GameData.item(stack.def)
			if d.is_empty() or d.soulbound or d.kind in ["key", "coin"] or stack.equipped:
				continue
			var each := floori(float(d.value) * float(GameData.table("people").sellRate))
			if each >= 1:
				goods.append({"item": stack.def, "price": each, "uid": stack.uid, "count": int(stack.count)})
	else:
		for row: Dictionary in s.stock:
			var d := GameData.item(row.item)
			if not d.is_empty():
				goods.append({"item": row.item, "price": int(row.price) if int(row.price) > 0 else int(d.value), "uid": "", "count": 20})
	at = clampi(at, 0, maxi(0, goods.size() - 1))
	n = clampi(n, 1, mini(20, goods[at].count) if not goods.is_empty() else 1)
	var crowns := Game.count("coin_crown")
	_title.text = s.name
	_purse.text = "%d crowns" % crowns
	_sides.text = "%s  Buy      Sell  %s" % [DialoguePanel.button("section_previous"), DialoguePanel.button("section_next")] if s.buys else "They only sell here."
	if s.buys:
		_sides.text += "          Now: " + ("selling yours" if selling else "buying theirs")
	var first := clampi(at - ROWS / 2, 0, maxi(0, goods.size() - ROWS))
	for i in ROWS:
		var k := first + i
		var l := _rows[i]
		l.visible = k < goods.size() or (i == 0 and goods.is_empty())
		if k >= goods.size():
			l.text = "Nothing you carry that they will take."
			continue
		var g := goods[k]
		var label: String = GameData.item(g.item).name
		if selling and g.count > 1:
			label += "  x%d" % g.count
		l.text = "%s%s   ·   %d crowns" % ["▶  " if k == at else "     ", label, g.price]
		l.add_theme_color_override("font_color", GOLD if k == at else (BONE if selling or g.price <= crowns else Color(BONE, 0.45)))
	_detail.text = _about(goods[at]) if not goods.is_empty() else ""
	_hint.text = "%s  %s      Left / Right  How many      %s  Leave" % [DialoguePanel.button("accept"), "Sell" if selling else "Buy", DialoguePanel.button("back")]


func _about(g: Dictionary) -> String:
	var d := GameData.item(g.item)
	var out: PackedStringArray = [str(d.name), _figures(d), "",
		"How many:  < %d >" % n, "%s:  %d crowns" % ["You get" if selling else "Costs", g.price * n], "You carry:  %d" % Game.count(g.item)]
	if d.slot != "none":
		var worn := Game.equipped(d.slot)
		out.append("")
		out.append("%s now:  %s" % [SLOT_WORDS.get(d.slot, "Worn"), worn.get("name", "nothing")])
		if not worn.is_empty():
			out.append(_figures(worn))
	return "\n".join(out)


static func _figures(d: Dictionary) -> String:
	var out: PackedStringArray = []
	for pair: Array in [["damage", "Damage"], ["defence", "Defence"], ["heal", "Heals"], ["tier", "Pick tier"]]:
		if float(d.get(pair[0], 0)) > 0 and (pair[0] != "tier" or d.get("family", "") == "pick"):
			out.append("%s %d" % [pair[1], int(d[pair[0]])])
	return ", ".join(out)


func _process(dt: float) -> void:
	if not open or face == null or not is_instance_valid(face) or Game.hero == null:
		return
	var to := face.global_position - Game.hero.global_position
	Game.hero.look(wrapf(atan2(to.x, to.z) - Game.hero.heading, -PI, PI) * (1.0 - exp(-3.0 * dt)), 0.0)
