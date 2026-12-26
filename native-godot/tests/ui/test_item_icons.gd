extends Suite
## The items' own pictures (scripts/ui/item_icon.gd) and the bar that shows them (scripts/ui/hotbar.gd), in the running game.


func said_in(box: Control) -> String:
	return " ".join(box.find_children("*", "Label", true, false).map(func(l: Label) -> String: return l.text))


func test_every_item_has_a_picture() -> void:
	var sheet := (load(ItemIcon.SHEET) as Texture2D).get_image()
	var bare: Array[String] = []
	for id: String in GameData.table("items"):
		var p := ItemIcon.of(id) as AtlasTexture
		if p == null or sheet.get_region(Rect2i(p.region)).get_used_rect().get_area() < 400:
			bare.append(id)
	check(bare.is_empty(), "drawn, each of them: %s" % [bare])
	check(ItemIcon.of("no_such_thing") == null, "and nothing for what is no item")


func test_the_bar_tells_hand_and_food() -> void:
	var m := await start()
	var bag := m.player.bag
	bag.stacks = [{"def": "wpn_stone_pick", "count": 1, "equipped": false}, {"def": "wpn_stone_knife", "count": 1, "equipped": false},
		{"def": "cons_bandage", "count": 1, "equipped": false}, {"def": "arm_stump_shield", "count": 1, "equipped": false}, {"def": "mat_wood", "count": 9, "equipped": false}] as Array[Dictionary]
	bag.changed.emit()
	await frames(2)
	var bar := m.hud._slots
	check([0, 1, 2].map(func(i: int) -> String: return said_in(bar.get_child(i))) == ["", "", "×1"], "counts as the web game writes them")
	check([3, 4, 5, 6].all(func(i: int) -> bool: return not (bar.get_child(i).get_node("Picture") as Control).visible), "the shield and the wood stay in the bag")
	check(not bar.held.is_visible_in_tree(), "empty hands have no name")
	bag.equip(0)
	bag.equip(3)
	await frames(2)
	var looks := [0, 1, 2].map(func(i: int) -> StyleBox: return (bar.get_child(i) as Control).get_theme_stylebox("panel"))
	for i in 3:
		for k in i:
			check(looks[i] != looks[k], "in hand, carried and food look different: %d, %d" % [i, k])
	check(bar.held.is_visible_in_tree() and said_in(bar.held) == "Stone Pick LB and RB switch", "what comes to hand is named: " + said_in(bar.held))
	m.player.step_hotbar(1)
	await frames(2)
	check(said_in(bar.held).begins_with("Stone Knife"), "and so is the next: " + said_in(bar.held))
	await frames(170)
	check(not bar.held.is_visible_in_tree(), "for two and a half seconds")
	bag.add("cons_bandage", 1)
	await frames(2)
	check(not bar.held.is_visible_in_tree() and said_in(bar.get_child(2)) == "×2", "other changes do not name it again")
	await stop(m)


func test_seven_pictures_at_every_text_size() -> void:
	var m := await start()
	var bag := m.player.bag
	bag.stacks.clear()
	for id: String in ["wpn_stone_pick", "wpn_stone_knife", "cons_bandage", "cons_roast", "cons_bread", "cons_draught", "wpn_copper_pick"]:
		bag.stacks.append({"def": id, "count": 1 if id.begins_with("wpn") else 40, "equipped": false})
	bag.equip(0)
	var was: int = Settings.value("hud_scale")
	for size: int in [100, 120, 140]:
		Settings.put("hud_scale", size)
		await frames(4)
		var view := get_viewport().get_visible_rect()
		for i in 7:
			var box := m.hud._slots.get_child(i) as Control
			var picture := box.get_node("Picture") as Control
			check(view.encloses(box.get_global_rect()) and box.get_global_rect().encloses(picture.get_global_rect()), "%d%%: place %d is on the screen and holds its picture" % [size, i])
			check(picture.size.x >= 36.0 and picture.size.y >= 36.0, "%d%%: large enough to know from the sofa: %s" % [size, picture.size])
	Settings.put("hud_scale", was)
	await stop(m)


