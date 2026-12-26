extends Suite
## Journeys that this version finds when it starts: one written by the package before it, a damaged one, one from a version
## still to come. tests/core/saves holds a file as that package itself wrote it: it must open in every later one.

const FILE := "res://tests/core/saves/package_0_2_29.json"
const HERE := "user://test_old_journey"


## Nothing on the disk, and `old` where the packages up to 0.2.29 kept their journey.
func begin(old := "") -> void:
	Main.saving = true
	SaveGame.folder = HERE + "/saves"
	Game.folder = HERE + "/journeys"
	for d: String in [SaveGame.folder, Game.folder]:
		DirAccess.make_dir_recursive_absolute(d)
		for f in DirAccess.get_files_at(d):
			DirAccess.remove_absolute(d.path_join(f))
	if old:
		write(SaveGame.path(OldJourney.SLOT), old)


func write(where: String, text: String) -> void:
	var f := FileAccess.open(where, FileAccess.WRITE)
	f.store_string(text)
	f.close()


func aside() -> int:
	return Array(DirAccess.get_files_at(Game.folder)).filter(func(f: String) -> bool: return f.begins_with("set_aside_0_") and f.ends_with(".json")).size()


func test_the_last_packages_journey_goes_on() -> void:
	var text := FileAccess.get_file_as_string(FILE)
	begin(text)
	var m := await start()
	var p: VillageHero = m.player
	# Cookie's quest was done in that package but never paid: 250 XP and 40 crowns, once, as in the web game
	same([p.progress.xp, p.progress.crowns], [690 + 250, 113 + 40], "what was learned, and money")
	same(p.bag.to_data().map(func(s: Dictionary) -> Array: return [s.def, s.count, s.equipped]), [["wpn_stone_pick", 1, false], ["arm_stump_shield", 1, true],
		["cons_bandage", 4, false], ["mat_copper", 7, false], ["mat_stone", 12, false], ["wpn_stone_knife", 1, true], ["arm_cloth", 1, true], ["mat_leather", 2, false]],
		"the pack as it was, the clothes everybody came in, and what waited for room")
	same([p.progress.marks.has("ember"), p.max_mana > 0.0, p.progress.kills.get("goblin")], [true, true, 5], "the ember, and what was fought")
	same([p.progress.flags.has("cookie"), m.boss.boss_id], [true, "bram"], "Cookie stays down")
	same([p.progress.beats.has("bell"), p.progress.beats.has("knocks")], [true, true], "what was heard")
	check(QuestBook.active(p.progress, "q_penn") and QuestBook.done(p.progress, "q_bell"), "the quests, where they stood")
	check(p.global_position.distance_to(Vector3(3, 0, 9)) < 1.0 and p.first_person, "where the hero stood, and how they looked at it: %s" % p.global_position)
	check(absf(angle_difference(p.yaw, 0.7 + PI)) < 0.01, "and which way")
	await frames(90)
	same([p.bag.count_of("mat_leather"), p.progress.owed.is_empty(), p.progress.xp], [2, true, 940], "all that once")
	same(FileAccess.get_file_as_string(SaveGame.path(OldJourney.SLOT)), text, "the old file is only read")
	same(m.save(), OK, "and what goes on is kept")
	JourneyAid.learn(500)
	same(m.save(), OK, "again")
	await stop(m)
	same(Game.state_of(0), &"good", "in the place where journeys are now")
	m = await start()
	same(m.player.progress.xp, 1440, "which is what opens from then on")
	await stop(m)


## Whatever was won before the move stays won.
func test_every_boss_that_fell_stays_down() -> void:
	begin()
	for boss: String in GameData.bosses:
		var flag: String = GameData.bosses[boss].flag
		var r := Realm.from_data(OldJourney.as_realm({"player": {"progress": {"xp": 100, "flags": [flag], "marks": []}}}))
		same(r.load_notes.size(), 0, boss + ": nothing to put right: %s" % [r.load_notes])
		check(r.world.flags.get(flag, false) and (not r.world.boss.has(boss) or r.world.boss[boss].dead), boss + " lies where they fell")
	var out := OldJourney.as_realm({"player": {"pos": [70.0, 0.1, 3.0], "yaw": 0.0, "progress": {}}})
	check(not out[Main.KEEPER].has("pos"), "who stood out in the land, which is another one now, wakes at home")


