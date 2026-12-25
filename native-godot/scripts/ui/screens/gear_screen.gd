extends MenuScreen
## What is worn, the hero's numbers, and for the slot that is chosen everything carried that fits it, better or worse.

const SLOTS := [["main", "Hand"], ["off", "Off hand"], ["head", "Head"], ["chest", "Chest"], ["hands", "Hands"], ["legs", "Legs"], ["feet", "Feet"], ["trinket", "Trinket"]]

var _rows: Array[Button] = []
var _icons: Array[ItemIcon] = []
var _names: Array[Label] = []
var _choices: Array[Button] = []
var _marks: Array[Label] = []
var _uids: Array[String] = []
var _stats := Ui.para("", Ui.BODY, Ui.BONE)
var _card := ItemCard.new()
var _none := Ui.para("", Ui.BODY, Ui.DUST)
var _slot := 0


func _init() -> void:
	title = "Gear"
	var row := Ui.row(18)
	add_child(row)
	Ui.fill(row)
	var worn := Ui.column(4)
	worn.custom_minimum_size.x = 316
	row.add_child(worn)
	for i in SLOTS.size():
		var b := _row(46)
		b.focus_entered.connect(_pick_slot.bind(i))
		b.pressed.connect(func() -> void:
			if _choices[0].visible:
				_choices[0].grab_focus())
		var icon := ItemIcon.make(34)
		var words := Ui.words("", Ui.BODY)
		words.clip_text = true
		words.size_flags_horizontal = SIZE_EXPAND_FILL
		_inside(b, [icon, words])
		_rows.append(b)
		_icons.append(icon)
		_names.append(words)
		worn.add_child(b)
	var mid := Ui.column(6)
	mid.custom_minimum_size.x = 330
	row.add_child(mid)
	mid.add_child(Ui.words("In your bag", Ui.BODY, Ui.GOLD))
	var list := Ui.column(4)
	mid.add_child(Ui.scroll(list))
	list.add_child(_none)
	for i in Inventory.SLOTS:
		var b := _row(50)
		var icon := ItemIcon.make(34)
		var words := Ui.words("", Ui.BODY)
		words.clip_text = true
		words.size_flags_horizontal = SIZE_EXPAND_FILL
		var mark := Ui.words("", Ui.BODY, Ui.BETTER, Ui.BOLD)
		_inside(b, [icon, words, mark])
		b.set_meta("icon", icon)
		b.set_meta("words", words)
		b.focus_entered.connect(func() -> void: _tell(_uids[i]))
		b.pressed.connect(func() -> void: _wear(_uids[i]))
		_choices.append(b)
		_marks.append(mark)
		_uids.append("")
		list.add_child(b)
	var right := Ui.column(8)
	right.size_flags_horizontal = SIZE_EXPAND_FILL
	row.add_child(right)
	var plate := PanelContainer.new()
	right.add_child(plate)
	plate.add_child(_stats)
	var plate2 := PanelContainer.new()
	plate2.size_flags_vertical = SIZE_EXPAND_FILL
	right.add_child(plate2)
	plate2.add_child(_card)


func _row(tall: float) -> Button:
	var b := Button.new()
	b.custom_minimum_size.y = tall
	b.clip_contents = true
	return b


func _inside(b: Button, parts: Array) -> void:
	var h := Ui.row(10)
	for c: Control in parts:
		h.add_child(c)
	b.add_child(h)
	h.set_anchors_and_offsets_preset(PRESET_FULL_RECT, PRESET_MODE_MINSIZE, 6)


func _ready() -> void:
	Events.view_changed.connect(func(_w: String) -> void:
		if visible:
			_draw_gear())


func open(args: Dictionary) -> void:
	if not args.has("again"):
		_slot = 0
	_draw_gear()


func first() -> Control:
	return _rows[_slot]


func hints() -> Array:
	var at := get_viewport().gui_get_focus_owner()
	if at in _choices:
		return [["accept", "Wear" if _slot > 0 else "Hold"], ["back", "Back to the slots"]]
	return [["accept", "Choose"], ["use", "Take off" if not Game.equipped(SLOTS[_slot][0]).is_empty() else ""]]


func on_menu(a: String) -> bool:
	var at := get_viewport().gui_get_focus_owner()
	if a == "back" and at in _choices:
		_rows[_slot].grab_focus()
		return true
	if a == "left" and at in _choices:
		_rows[_slot].grab_focus()
		return true
	if a == "right" and at in _rows:
		if _choices[0].visible:
			_choices[0].grab_focus()
		return true
	if a == "use" and at in _rows:
		for s: Dictionary in Game.items():
			if s.equipped and GameData.item(s.def).get("slot", "") == SLOTS[_slot][0]:
				_answer(await Game.ask("take_off", {"uid": s.uid}))
				break
		return true
	return false


func _pick_slot(i: int) -> void:
	_slot = i
	_draw_gear()
	if menus.screen == "gear":
		menus.rehint()


func _wear(uid: String) -> void:
	_answer(await Game.ask("equip", {"uid": uid}))
	_rows[_slot].grab_focus()


func _answer(r: Dictionary) -> void:
	if r.has("error"):
		Game.say(r.error, "bad")


func _tell(uid: String) -> void:
	for s: Dictionary in Game.items():
		if s.uid == uid:
			_card.show_item(s.def, s.equipped)
	menus.rehint()


func _draw_gear() -> void:
	var items := Game.items()
	for i in SLOTS.size():
		var d := Game.equipped(SLOTS[i][0])
		_icons[i].show_item(d.get("id", ""))
		_names[i].text = str(d.get("name", "%s: nothing" % SLOTS[i][1]))
		_names[i].add_theme_color_override("font_color", Ui.rarity(d) if not d.is_empty() else Ui.DUST)
	var n := 0
	for s: Dictionary in items:
		var d := GameData.item(s.def)
		if s.equipped or d.get("slot", "") != SLOTS[_slot][0]:
			continue
		var b := _choices[n]
		(b.get_meta("icon") as ItemIcon).show_item(s.def)
		(b.get_meta("words") as Label).text = d.name
		var c := GearMath.compare(s.def, items)
		_marks[n].text = {"up": "Better", "down": "Worse"}.get(c.get("tone", ""), "Same")
		_marks[n].add_theme_color_override("font_color", GearMath.tone(c.get("tone", "")))
		_uids[n] = s.uid
		b.visible = true
		n += 1
	for i in range(n, _choices.size()):
		_choices[i].visible = false
	_none.visible = n == 0
	_none.text = "Nothing else you carry goes on your %s." % str(SLOTS[_slot][1]).to_lower()
	_card.show_item(Game.equipped(SLOTS[_slot][0]).get("id", ""), true, "%s: nothing" % SLOTS[_slot][1])
	var v := Game.view
	var hand := Game.equipped("main")
	_stats.text = "%s, level %d\nHealth %d of %d\nStamina %d\nDamage %d    Defence %d" % [v.get("name", ""), Game.level(),
		int(Game.hero.hp if Game.hero else v.get("hp", 0)), int(v.get("max_hp", 100)), int(v.get("max_stamina", 100)),
		int(hand.get("damage", GameData.item("wpn_fists").get("damage", 0))), GearMath.defence(items)]
