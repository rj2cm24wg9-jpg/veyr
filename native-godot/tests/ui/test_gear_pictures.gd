extends "res://tests/controller/pad_suite.gd"
## The equipment page shows each thing's picture, and food only for a hero who can hunger (the Equipment tab of web/src/App.tsx).


## The hero as the web game has him, until the one in play can hunger.
class Hungry extends Player:
	var hunger := 71.4


func test_each_slot_has_its_picture() -> void:
	var m := await start()
	m.player.bag.from_data([{"def": "wpn_iron_axe", "count": 1, "equipped": true}, {"def": "wpn_iron_sword", "count": 1}, {"def": "arm_iron_chest", "count": 1, "equipped": true}])
	m.show_screen("gear")
	await frames(4)
	var rows := MenuFocus.buttons(page(m))
	same(rows.size(), 8, "eight slots")
	for i in rows.size():
		var slot: Array = GearScreen.SLOTS[i]
		var worn: String = m.player.bag.equipped(slot[0]).get("id", "")
		check(rows[i].icon != null and rows[i].icon == ItemIcon.of(worn if worn else slot[2]), "a picture in " + slot[1])
		same(rows[i].get_theme_color("icon_focus_color").a < 0.5, worn == "", "faint only when empty: " + slot[1])
		same(GameData.item(slot[2]).slot if i else "main", slot[0], "and of a thing that goes there")
	rows[0].pressed.emit()
	await frames(4)
	rows = MenuFocus.buttons(page(m))
	same(rows.map(func(b: Button) -> Texture2D: return b.icon), [ItemIcon.of("wpn_iron_axe"), ItemIcon.of("wpn_iron_sword")], "what fits the slot has its own")
	m.player.bag.from_data([])
	m.show_screen("")
	m.show_screen("gear")
	await frames(4)
	rows = MenuFocus.buttons(page(m))
	check(rows[0].icon == ItemIcon.of("wpn_fists") and rows[0].get_theme_color("icon_normal_color").a > 0.5, "bare fists are shown plainly")
	await stop(m)


func test_food_is_told_only_of_who_can_hunger() -> void:
	var m := await start()
	check(not GearScreen.make(m.player).numbers().contains("Food"), "no made-up figure for a hero who does not hunger")
	var him := Hungry.new()
	check(GearScreen.make(him).numbers().contains("Food 71/100"), "the web game's words and rounding: " + GearScreen.make(him).numbers())
	him.free()
	var card := ItemCard.new()
	add_child(card)
	var told := func(id: String, hungers: bool) -> String:
		card.tell({"def": id, "count": 1, "equipped": false}, [], [], hungers)
		return card._set.text
	same(told.call("cons_roast", true), "Food: fills hunger by 28", "cooked")
	same(told.call("mat_meat", true), "Food: fills hunger by 6 (raw: cook it for far more)", "raw")
	same([told.call("cons_roast", false), told.call("wpn_iron_axe", true)], ["", ""], "nothing where it means nothing")
	card.queue_free()
	await stop(m)


func test_experience_stands_beside_the_level() -> void:
	var m := await start()
	var p := m.player.progress
	var steps := GameData.level_xp
	var told := func(xp: int) -> String:
		p.xp = xp
		return GearScreen.make(m.player).numbers().get_slice("     ", 0)
	same(told.call(int(steps[1]) + 50), "Level 2 · 50 / %d XP" % (int(steps[2]) - int(steps[1])), "how far into the level, in the web game's words")
	same(told.call(int(steps[1])), "Level 2 · 0 / %d XP" % (int(steps[2]) - int(steps[1])), "a level just reached")
	same(told.call(int(steps[-1]) + 999), "Level %d · Level cap reached" % steps.size(), "and at the last")
	await stop(m)


func page(m: Node) -> Node:
	return m.hud.find_children("*", "GearScreen", true, false)[-1]