func test_the_bag_shows_them() -> void:
	var m := await start()
	m.show_screen("bag")
	await frames(2)
	var rows := MenuFocus.buttons(m.hud._list)
	check(rows.size() == m.player.bag.stacks.size(), "a row for each")
	for i in rows.size():
		check(rows[i].icon == ItemIcon.of(m.player.bag.stacks[i].def), "with its own picture: " + rows[i].text)
	await stop(m)


func legend(m: Main) -> String:
	return said_in(m.hud._legend)


func test_a_uses_what_is_lit_in_the_bag() -> void:
	var m := await start()
	var p := m.player
	p.bag.stacks.clear()
	for s: Array in [["cons_bandage", 1], ["cons_roast", 1], ["wpn_stone_knife", 1], ["mat_wood", 2]]:
		p.bag.add(s[0], s[1])
	m.show_screen("bag")
	await frames(3)
	check(legend(m) == "Use Hotbar place Off hotbar Back", "a bandage is used: " + legend(m))
	await tap(JOY_BUTTON_A)
	check(p.bag.count_of("cons_bandage") == 1 and m.hud._notice.text == "Already whole.", "but not on a whole hero, and it is kept: " + m.hud._notice.text)
	p.hp = 30.0
	await tap(JOY_BUTTON_A)
	check(p.hp >= 30.0 + GameData.item("cons_bandage").heal and p.bag.count_of("cons_bandage") == 0, "one press, one bandage, that much better: %s" % p.hp)
	check(m.hud._notice.text.contains("1 of 4 healing items left"), "and how many are left: " + m.hud._notice.text)
	await frames(3)
	check(m.hud.screen == "bag" and legend(m) == "Eat Hotbar place Off hotbar Back", "the next thing is lit, and is eaten: " + legend(m))
	await tap(JOY_BUTTON_DPAD_DOWN)
	await frames(3)
	check(legend(m) == "Equip Hotbar place Off hotbar Back", "a knife is taken in hand: " + legend(m))
	await tap(JOY_BUTTON_A)
	await frames(3)
	check(p.bag.equipped("main").id == "wpn_stone_knife" and legend(m) == "Hotbar place Off hotbar Back", "and is there now: " + legend(m))
	await tap(JOY_BUTTON_DPAD_DOWN)
	await tap(JOY_BUTTON_A)
	await frames(3)
	check(p.bag.count_of("mat_wood") == 2 and legend(m) == "Back", "wood is only carried: " + legend(m))
	p.bag.stacks.clear()
	p.bag.add("cons_bandage", 1)
	p.hp = 30.0
	m.show_screen("bag")
	await frames(3)
	await tap(JOY_BUTTON_A)
	await frames(3)
	check(p.bag.stacks.is_empty() and legend(m) == "Back", "the last thing leaves an empty bag: " + legend(m))
	await stop(m)


func test_the_card_tells_of_the_lit_thing() -> void:
	var m := await start()
	var p := m.player
	p.bag.stacks.clear()
	for id: String in ["wpn_stone_knife", "wpn_cookie_blade", "arm_stump_shield", "arm_iron_shield", "mat_wood"]:
		p.bag.add(id, 1)
	p.bag.equip(0)
	p.bag.equip(3)
	m.show_screen("bag")
	await frames(3)
	var card := m.hud._item
	check(card.is_visible_in_tree() and card._name.text == "Stone Knife" and card._kind.text.ends_with("Equipped") and not card._than.visible, "the knife in hand is measured against nothing: " + said_in(card))
	await tap(JOY_BUTTON_DPAD_DOWN)
	var gain := int(GameData.item("wpn_cookie_blade").damage - GameData.item("wpn_stone_knife").damage)
	same([card._name.text, card._kind.text, card._than.text], ["Cookie's Blade", "Weapon · Damage 22", "+%d damage over your Stone Knife" % gain], "a better blade")
	same(card._does.text, GameData.item("wpn_cookie_blade").passive, "and what it does")
	same(card._than.get_theme_color("font_color"), Ui.BETTER, "better is green")
	await tap(JOY_BUTTON_DPAD_DOWN)
	check(card._than.text.contains("against your Iron Heater Shield") and card._than.get_theme_color("font_color") == Ui.WORSE, "a worse shield is red: " + card._than.text)
	await tap(JOY_BUTTON_DPAD_UP)
	await tap(JOY_BUTTON_A)
	await frames(3)
	check(card._kind.text.ends_with("Equipped") and not card._than.visible, "taken in hand, the card follows: " + said_in(card))
	m.show_screen("journal")
	await frames(2)
	check(not card.is_visible_in_tree(), "other pages have none")
	p.bag.stacks.clear()
	m.show_screen("bag")
	await frames(2)
	check(not card.is_visible_in_tree(), "nor an empty bag")
	await stop(m)


