class_name ShopPanel
extends MenuScreen
## A counter, as a screen of the menus: what is sold and what they will buy, with the count, the price, the crowns
## carried and what is worn beside it. LB and RB change sides, up and down the thing, left and right how many, A trades.

const ROWS := 9
const SLOT_WORDS := {"main": "In hand", "off": "Off hand", "head": "Head", "chest": "Chest", "hands": "Hands", "legs": "Legs", "feet": "Feet"}

var shop_id := ""
var selling := false
var at := 0
var n := 1
## whether the counter is what is showing
var open_now := false
## {item, price, uid, count} on the side shown
var goods: Array[Dictionary] = []

var _sides := Ui.words("", Ui.HEAD, Ui.DUST)
var _purse := Ui.words("", Ui.HEAD, Ui.GOLD)
var _rows: Array[Label] = []
var _detail := Ui.para("", Ui.HEAD, Ui.BONE)
var _said := Ui.words("", Ui.HEAD, Ui.GOLD)


func _init() -> void:
	focus_mode = Control.FOCUS_ALL
	var box := Ui.column(10)
	add_child(box)
	Ui.fill(box)
	var head := Ui.row(24)
	box.add_child(head)
	_sides.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	head.add_child(_sides)
	head.add_child(_purse)
	var middle := Ui.row(24)
	middle.size_flags_vertical = Control.SIZE_EXPAND_FILL
	box.add_child(middle)
	var plate := PanelContainer.new()
	plate.custom_minimum_size.x = 540
	middle.add_child(plate)
	var list := Ui.column(6)
	plate.add_child(list)
	for i in ROWS:
		var l := Ui.words("", 21)
		l.clip_text = true
		list.add_child(l)
		_rows.append(l)
	var card := PanelContainer.new()
	card.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	middle.add_child(card)
	_detail.size_flags_vertical = Control.SIZE_SHRINK_BEGIN
	card.add_child(_detail)
	box.add_child(_said)


func open(args: Dictionary) -> void:
	shop_id = args.get("id", shop_id)
	title = str(PeopleRules.shop_def(shop_id).name)
	open_now = true
	selling = false
	at = 0
	n = 1
	_said.text = ""
	_refresh()


func close() -> void:
	open_now = false


func first() -> Control:
	return self


func hints() -> Array:
	var out: Array = [["accept", "Sell" if selling else "Buy"], ["left", "Fewer"], ["right", "More"]]
	if PeopleRules.shop_def(shop_id).get("buys", false):
		out.append(["section_next", "Buy / Sell"])
	out.append(["back", "Leave"])
	return out


func on_menu(a: String) -> bool:
	match a:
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
			return true
		_:
			return false
	_refresh()
	menus.rehint()
	return true


func _trade() -> void:
	if goods.is_empty():
		return
	var g := goods[at]
	var many := n
	var r: Dictionary = await Game.ask("sell" if selling else "buy",
		{"shop": shop_id, "uid": g.uid, "n": many} if selling else {"shop": shop_id, "item": g.item, "n": many})
	var thing: String = GameData.item(g.item).name
	_said.text = str(r.error) if r.has("error") else "%s %s%s for %s." % ["Sold" if selling else "Bought", "%d " % many if many > 1 else "", thing, coins(g.price * many)]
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
	_purse.text = coins(crowns)
	_sides.text = ("Selling yours" if selling else "Buying theirs") if s.buys else "They only sell here."
	var top := clampi(at - ROWS / 2, 0, maxi(0, goods.size() - ROWS))
	for i in ROWS:
		var k := top + i
		var l := _rows[i]
		l.visible = k < goods.size() or (i == 0 and goods.is_empty())
		if k >= goods.size():
			l.text = "Nothing you carry that they will take."
			continue
		var g := goods[k]
		var label: String = GameData.item(g.item).name
		if selling and g.count > 1:
			label += "  x%d" % g.count
		l.text = "%s%s   ·   %s" % ["▶  " if k == at else "     ", label, coins(g.price)]
		l.add_theme_color_override("font_color", Ui.GOLD if k == at else (Ui.BONE if selling or g.price <= crowns else Color(Ui.DUST, 0.6)))
	_detail.text = _about(goods[at]) if not goods.is_empty() else ""


func _about(g: Dictionary) -> String:
	var d := GameData.item(g.item)
	var out: PackedStringArray = [str(d.name), _figures(d), "",
		"How many:  < %d >" % n, "%s:  %s" % ["You get" if selling else "Costs", coins(g.price * n)], "You carry:  %d" % Game.count(g.item)]
	if d.slot != "none":
		var worn := Game.equipped(d.slot)
		out.append("")
		out.append("%s now:  %s" % [SLOT_WORDS.get(d.slot, "Worn"), worn.get("name", "nothing")])
		if not worn.is_empty():
			out.append(_figures(worn))
	return "\n".join(out)


static func coins(c: int) -> String:
	return "1 crown" if c == 1 else "%d crowns" % c


static func _figures(d: Dictionary) -> String:
	var out: PackedStringArray = []
	for pair: Array in [["damage", "Damage"], ["defence", "Defence"], ["heal", "Heals"], ["tier", "Pick tier"]]:
		if float(d.get(pair[0], 0)) > 0 and (pair[0] != "tier" or d.get("family", "") == "pick"):
			out.append("%s %d" % [pair[1], int(d[pair[0]])])
	return ", ".join(out)
