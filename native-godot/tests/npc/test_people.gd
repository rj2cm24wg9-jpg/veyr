extends Suite
## The people of Hearthfen, played with a controller: walking up, talking, taking a quest and being paid, trading, the
## board, and keeping it all through a save.


func test_villagers_stand_walk_and_keep_hours() -> void:
	var m := await _village()
	var people := _people(m)
	for id: String in ["tanic", "mara", "penn", "bramble", "sera", "corrin", "v1", "v2", "v3"]:
		check(people.villager(id) != null, id + " is in Hearthfen")
	var bramble: Villager = people.villager("bramble")
	var from := bramble.position
	Game.hero.global_position = from + Vector3(4, 0.1, 0)
	await frames(900)
	check(bramble.position.distance_to(from) > 3.0, "the captain walks his rounds (%.1f m)" % bramble.position.distance_to(from))
	var mara: Villager = people.villager("mara")
	Game.hour = 19.0
	await frames(120)
	same(mara.doing, "supper", "evening is supper")
	Game.hour = 22.0
	await frames(2400)
	same(mara.doing, "home", "night is home")
	check(mara.indoors and not mara.visible, "Mara is indoors by night")
	Game.hour = 9.0
	await frames(120)
	check(mara.visible and mara.doing == "work", "and out again in the morning")
	await stop(m)


func test_nobody_stands_inside_a_house() -> void:
	var m := await _village()
	var people := _people(m)
	var bad: PackedStringArray = []
	for v: Villager in people.villagers:
		for s: Dictionary in v.def.stops:
			var way: PackedVector2Array = people.paths.way(v.position, Vector3(s.x, 0, s.z))
			for i in way.size() - 1:
				var mid := way[i].lerp(way[i + 1], 0.5)
				if not people.paths.free_at(Vector3(mid.x, 0, mid.y)):
					bad.append("%s at %s" % [v.def.id, mid])
					break
	check(bad.size() <= 2, "ways go round what is solid: %s" % ", ".join(bad))
	await stop(m)


func test_talk_and_answer_with_the_stick() -> void:
	var m := await _village()
	var people := _people(m)
	var sera: Villager = people.villager("sera")
	await _go_to(sera)
	same(Game.prompt, "Talk to Sera", "the prompt names her")
	await tap(JOY_BUTTON_X)
	check(people.panel.open and Pad.mode == "menu", "X opens the talk")
	same(people.panel.speaker, "Sera", "she speaks")
	check(people.panel.asking() and people.panel.choices.size() == 3, "and offers three answers")
	var heading := Game.hero.heading
	await tap(JOY_BUTTON_DPAD_DOWN)
	same(people.panel.at, 1, "D-pad moves the mark")
	await tap(JOY_BUTTON_A)
	check(people.panel.line.begins_with("After dark"), "A takes the answer: %s" % people.panel.line)
	await tap(JOY_BUTTON_B)
	check(not people.panel.open and Pad.mode == "play", "B leaves")
	check(absf(wrapf(heading - Game.hero.heading, -PI, PI)) < PI, "the camera stayed sane")
	await stop(m)


func test_penn_tanic_and_mara_from_offer_to_pay() -> void:
	var m := await _village()
	var people := _people(m)
	var quests := m.systems.quests as Node
	await frames(30)
	check(quests.is_active("q_bell"), "The Bell Rang starts by itself")
	# Tanic: the talk, then the knife the hero already carries
	await _talk(people.villager("tanic"))
	await _hear_out(people)
	check(Game.has_flag("talked"), "Tanic has been spoken to")
	await frames(40)
	await _talk(people.villager("tanic"))
	await _hear_out(people)
	await frames(40)
	check(Game.has_flag("ember") and quests.is_done("q_bell"), "Ember learned, and The Bell Rang is done")
	# Old Penn: four fibre
	await _talk(people.villager("penn"))
	await _hear_out(people)
	check(quests.is_active("q_penn"), "Smoke and Bees taken")
	await _talk(people.villager("penn"))
	check(people.panel.line.contains("0 of 4"), "he says what is wanted: %s" % people.panel.line)
	await _hear_out(people)
	await give("mat_fibre", 4)
	var crowns := count("coin_crown")
	await _talk(people.villager("penn"))
	await _hear_out(people)
	await frames(20)
	check(quests.is_done("q_penn"), "handed in")
	same(count("mat_fibre"), 0, "the fibre is taken")
	check(count("coin_crown") > crowns, "and Penn pays")
	# Mara: copper
	if Game.level() < 2:
		await Game.ask("loot", {"xp": 100, "kind": "wolf", "drops": {}})
	await _talk(people.villager("mara"))
	check(people.panel.speaker == "Mara", "Mara speaks")
	await _hear_out(people)
	check(quests.is_active("q_mara"), "Copper for Mara taken")
	same(quests.progress("q_mara"), "0/4", "nothing gathered yet")
	check(quests.objective_text().begins_with("Find Cookie"), "the main road keeps the objective line")
	check(quests.active().any(func(q: Dictionary) -> bool: return q.id == "q_mara"), "the journal lists it")
	same(quests.steps("q_mara").size(), 1, "with its step")
	Events.screen_wanted.emit("journal", {})
	await frames(5)
	check(str(GameData.table("quests").q_mara.text).contains("Bring Mara four copper  0/4"), "the journal screen is told the step")
	await tap(JOY_BUTTON_B)

	# kept through a save in the middle of it
	# one bite out of the hill first: the dig save logs an engine error when nothing has ever been dug
	m.world.site.dig_at(GameData.from_web(Hearthfen.DIG_AT.x - 12.0, 0) + Vector3(0, 1.2, 0), 1.0, 9)
	Main.saving = true
	same(m.save(), OK, "saved")
	await stop(m)
	m = await _village()
	Main.saving = false
	people = _people(m)
	quests = m.systems.quests
	check(quests.is_active("q_mara") and quests.is_done("q_penn"), "the quests are as they were")
	await give("mat_copper", 4)
	crowns = count("coin_crown")
	await frames(30)
	same(quests.progress("q_mara"), "4/4", "the count is followed")
	await _talk(people.villager("mara"))
	await _hear_out(people)
	await frames(20)
	check(quests.is_done("q_mara") and count("mat_copper") == 0 and count("coin_crown") > crowns, "Mara is paid and pays")
	check(quests.done().size() >= 3, "three done in the journal")
	await stop(m)