func test_no_item_makes_the_card_too_tall() -> void:
	var m := await start()
	var p := m.player
	p.bag.stacks.clear()
	p.bag.add("wpn_stone_knife", 1)
	p.bag.add("arm_iron_shield", 1)
	p.bag.equip(0)
	p.bag.equip(1)
	var was: Variant = Settings.value("hud_scale")
	for size: int in [100, 140]:
		Settings.put("hud_scale", size)
		m.show_screen("bag")
		await frames(4)
		var panel := m.hud._panel.size
		check(get_viewport().get_visible_rect().encloses(m.hud._panel.get_global_rect()), "%d%%: the bag is on the screen" % size)
		var over: Array[String] = []
		for id: String in GameData.table("items"):
			var s := {"def": id, "count": 1, "equipped": false}
			var d := GameData.item(id)
			if d.kind in ["weapon", "armour"] and not d.soulbound and not str(d.moveset).contains("pick"):
				s.mod = "heavy" if d.kind == "weapon" else "fleet" # the longest words a forge can add
			m.hud._item.tell(s, p.bag.stacks + [s] as Array[Dictionary], [], true)
			await frames(2)
			if m.hud._panel.size != panel:
				over.append("%s %s" % [id, m.hud._panel.size - panel])
		var many: Array[Dictionary] = []
		many.resize(27)
		many.fill({"def": "cons_bandage", "count": 1, "equipped": false})
		m.hud._kinds.kind = "consumables"
		m.hud._kinds.tell(many)
		check(m.hud._kinds.get_combined_minimum_size().x <= m.hud._list_room.x, "%d%%: the longest name of a kind has room" % size)
		check(over.is_empty(), "%d%%: the panel keeps its size whatever is lit: %s" % [size, over])
	Settings.put("hud_scale", was)
	await stop(m)


func test_a_thing_is_put_on_the_hotbar() -> void:
	var m := await start()
	var bag := m.player.bag
	bag.stacks.clear()
	# seven for the bar, with wood, a shield and flint among them; then the knife, a sword, and tin
	for id: String in ["wpn_stone_pick", "mat_wood", "wpn_copper_pick", "wpn_iron_pick", "arm_stump_shield", "wpn_iron_axe", "wpn_iron_mace", "mat_flint", "wpn_iron_spear", "cons_bandage", "wpn_stone_knife", "wpn_copper_sword", "mat_tin"]:
		check(bag.add(id, 1) == 1, "room for " + id)
	bag.equip(0)
	same(bag.bar(), ["wpn_stone_knife", "wpn_copper_sword", "wpn_iron_mace", "wpn_iron_spear", "wpn_stone_pick", "wpn_copper_pick", "wpn_iron_pick"], "seven in the web game's order, weapons before picks, and none that is only carried or worn")
	var was := bag.to_data()
	var card := m.hud._item
	m.show_screen("bag")
	await frames(3)
	for i in 5:
		await tap(JOY_BUTTON_DPAD_DOWN)
	same([card._name.text, card._where.text, legend(m)], ["Iron Axe", "Not on the hotbar", "Equip Put on hotbar Back"], "the eighth")
	await tap(JOY_BUTTON_DPAD_LEFT)
	check(not bag.bar().has("wpn_iron_axe"), "it has no place to move from")
	await tap(JOY_BUTTON_X)
	await frames(3)
	same([bag.bar().slice(5), card._name.text, card._where.text, legend(m)], [["wpn_copper_pick", "wpn_iron_axe"], "Iron Axe", "Hotbar, place 7", "Equip Hotbar place Off hotbar Back"], "X puts it on the last place of a full bar, still lit")
	check((m.hud._slots.get_child(6).get_node("Picture") as TextureRect).texture == ItemIcon.of("wpn_iron_axe"), "and the bar in play has it")
	await tap(JOY_BUTTON_DPAD_LEFT)
	await frames(3)
	same([bag.bar().slice(5), card._where.text], [["wpn_iron_axe", "wpn_copper_pick"], "Hotbar, place 6"], "left changes places")
	axis(JOY_AXIS_LEFT_X, -1.0)
	await frames(2)
	axis(JOY_AXIS_LEFT_X, -0.9)
	await frames(2)
	same(bag.bar().slice(4), ["wpn_iron_axe", "wpn_stone_pick", "wpn_copper_pick"], "one push of the stick is one place")
	axis(JOY_AXIS_LEFT_X, 0.0)
	await frames(3)
	same(bag.to_data(), was, "the bag itself is as it was, and so is the hand")
	m.hud._light(bag.stacks.size() - 1)
	await frames(2)
	var bar := bag.bar()
	await tap(JOY_BUTTON_DPAD_LEFT)
	await tap(JOY_BUTTON_X)
	await frames(3)
	same([bag.bar(), card._name.text, card._where.text, legend(m)], [bar, "Tin Ore", "Only weapons, tools and consumables go on the hotbar.", "Back"], "tin is no thing for the bar, and it says why")
	check(m.hud.screen == "bag", "and X did nothing else")
	await stop(m)


