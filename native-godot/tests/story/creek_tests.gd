extends "res://tests/play_tests.gd"
## The ways that the quests name, walked by the stick from Hearthfen: over the footbridge, up the forest path, along its west and
## east forks, across the ford, and down to the copper rock by the creek. Nobody is put anywhere on the way.
##   godot --headless --fixed-fps 60 --path native-godot res://tests/story/creek_tests.tscn


## Along a road of the live map, from where the hero stands to a place on it.
func along(m: Main, road: String, from: float, to: float) -> bool:
	for q: Array in GameData.table("layout").layout[road]:
		if q[1] >= from and q[1] <= to and not await walk(m, GameData.from_web(q[0], q[1]), 1.3):
			print("  stuck on %s at %s, %s" % [road, q, m.player.global_position * Vector3(-1, 1, -1)])
			return false
	return true


## A journey past Tanic's pay, at the north end of the village. Nobody fights here: this is about the way.
func out_of_the_village(xp: int) -> Main:
	var m := await start()
	m.player.progress.finish_first_loop()
	m.player.progress.xp = xp
	m.player.progress.changed.emit()
	for f: Node in get_tree().get_nodes_in_group("foes"):
		if f.boss_id == "":
			f.queue_free()
	m.hud.hush(true)
	m.player.global_position = m.story.places.ground(Vector2(1, 12)) + Vector3(0, 0.3, 0)
	await frames(30)
	return m


func test_mabrys_two_stones_by_the_footbridge_the_ford_and_the_east_fork() -> void:
	var m := await out_of_the_village(140)
	var p := m.player
	QuestBook.take_up(p.progress, "q_first_hearth")
	check(await along(m, "PATH_MAIN", 13, 46), "north to the footbridge")
	same(QuestBook.card(p.progress, p.bag, "q_first_hearth").where, "West of the forest path, beyond the creek", "the live game's own words")
	same(VillageSound.ground(m.world, p.global_position), "wood", "planks underfoot")
	check(p.global_position.y > m.world.height_at(p.global_position.x, p.global_position.z) + 0.3, "over the creek, not in it")
	check(Sound.beds.water > 0.2, "which is heard: %.2f" % Sound.beds.water)
	check(await along(m, "PATH_MAIN", 46, 60), "and off its far end")
	check(await walk(m, GameData.from_web(-34, 62), 6.0), "west of the forest path, beyond the creek")
	await frames(15)
	same(title(m), "Look on the ruined shrine", "the first hearth stone is there")
	# home by the ford, which is shallow, then out again
	check(await walk(m, GameData.from_web(-15, 46.5), 0.8) and await walk(m, GameData.from_web(-14.9, 41.2), 0.6), "down to the ford")
	same(VillageSound.ground(m.world, p.global_position), "stone", "stepping stones underfoot")
	check(await walk(m, GameData.from_web(-14.4, 34), 1.0), "and dry on the village side")
	check(await walk(m, GameData.from_web(-15, 42.5), 0.7) and await walk(m, GameData.from_web(-15.6, 47), 1.0), "back over it, past the tree at its end")
	check(await walk(m, GameData.from_web(3, 62), 2.0) and await along(m, "PATH_MAIN", 63, 103), "up the forest path")
	check(await along(m, "PATH_SHRINE", 104, 110.2), "along the east fork")
	await frames(15)
	same(title(m), "Speak to Old Mabry", "the shrine is seen from the path")
	await stop(m)


func test_eddas_camp_by_the_west_fork() -> void:
	var m := await out_of_the_village(260)
	QuestBook.take_up(m.player.progress, "q_stilt_camp")
	m.player.hp = 1.0e6
	check(await along(m, "PATH_MAIN", 13, 75), "over the creek and up the forest path")
	check(await along(m, "PATH_CAMP", 76, 94.6), "along the west fork")
	await frames(15)
	same(title(m), "Drive off two goblins", "the camp on stilts stands at its end")
	await stop(m)


func test_the_copper_rock_the_slipped_bank_and_the_ruts() -> void:
	var m := await out_of_the_village(140)
	var p := m.player
	var bell := m.second_bell
	p.bag.add("wpn_stone_pick")
	check(await along(m, "PATH_MAIN", 13, 38), "to the creek")
	for place: Array in [["the copper rock", Vector2(bell.copper.x, bell.copper.y), 2.6], ["the slipped bank", Vector2(-14, 35.8), 2.6], ["the wheel ruts", Vector2(-5.5, 38.5), 1.6]]:
		var there := await walk(m, m.story.places.ground(place[1]), place[2])
		check(there, "%s is walked to: %s" % [place[0], p.global_position * Vector3(-1, 1, -1)])
		var under := p.global_position.y - m.story.places.ground(Vector2(-p.global_position.x, -p.global_position.z)).y
		check(under > -0.35, "%s, on the ground: %.2f" % [place[0], under])
	await stop(m)
