extends "res://tests/controller/pad_suite.gd"
## A forge turns out a better piece than the recipe promised a quarter of the time, as in the web game (vm_craft and MODIFIERS
## in web/src/game/data/items.ts): it is stronger, called by another name, and stays so in a save.


func recipe(out: String) -> Dictionary:
	return GameData.rows("recipes").filter(func(r: Dictionary) -> bool: return r.out == out)[0]


func made(out: String) -> Dictionary:
	var bag := Inventory.new()
	for i: Dictionary in recipe(out).inputs:
		bag.stacks.append({"def": i.id, "count": int(i.n), "equipped": false})
	same(bag.craft(recipe(out)), "", "made")
	return bag.stacks[-1]


func test_a_quarter_come_out_better() -> void:
	seed(7)
	var got := {}
	for i in 600:
		var m: String = made("wpn_iron_sword").get("mod", "")
		got[m] = got.get(m, 0) + 1
	near(1.0 - got[""] / 600.0, 0.25, 0.05, "a quarter of 600 swords")
	var kinds := got.keys()
	kinds.sort()
	same(kinds, ["", "balanced", "heavy", "keen"], "with a weapon's modifiers")
	check(kinds.all(func(k: String) -> bool: return k == "" or got[k] > 25), "each as likely: %s" % got)
	for out: String in ["wpn_iron_pick", "wpn_stone_hatchet"]:
		var plain := true
		for i in 60:
			plain = plain and not made(out).has("mod")
		check(plain, "never " + out + ": a pick, or made at the bench")


func test_names_and_saves() -> void:
	same(["keen", "", "gone"].map(func(m: String) -> String: return Inventory.name_of({"def": "wpn_iron_sword", "mod": m})), ["Keen Iron Sword", "Iron Sword", "Iron Sword"], "in front")
	same(Inventory.name_of({"def": "arm_iron_chest", "mod": "fleet"}), GameData.item("arm_iron_chest").name + " of the Fleet", "or behind")
	var bag := Inventory.new()
	var was := [{"def": "wpn_iron_sword", "count": 1, "equipped": true, "mod": "keen"}, {"def": "mat_wood", "count": 3, "equipped": false}]
	bag.from_data(was)
	same(bag.to_data(), was, "a save keeps it, and has nothing new for what has none")
	bag.from_data([{"def": "wpn_iron_sword", "count": 1, "mod": 4}])
	check(not bag.stacks[0].has("mod"), "nonsense in a save is no modifier")
	bag.from_data([{"def": "wpn_iron_sword", "count": 1, "mod": "keen"}, {"def": "wpn_iron_axe", "count": 1}])
	same(Home.storable(bag), ["wpn_iron_axe"], "a chest takes only plain ones: it would forget the modifier")


func test_they_do_what_they_say() -> void:
	var m := await start()
	var f: SliceFoe = get_tree().get_nodes_in_group("foes")[0]
	f.max_hp = 9000.0
	f.set_physics_process(false)
	f.global_position = m.player.global_position + m.player.forward() * 1.4
	var hold := func(mod: String) -> void:
		m.player.bag.from_data([{"def": "wpn_iron_sword", "count": 1, "equipped": true, "mod": mod}])
	var damage: float = GameData.item("wpn_iron_sword").damage
	for mod: Array in [["", 1.0], ["keen", 1.1], ["heavy", 1.18]]:
		hold.call(mod[0])
		f.hp = 9000.0
		m.player.strike()
		near(9000.0 - f.hp, damage * mod[1], 0.51, "a blow, " + mod[0])
	f.global_position += Vector3(0, 0, 60)
	var cost: float = GameData.item("wpn_iron_sword").stamLight
	for mod: Array in [["", 1.0], ["heavy", 1.12], ["balanced", 0.85]]:
		hold.call(mod[0])
		m.player.stamina = m.player.progress.max_stamina() # full, so that none comes back before the swing
		m.player._swing = 0.0
		axis(JOY_AXIS_TRIGGER_RIGHT, 1.0)
		await frames(3)
		axis(JOY_AXIS_TRIGGER_RIGHT, 0.0)
		near(m.player.progress.max_stamina() - m.player.stamina, cost * mod[1], 0.01, "a swing, " + mod[0])
		await frames(40)
	m.player.bag.from_data([{"def": "arm_iron_chest", "count": 1, "equipped": true, "mod": "sturdy"}])
	near(m.player._defence(), GameData.item("arm_iron_chest").defence + 2.0, 0.01, "sturdy: 2 more defence")
	same(GearMath.defence(m.player.bag.stacks), int(GameData.item("arm_iron_chest").defence) + 2, "and the equipment page counts them")
	m.player.bag.from_data([{"def": "arm_iron_chest", "count": 1, "equipped": true, "mod": "fleet"}])
	m.player.stamina = 10.0
	m.player._tired = 0.0
	await frames(30)
	near(m.player.stamina, 10.0 + 16.0 * 1.1, 0.7, "of the Fleet: stamina a tenth faster")
	await stop(m)


func test_they_are_told() -> void:
	var m := await start()
	m.player.bag.from_data([{"def": "wpn_iron_axe", "count": 1, "equipped": true, "mod": "heavy"}, {"def": "wpn_iron_sword", "count": 1, "mod": "keen"}])
	await frames(3)
	var was: int = Settings.value("hud_scale")
	for size: int in [100, 140]:
		Settings.put("hud_scale", size)
		m.show_screen("bag")
		await frames(4)
		m.hud._light(1)
		await frames(3)
		var tall: Vector2 = m.hud._panel.size
		same([m.hud._item._name.text, m.hud._item._does.text], ["Keen Iron Sword", "+10% damage"], "the card, %d%%" % size)
		m.hud._light(0)
		await frames(3)
		check(MenuFocus.buttons(m.hud._list)[0].text.begins_with("Heavy Iron Axe"), "and the row")
		same(m.hud._item._does.text, "+18% damage; swings cost 12% more stamina\n" + str(GameData.item("wpn_iron_axe").passive), "what the axe does by itself is told too")
		same(m.hud._panel.size, tall, "in as much room")
		m.show_screen("")
	Settings.put("hud_scale", was)
	m.show_screen("gear")
	await frames(4)
	check("\n".join(m.hud.find_children("*", "Label", true, false).map(func(l: Label) -> String: return l.text)).contains("Heavy Iron Axe"), "the equipment page calls it so")
	await stop(m)