func test_a_newer_one_is_left_alone() -> void:
	var text := '{"version": 99, "player": {}}'
	begin(text)
	var m := await start()
	check(m.player.progress.xp == 0 and Game.keeps, "a new journey, kept in a place of its own")
	same(m.save(), OK, "saves")
	same(FileAccess.get_file_as_string(SaveGame.path(OldJourney.SLOT)), text, "and the other is as it was")
	await stop(m)
	begin()
	text = '{"format": "veyrmarch-realm", "version": 99}'
	write(Game.path(0), text)
	same(Game.state_of(0), &"newer", "one of ours from a later version")
	m = await start()
	check(m._news.contains("newer version") and not Game.keeps, "is neither opened nor written over, and the player is told")
	check(m.save() != OK, "nothing is kept meanwhile")
	await stop(m)
	same(FileAccess.get_file_as_string(Game.path(0)), text, "not a letter of it changed")


func test_a_damaged_one() -> void:
	begin()
	same(Game.state_of(0), &"empty", "nothing yet")
	var m := await start()
	JourneyAid.learn(50)
	m.save()
	JourneyAid.learn(50)
	m.save()
	await stop(m)
	same(Game.state_of(0), &"good", "a whole one")
	Game.keeps = true
	check(Game.begin(0, "Else", {}) != "" and Game.adopt(0, {}) != "", "nobody else begins in its place")
	write(Game.path(0), "{ half a")
	same(Game.state_of(0), &"mended", "the power went while it was written")
	m = await start()
	same([m.player.progress.xp >= 50, m._news.contains("mended")], [true, true], "its last good copy goes on, and says so")
	await stop(m)
	write(Game.path(0), "{ half a")
	write(Game.path(0) + ".bak", "")
	same(Game.state_of(0), &"damaged", "and its copy too")
	m = await start()
	same([m.player.progress.xp, m._news.contains("set aside"), aside()], [0, true, 1], "a new one begins, and the old is put away, not deleted")
	await stop(m)
	write(Game.path(0), "{ half a")
	write(Game.path(0) + ".bak", "")
	m = await start()
	same(aside(), 2, "each under a name of its own")
	await stop(m)
	Main.saving = false


## Package 3 kept a homestead, the recipes known and the walked map beside the hero, each number a decimal as JSON has them.
func test_what_was_built_and_walked_comes_along() -> void:
	var old: Dictionary = JSON.parse_string(FileAccess.get_file_as_string(FILE))
	var yard := Home.new()
	var rests: Array = [yard.snap("floor", 24, 24, 0), yard.snap("chest", 24, 24, 0), yard.snap("bed", 30, 24, 0)]
	old["home"] = {"pieces": rests, "bed": yard.key(rests[2]), "chests": {yard.key(rests[1]): [{"id": "mat_stone", "n": 20}]}, "rc": ["piece:floor"]}
	var walker := Progress.new()
	walker.walked_on(Main.ZONE, 24.0, 24.0)
	old["player"]["progress"]["survey"] = walker.survey
	begin(JSON.stringify(old))
	var m := await start()
	same(m.home.plot.pieces.map(func(p: Dictionary) -> String: return p.kind), ["floor", "chest", "bed"], "every piece stands")
	same([m.home.stored("mat_stone"), m.home.plot.bed, m.home.knows("piece:floor")], [20, yard.key(rests[2]), true], "what lay in the chest, the bed, and what was learned")
	var cell := Survey.read(m.player.progress.survey[Main.ZONE])
	check(Survey.seen(cell, GameData.table("zones")[Main.ZONE].bounds, 24.0, 24.0), "the ground walked is on the map")
	same(m.save(), OK, "kept")
	await stop(m)
	m = await start()
	same([m.home.plot.pieces.size(), m.home.stored("mat_stone")], [3, 20], "and there again the next time")
	await stop(m)
