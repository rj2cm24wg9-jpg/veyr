extends Suite
## Corrin's stall, played with the controller: talk to him, buy, sell, and what he will not take. Prices are the web game's.


func _at_corrin(m: Main) -> void:
	await frames(5)
	var him: Villager = m.story.people.corrin
	for i in 200:
		var at := him.global_position
		m.player.set_down(at + Vector3(0, 0, 1.2), 0.0)
		await frames(2)
		if str(m._near().get("label", "")).contains("Corrin"):
			break
	await tap(JOY_BUTTON_X)
	for i in 6:
		if m.hud.screen != "":
			break
		m.player.set_down(him.global_position + Vector3(0, 0, 1.2), 0.0)
		await frames(3)
		await tap(JOY_BUTTON_X)
	await frames(3)


func _row(m: Main, word: String) -> int:
	var rows := MenuFocus.buttons(m.hud._list)
	for i in rows.size():
		if rows[i].text.contains(word):
			return i
	return -1


func test_trading_with_corrin() -> void:
	var m := await start()
	JourneyAid.past_tanic()
	JourneyAid.empty()
	JourneyAid.give("coin_crown", 50)
	JourneyAid.give("mat_copper", 3)
	JourneyAid.give("mat_leather", 4)
	await _at_corrin(m)
	same(m.hud.screen, "shop", "his stall opens after his words")
	check(m.hud._title.text.contains("Corrin's Stall"), "under its name")
	same(MenuFocus.buttons(m.hud._list).size(), GameData.shop("hf_corrin").stock.size(), "all he sells")
	var price := int(GameData.item("cons_bandage").value)
	var had: int = m.player.progress.crowns
	same(_row(m, GameData.item("cons_bandage").name), 0, "a bandage is lit first")
	await tap(JOY_BUTTON_A)
	await frames(3)
	same([Game.count("cons_bandage"), m.player.progress.crowns], [1, had - price], "A buys one for its price")
	same(m.hud.screen, "shop", "and the page stays")
	await tap(JOY_BUTTON_RIGHT_SHOULDER)
	await frames(3)
	check(m.hud._title.text.contains("Sell"), "RB turns to what he buys")
	var each := int(floorf(float(GameData.item("mat_leather").value) * 0.3 + 1e-9))
	check(each >= 1, "leather is worth something to him")
	MenuFocus.buttons(m.hud._list)[_row(m, GameData.item("mat_leather").name)].grab_focus()
	had = m.player.progress.crowns
	await tap(JOY_BUTTON_A)
	await frames(3)
	same([Game.count("mat_leather"), m.player.progress.crowns], [3, had + each], "A sells one")
	await tap(JOY_BUTTON_X)
	await frames(3)
	same([Game.count("mat_leather"), m.player.progress.crowns], [0, had + each * 4], "X sells the rest")
	same(m.hud.screen, "shop", "and it is still his page")
	await tap(JOY_BUTTON_B)
	await frames(3)
	same(m.hud.screen, "", "B leaves")
	await stop(m)


func test_what_he_will_not_do() -> void:
	var m := await start()
	JourneyAid.past_tanic()
	JourneyAid.empty()
	JourneyAid.give("wpn_stone_knife")
	JourneyAid.wear("wpn_stone_knife")
	await _at_corrin(m)
	var had: int = m.player.progress.crowns
	await tap(JOY_BUTTON_A)
	await frames(3)
	if had < int(GameData.item("cons_bandage").value):
		same([Game.count("cons_bandage"), m.player.progress.crowns], [0, had], "nothing is given on trust")
		check(m.hud._line.text.contains("afford"), "and he says why: " + m.hud._line.text)
	await tap(JOY_BUTTON_LEFT_SHOULDER)
	await frames(3)
	same(_row(m, GameData.item("wpn_stone_knife").name), -1, "what is in hand is not offered")
	m.hud.open("")
	m.player.set_down(Vector3(0, 0, 28), 0.0)
	await frames(3)
	var shop := ShopPage.at("hf_corrin")
	check(not shop.deal(shop.rows(m.player.bag, 999)[0]).done, "nobody buys from across the village")
	await stop(m)
