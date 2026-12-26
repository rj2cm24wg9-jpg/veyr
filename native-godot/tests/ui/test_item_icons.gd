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
	check(legend(m) == "Use Hotbar place Back", "a bandage is used: " + legend(m))
	await tap(JOY_BUTTON_A)
	check(p.bag.count_of("cons_bandage") == 1 and m.hud._notice.text == "Already whole.", "but not on a whole hero, and it is kept: " + m.hud._notice.text)
	p.hp = 30.0
	await tap(JOY_BUTTON_A)
	check(p.hp >= 30.0 + GameData.item("cons_bandage").heal and p.bag.count_of("cons_bandage") == 0, "one press, one bandage, that much better: %s" % p.hp)
	check(m.hud._notice.text.contains("1 of 4 healing items left"), "and how many are left: " + m.hud._notice.text)
	await frames(3)
	check(m.hud.screen == "bag" and legend(m) == "Eat Hotbar place Back", "the next thing is lit, and is eaten: " + legend(m))
	await tap(JOY_BUTTON_DPAD_DOWN)
	await frames(3)
	check(legend(m) == "Equip Hotbar place Back", "a knife is taken in hand: " + legend(m))
	await tap(JOY_BUTTON_A)
	await frames(3)
	check(p.bag.equipped("main").id == "wpn_stone_knife" and legend(m) == "Hotbar place Back", "and is there now: " + legend(m))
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
			m.hud._item.tell(s, p.bag.stacks + [s] as Array[Dictionary], [])
			await frames(2)
			if m.hud._panel.size != panel:
				over.append("%s %s" % [id, m.hud._panel.size - panel])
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
	var bar := func() -> Array: return bag.bar().map(func(i: int) -> String: return bag.stacks[i].def)
	same(bar.call(), ["wpn_stone_pick", "wpn_copper_pick", "wpn_iron_pick", "wpn_iron_axe", "wpn_iron_mace", "wpn_iron_spear", "cons_bandage"], "seven, and none that is only carried or worn")
	var card := m.hud._item
	m.show_screen("bag")
	await frames(3)
	for i in 10:
		await tap(JOY_BUTTON_DPAD_DOWN)
	same([card._name.text, card._where.text], ["Stone Knife", "Not on the hotbar"], "the eighth of its kind")
	await tap(JOY_BUTTON_DPAD_LEFT)
	await frames(3)
	same([bar.call().slice(5), card._name.text, card._where.text], [["wpn_iron_spear", "wpn_stone_knife"], "Stone Knife", "Hotbar, place 7"], "one push puts it on the last place, still lit")
	check((m.hud._slots.get_child(6).get_node("Picture") as TextureRect).texture == ItemIcon.of("wpn_stone_knife"), "and the bar in play has it")
	await tap(JOY_BUTTON_DPAD_LEFT)
	await frames(3)
	same([bar.call().slice(5), card._where.text], [["wpn_stone_knife", "wpn_iron_spear"], "Hotbar, place 6"], "and further along")
	axis(JOY_AXIS_LEFT_X, -1.0)
	await frames(2)
	axis(JOY_AXIS_LEFT_X, -0.9)
	await frames(2)
	same(bar.call().slice(4), ["wpn_stone_knife", "wpn_iron_mace", "wpn_iron_spear"], "one push of the stick is one place, over the flint between")
	axis(JOY_AXIS_LEFT_X, 0.0)
	await frames(3)
	check(bag.equipped("main").id == "wpn_stone_pick", "what is in the hand stays there")
	var kept := Inventory.new()
	kept.from_data(bag.to_data())
	same(kept.stacks, bag.stacks, "a save keeps the places")
	for i in 3:
		await tap(JOY_BUTTON_DPAD_RIGHT)
		await frames(3)
	same([bar.call().slice(4), card._name.text, card._where.text, legend(m)], [["wpn_iron_mace", "wpn_iron_spear", "cons_bandage"], "Stone Knife", "Not on the hotbar", "Equip Hotbar place Back"], "right from the last place is off the bar, and the next takes it")
	var was := bag.to_data()
	await tap(JOY_BUTTON_DPAD_RIGHT)
	same(bag.to_data(), was, "and no further")
	m.hud._light(bag.stacks.size() - 1)
	await frames(2)
	await tap(JOY_BUTTON_DPAD_LEFT)
	await frames(3)
	same([bag.to_data(), card._name.text, card._where.text, legend(m)], [was, "Tin Ore", "Only weapons, tools and consumables go on the hotbar.", "Back"], "tin is no thing for the bar, and it says why")
	bag.stacks.append({"def": "cons_bandage", "count": 2, "equipped": false})
	same([bag.bar().size(), bag.step_to(bag.stacks.size() - 1, -1), bar.call().count("cons_bandage")], [7, -1, 1], "a second heap of the same has no second place")
	await stop(m)
