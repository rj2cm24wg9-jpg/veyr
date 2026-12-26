class_name GearScreen
extends MenuPage
## What is worn in the eight slots with the hero's numbers (the Equipment tab of web/src/App.tsx), and for one slot everything
## carried that goes there, better or worse. As in the web game, a thing is changed for another and never just taken off.

## The slot, its name, and the picture that stands there faintly while it is empty (SLOT_GHOST in web/src/App.tsx).
const SLOTS := [["main", "Main", "wpn_fists"], ["off", "Off", "arm_oak_shield"], ["head", "Head", "arm_leather_head"],
	["chest", "Chest", "arm_leather_chest"], ["hands", "Hands", "arm_leather_hands"], ["legs", "Legs", "arm_leather_legs"],
	["feet", "Feet", "arm_leather_feet"], ["trinket", "Trinket", "trk_home_amethyst_ring"]]
const FAINT := Color(1, 1, 1, 0.25)

var player: Player
## The slot being looked into, or -1 for all of them.
var slot := -1


static func make(who: Player) -> GearScreen:
	var s := GearScreen.new()
	s.player = who
	return s


func _ready() -> void:
	add_theme_constant_override("separation", 6)
	size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_show(0)


func title() -> String:
	return "Equipment" if slot < 0 else "Equipment: " + SLOTS[slot][1]


func hints() -> Array:
	return super() if slot < 0 or not _fits().is_empty() else [[1, "Escape", "Back"]]


func takes(a: String) -> bool:
	if slot >= 0 and (a == "dodge" or a == "pause" and not Pad.using_pad): # B, or Esc
		_look_into(-1)
		return true
	return false


func _look_into(which: int) -> void:
	var from := slot
	slot = which
	_show(maxi(0, from) if which < 0 else 0)
	turned.emit()


func _wear(at: int) -> void:
	player.bag.equip(at)
	_look_into(-1)


## Where in the bag the things for this slot are.
func _fits() -> Array[int]:
	var out: Array[int] = []
	for i in player.bag.stacks.size():
		if GameData.item(player.bag.stacks[i].def).get("slot", "none") == SLOTS[slot][0]:
			out.append(i)
	return out


func _show(lit: int) -> void:
	drawn.emit(true)
	for c in get_children():
		remove_child(c)
		c.queue_free()
	if slot < 0:
		_worn()
	else:
		_choices()
	var rows := MenuFocus.buttons(self)
	MenuFocus.chain(rows)
	if not rows.is_empty():
		rows[clampi(lit, 0, rows.size() - 1)].grab_focus()
	drawn.emit(false)


func _worn() -> void:
	_text(numbers())
	for id: String in player.bag.whole_sets():
		var whole: Dictionary = GameData.table("set_bonus")[id]
		_text("%s: %s" % [whole.name, whole.text], Ui.BETTER)
	for i in SLOTS.size():
		var on := player.bag.stacks.filter(func(s: Dictionary) -> bool: return s.equipped and GameData.item(s.def).get("slot", "") == SLOTS[i][0])
		var none := "Fists" if SLOTS[i][0] == "main" else "Empty"
		var b := row(SLOTS[i][1], none if on.is_empty() else Inventory.name_of(on[0]), Ui.DUST if on.is_empty() else Ui.BONE, _look_into.bind(i))
		ItemIcon.on(b, SLOTS[i][2] if on.is_empty() else on[0].def)
		if on.is_empty() and SLOTS[i][0] != "main": # bare fists are what is in hand, not nothing
			for how: String in ["normal", "focus", "hover", "pressed", "hover_pressed"]:
				b.add_theme_color_override("icon_%s_color" % how, FAINT)
		add_child(b)


func numbers() -> String:
	var p := player.progress
	var hand: Dictionary = player.bag.equipped("main")
	# only a hero who can hunger has a figure to show
	var food := "     Food %d/%d" % [roundi(player.get("hunger")), int(GameData.table("hunger").hunger.HUNGER_MAX)] if "hunger" in player else ""
	var far := XpRow.counted(p) if p.level() < GameData.level_xp.size() else "Level cap reached" # xpLabel's title
	return "Level %d · %s     Health %d/%d     Stamina %d/%d%s\nDamage %d     Defence %d     Carry weight %d/%d     Crowns %d" % [
		p.level(), far, ceili(player.hp), p.max_hp(), ceili(player.stamina), p.max_stamina(), food,
		int((hand if hand else GameData.item("wpn_fists")).get("damage", 0)), GearMath.defence(player.bag.stacks),
		player.bag.load_used(), GameData.load_limit, p.crowns]


func _choices() -> void:
	var fits := _fits()
	if fits.is_empty():
		_text("Nothing you carry goes here.")
	for i in fits:
		var s: Dictionary = player.bag.stacks[i]
		# against everything but itself: a second pick of the same kind opens the same rock
		var than := GearMath.compare(s.def, player.bag.stacks.filter(func(o: Dictionary) -> bool: return not is_same(o, s)))
		var b := row(Inventory.name_of(s), "Worn" if s.equipped else {"up": "Better", "down": "Worse"}.get(than.get("tone", ""), "Same"),
			Ui.GOLD if s.equipped else {"up": Ui.BETTER, "down": Ui.WORSE}.get(than.get("tone", ""), Ui.DUST), _wear.bind(i))
		if not s.equipped and than:
			b.text += "\n" + str(than.text)
		if Inventory.mod(s):
			b.text += "\n" + str(Inventory.mod(s).text)
		ItemIcon.on(b, s.def)
		add_child(b)


func _text(text: String, color := Ui.BONE) -> void:
	var l := Label.new()
	l.add_theme_color_override("font_color", color)
	l.text = text
	l.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	add_child(l)
