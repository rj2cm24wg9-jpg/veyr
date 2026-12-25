extends Pictures
## The people of Hearthfen: meeting one, talking, the counter, supper and the board.


func shot_1_street() -> void:
	Game.hour = 10.0
	await stand(Vector3(3.4, 0.1, -9.5), Vector3(0.2, 0, 1), 60)
	await take("1_street")


func shot_2_talk() -> void:
	Game.hour = 10.0
	var v: Villager = main.systems.people.villager("sera")
	await _meet(v)
	main.systems.people.talk.talk_to(v)
	for i in 40:
		await get_tree().process_frame
	await take("2_talk")
	main.systems.people.panel.close()


func shot_3_counter() -> void:
	Game.hour = 10.0
	await Game.ask("gather", {"drops": {"coin_crown": 60}})
	var v: Villager = main.systems.people.villager("corrin")
	await _meet(v)
	Events.screen_wanted.emit("shop", {"id": "hf_corrin"})
	for i in 20:
		await get_tree().process_frame
	await take("3_counter")
	main.systems.menus.close()


func shot_4_supper() -> void:
	Game.hour = 19.0
	for v: Villager in main.systems.people.villagers:
		v._settle()
	await stand(Vector3(3.5, 0.1, -20.5), Vector3(-0.45, 0, 1), 40)
	await take("4_supper")


func shot_5_board() -> void:
	Game.hour = 11.0
	await stand(Vector3(-2.6, 0.1, -18.2), Vector3(0.2, 0, 1), 30)
	main.systems.people.wayside.read_board()
	for i in 10:
		await get_tree().process_frame
	await take("5_board")
	main.systems.people.panel.close()


func _meet(v: Villager) -> void:
	await stand(v.position + Vector3(0.3, 0.1, -2.2), Vector3(-0.1, 0, 1), 30)


func shot_6_journal() -> void:
	Game.hour = 11.0
	await Game.ask("char_flag", {"flag": "talked"})
	await main.systems.quests.start("q_penn")
	Events.screen_wanted.emit("journal", {})
	for i in 20:
		await get_tree().process_frame
	await take("6_journal")
	main.systems.menus.close()