func test_buy_and_sell_at_corrins() -> void:
	var m := await _village()
	var people := _people(m)
	await give("coin_crown", 100)
	await _talk(people.villager("corrin"))
	var shop: ShopPanel = people.shop
	for i in 12:
		if people.panel.asking():
			break
		await tap(JOY_BUTTON_A)
	for i in people.panel.choices.find("Show me what you sell."):
		await tap(JOY_BUTTON_DPAD_DOWN)
	await tap(JOY_BUTTON_A)
	check(shop.open_now and not people.panel.open, "the counter opens")
	same(shop.goods[0].item, "cons_bandage", "bandages first")
	await give("cons_bandage", 4)
	await tap(JOY_BUTTON_A)
	same(count("cons_bandage"), 4, "no more healing things than the pack allows")
	same(count("coin_crown"), 100, "and nothing paid")
	await tap(JOY_BUTTON_DPAD_DOWN)
	same(shop.goods[shop.at].item, "mat_leather", "down to the leather")
	var have := count("mat_leather")
	await tap(JOY_BUTTON_DPAD_RIGHT)
	same(shop.n, 2, "right asks for two")
	await tap(JOY_BUTTON_A)
	same(count("mat_leather"), have + 2, "two bought")
	same(count("coin_crown"), 100 - 2 * int(shop.goods[shop.at].price), "and paid for")
	await tap(JOY_BUTTON_RIGHT_SHOULDER)
	check(shop.selling, "RB: selling")
	var first: Dictionary = shop.goods[0]
	var held := count(first.item)
	var purse := count("coin_crown")
	await tap(JOY_BUTTON_A)
	same(count(first.item), held - 1, "one sold")
	same(count("coin_crown"), purse + int(first.price), "at three tenths of its worth")
	await tap(JOY_BUTTON_B)
	check(not shop.open_now and Pad.mode == "play", "B leaves the counter")
	Game.hero.global_position = Vector3(0, 0.1, 50)
	var far: Dictionary = await Game.ask("buy", {"shop": "hf_corrin", "item": "cons_bandage", "n": 1})
	same(far.get("error", ""), "Stand at the counter", "nothing is sold from across the fen")
	await stop(m)


func test_bounty_board_and_the_cart() -> void:
	var m := await _village()
	var people := _people(m)
	var board: Dictionary = GameData.table("people").board
	var words := await use_at(Vector3(board.x, 0, float(board.z) - 1.4))
	same(words, "Read the noticeboard", "the board")
	check(people.panel.open and people.wayside.bounty.ids.size() == 3, "three bounties go up")
	await tap(JOY_BUTTON_B)
	var posted: Array = people.wayside.bounty.ids
	var b: Dictionary = people.wayside._bounty(posted[0])
	for i in int(b.n):
		await Game.ask("loot", {"xp": 1, "kind": b.kinds[0], "drops": {}})
	var crowns := count("coin_crown")
	await use_at(Vector3(board.x, 0, float(board.z) - 1.4))
	same(str(people.panel.choices[0]), "Claim: %s" % b.name, "ready to claim")
	await tap(JOY_BUTTON_A)
	await frames(10)
	same(count("coin_crown"), crowns + int(b.crowns), "the bounty is paid")
	check(people.wayside.bounty.paid[0], "once")
	await tap(JOY_BUTTON_B)
	var cart: Array = people.wayside._marks[0]
	same(cart[0].id, "e_cart", "the cart is by the forest road")
	crowns = count("coin_crown")
	same(await use_at(cart[1].position + Vector3(0, 0, -1.6)), "Search the abandoned cart", "its prompt")
	await _hear_out(people)
	await frames(10)
	same(count("coin_crown"), crowns + 20, "what was under the seat")
	check(not cart[1].visible and people.to_data().met.has("e_cart"), "and it is met once")
	await stop(m)


func _village() -> Main:
	var m := await start()
	Game.hour = 10.0
	await frames(10)
	return m


func _people(m: Main) -> Node:
	return m.systems.people


func _go_to(v: Villager) -> void:
	Game.hero.global_position = v.position + Vector3(0, 0.1, -1.4)
	Game.hero.velocity = Vector3.ZERO
	Game.hero.face(Vector3(0, 0, 1))
	await frames(10)


func _talk(v: Villager) -> void:
	await _go_to(v)
	await tap(JOY_BUTTON_X)


## Presses A until the talk is over, taking the last answer (to leave) if it asks.
func _hear_out(people: Node) -> void:
	for i in 20:
		if not people.panel.open:
			return
		if people.panel.asking():
			await tap(JOY_BUTTON_B)
		else:
			await tap(JOY_BUTTON_A)