## The cases of hotbar.test.ts in the web game: a place cleared on purpose stays empty, one that ran out is filled.
func test_a_place_is_left_empty() -> void:
	var m := await start()
	var p := m.player
	var bag := p.bag
	bag.stacks.clear()
	for id: String in ["wpn_stone_pick", "wpn_stone_knife", "cons_bandage"]:
		bag.add(id, 1)
	bag.equip(0)
	m.show_screen("bag")
	await frames(3)
	await tap(JOY_BUTTON_DPAD_DOWN)
	await tap(JOY_BUTTON_X)
	await frames(3)
	same([bag.bar(), m.hud._item._where.text, legend(m)], [["", "wpn_stone_pick", "cons_bandage", "", "", "", ""], "Not on the hotbar", "Equip Put on hotbar Back"], "the knife is off, and nothing moves up")
	m.show_screen("")
	await frames(2)
	var shown := range(7).map(func(i: int) -> bool: return (m.hud._slots.get_child(i).get_node("Picture") as Control).visible)
	same(shown, [false, true, true, false, false, false, false], "the bar in play has the gap")
	p.step_hotbar(1)
	check(bag.equipped("main").id == "wpn_stone_pick", "RB does not reach what is off the bar")
	bag.add("wpn_copper_sword", 1)
	same(bag.bar()[0], "", "a new find does not take the empty place")
	bag.take("cons_bandage")
	same(bag.bar(), ["", "wpn_stone_pick", "wpn_stone_knife", "", "", "", ""], "the place of what ran out goes to the next without one")
	bag.add("cons_bandage", 1)
	same(bag.bar(), ["", "wpn_stone_pick", "cons_bandage", "", "", "", ""], "and back, when there is one again")
	# kept
	var kept: Dictionary = JSON.parse_string(JSON.stringify(p.to_data()))
	bag.on_off_bar("cons_bandage")
	p.from_data(kept)
	same(bag.bar(), ["", "wpn_stone_pick", "cons_bandage", "", "", "", ""], "a save keeps the empty place")
	kept.erase("bar")
	p.from_data(kept)
	same(bag.bar(), ["wpn_stone_knife", "wpn_copper_sword", "wpn_stone_pick", "cons_bandage", "", "", ""], "a save from before has no choice in it, and the bar fills itself")
	bag.choose([3.0, "wpn_none", "mat_wood", "wpn_stone_knife", "wpn_stone_knife"])
	same(bag.places, ["", "", "", "wpn_stone_knife", "", "", ""], "nonsense in a save is an empty place")
	bag.on_off_bar("wpn_stone_knife")
	same(bag.bar(), ["", "", "", "", "", "", ""], "all seven may be empty")
	p.step_hotbar(1)
	p.step_hotbar(-1)
	check(bag.equipped("main").id == "wpn_stone_pick", "and LB and RB do nothing then")
	bag.on_off_bar("wpn_copper_sword")
	p.step_hotbar(-1)
	same([bag.bar()[0], bag.equipped("main").id], ["wpn_copper_sword", "wpn_copper_sword"], "what is put on goes to the first empty place, and LB finds it")
	m._begin_again()
	await frames(3)
	check(bag.places.is_empty() and bag.bar()[0] != "", "a new journey has a bar that fills itself")
	await stop(m)


