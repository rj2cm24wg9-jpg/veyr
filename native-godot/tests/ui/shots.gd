extends Pictures
## The HUD and every menu, as a player on a television sees them.


func shot_hud() -> void:
	await _dress_up()
	await stand(Vector3(1.5, 0.1, -20), Vector3(-1, 0, 14))
	Events.objective.emit("Answer Cookie, in the ring north of Hearthfen")
	Events.subtitle.emit("Mara", "That bell rang twice. There is only one bell in Hearthfen that I know of.", 60.0)
	await Play.ask("gather", {"drops": {"mat_copper": 3}})
	main.systems.hud._hurt.show_blow(9, "hit", hero.global_position + Vector3(6, 0, 1))
	Tick.drop(main.systems.hud)
	main.systems.hud._prompt.text = "Talk to Mara"
	main.systems.hud._prompt_box.visible = true
	for i in 6:
		await get_tree().process_frame
	await take("hud")
	Events.subtitle.emit("", "", 0.0)
	main.systems.hud._prompt_box.visible = false
	Tick.add(main.systems.hud, 12.0)


func shot_boss() -> void:
	await stand(main.world.ring + Vector3(-0.6, 0.1, -5.5), Vector3.BACK, 10)
	hero.toggle_lock()
	await stand(main.world.ring + Vector3(-0.6, 0.1, -5.5), Vector3.BACK, 40)
	await take("boss")


func shot_menus() -> void:
	await _dress_up()
	for id: String in ["bag", "gear", "craft", "journal", "map", "pause", "settings", "controls"]:
		if not main.systems.menus.has(id):
			continue
		await _shot_of(id, {})


func shot_wheel() -> void:
	await _dress_up()
	Pad.send("swap", true)
	for i in 50:
		await get_tree().process_frame
	Input.action_press("look_right", 1.0)
	for i in 6:
		await get_tree().process_frame
	await take("wheel")
	Input.action_release("look_right")
	Pad.send("swap", false)


func shot_large() -> void:
	await _dress_up()
	Settings.put("hud_scale", 140)
	Settings.put("safe_area", 10)
	await _shot_of("bag", {})
	Events.objective.emit("Answer Cookie, in the ring north of Hearthfen")
	Events.subtitle.emit("Mara", "That bell rang twice. There is only one bell in Hearthfen that I know of.", 60.0)
	for i in 6:
		await get_tree().process_frame
	await take("hud_large")
	Settings.put("hud_scale", 100)
	Settings.put("safe_area", 5)


func _shot_of(id: String, args: Dictionary) -> void:
	Events.screen_wanted.emit(id, args)
	for i in 12:
		await get_tree().process_frame
	await take(id + ("_large" if Settings.num("hud_scale") > 100 else ""))
	main.systems.menus.close()


func _dress_up() -> void:
	if Play.count("wpn_steel_sword") > 0:
		return
	await Play.ask("gather", {"drops": {"wpn_steel_sword": 1, "wpn_iron_pick": 1, "arm_gi_chest": 1, "mat_wood": 8, "mat_flint": 3, "cons_draught": 2, "herb_marigold": 4, "gem_ruby": 1, "mat_leather": 3, "wpn_ash_bow": 1}})
	hero.hp = 71.0
	hero.stamina = 60.0
	for b: String in ["bell", "knocks"]:
		Play.realm.progress.live(b)
	Play.refresh("quest")


func shot_title() -> void:
	SaveGame.folder = SAVES # never the player's own
	SaveGame.write(1, {"realm": {"kind": "local", "name": "Wren", "progress": {"xp": 900}}, "day": 4, "zone": "over"})
	main.queue_free()
	await get_tree().process_frame
	var t := (load("res://scenes/title.tscn") as PackedScene).instantiate() as TitleScene
	add_child(t)
	for i in 30:
		await get_tree().process_frame
	await take("title")
	t.menus.open("create")
	var page: Object = t.menus._screens.create
	page.name_ = "Wren"
	page.look = {"body": 1, "skin": 1, "hair": 2, "hairColor": 4, "coat": 3, "beard": 0}
	page._show()
	for i in 60:
		await get_tree().process_frame
	await take("create")
	page._write()
	for i in 6:
		await get_tree().process_frame
	await take("keyboard")
	page._shut_keys()
	t.menus.open("slots", {"for": "new", "who": {"name": "Tam"}})
	for i in 12:
		await get_tree().process_frame
	await take("slots")
	t.menus.back()
	t.menus.open("credits")
	for i in 12:
		await get_tree().process_frame
	await take("credits")
	_clear_saves()