## deriveHotbar of the web game, read from it: weapons, picks, axes, what heals, the rest.
func test_the_bar_fills_itself_as_the_web_games() -> void:
	var bag := Inventory.new()
	for id: String in ["cons_roast", "cons_bandage", "wpn_iron_axe", "wpn_iron_pick", "mat_wood", "wpn_stone_pick", "wpn_copper_sword"]:
		bag.add(id, 1)
	var fresh: Array[String] = ["wpn_copper_sword", "wpn_stone_pick", "wpn_iron_pick", "wpn_iron_axe", "cons_bandage", "cons_roast", ""]
	same(bag.bar(), fresh, "whatever the order in the bag")
	bag.equip(2)
	same(bag.bar(), fresh, "what is taken in hand moves nothing")
	bag.add("wpn_stone_knife", 1)
	same(bag.bar().slice(0, 2), ["wpn_stone_knife", "wpn_copper_sword"], "a new weapon goes among the weapons, the lowest tier first")


## bagCategory.test.ts of the web game, and LT and RT as its padMenu.ts has them.
func test_the_bag_is_narrowed_to_a_kind() -> void:
	same(["wpn_graveiron_sword", "arm_gi_chest", "cons_bandage", "mat_wood", "mat_steel", "key_crown_shard", "trk_hound_bell"].map(BagKinds.of),
		["weapons", "armour", "consumables", "resources", "materials", "quest", "misc"], "each to its kind")
	var m := await start()
	var bag := m.player.bag
	bag.stacks.clear()
	for id: String in ["mat_wood", "wpn_stone_pick", "mat_copper", "cons_bandage", "wpn_stone_knife"]:
		bag.add(id, 1)
	m.show_screen("bag")
	await frames(3)
	var rows := func() -> Array: return MenuFocus.buttons(m.hud._list).map(func(b: Button) -> String: return b.text.get_slice("  ", 0))
	var tall := m.hud._panel.size
	same([rows.call().size(), m.hud._kinds.kind], [5, "all"], "all of it at first")
	await pull(JOY_AXIS_TRIGGER_RIGHT)
	same([rows.call(), m.hud._item._name.text, m.hud._kinds._chips.weapons.text], [["Stone Pick", "Stone Knife"], "Stone Pick", "Weapons  2"], "RT: weapons")
	await tap(JOY_BUTTON_DPAD_DOWN)
	await tap(JOY_BUTTON_X)
	await frames(3)
	check(not bag.bar().has("wpn_stone_knife") and m.hud._item._name.text == "Stone Knife", "X means the lit row, not the same row of the whole bag")
	await tap(JOY_BUTTON_X)
	await tap(JOY_BUTTON_DPAD_RIGHT)
	await frames(3)
	check(bag.bar()[1] == "wpn_stone_knife" and m.hud._item._name.text == "Stone Knife", "so do left and right: %s" % [bag.bar()])
	await tap(JOY_BUTTON_A)
	await frames(3)
	check(bag.equipped("main").id == "wpn_stone_knife" and m.hud._item._name.text == "Stone Knife", "and A")
	await pull(JOY_AXIS_TRIGGER_RIGHT)
	same([rows.call(), m.hud._item.visible, legend(m), m.hud._panel.size], [[], false, "Back", tall], "no armour, and the page is as large")
	check(said_in(m.hud._list) == "Nothing of this kind.", "it says so")
	await tap(JOY_BUTTON_X)
	check(m.hud.screen == "bag", "X on nothing does nothing")
	await pull(JOY_AXIS_TRIGGER_LEFT)
	await pull(JOY_AXIS_TRIGGER_LEFT)
	await pull(JOY_AXIS_TRIGGER_LEFT)
	same(m.hud._kinds.kind, "misc", "LT goes back, and round")
	await tap(JOY_BUTTON_B)
	m.show_screen("bag")
	await frames(3)
	same([m.hud._kinds.kind, rows.call().size()], ["all", 5], "opened again it shows all")
	await tap(JOY_BUTTON_B)
	check(Pad.also.is_empty(), "and the triggers are the sword's and the shield's again")
	await stop(m)


func pull(trigger: JoyAxis) -> void:
	axis(trigger, 1.0)
	await frames(3)
	axis(trigger, 0.0)
	await frames(3)
