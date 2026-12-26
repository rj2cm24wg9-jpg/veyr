extends Suite
## JourneyBag and JourneyProgress: today's names over a real journey, with the realm deciding.

const BED := Vector2(-5, -11)
## Beside the ground Penn, Mara, Bramble, Old Mabry and Edda walk (the realm's npc_paths).
const BEFORE := {"penn": Vector2(18, -12), "mara": Vector2(9, 7), "bramble": Vector2(8.5, 1.2), "v3": Vector2(-5, 3), "v2": Vector2(11, 16)}

var bag: JourneyBag
var life: JourneyProgress
var told := [0, 0] ## how often the bag, and the progress, said `changed`
var walked: Array = []


## A new journey nobody writes down, unless `keep`.
func begin(aid: Array = [], keep := false) -> void:
	Game.folder = SAVES
	Game.keeps = keep
	Game.game_time = true
	same(Game.begin(0, "Wren", {}, aid), "", "a journey begins")
	bag = JourneyBag.new()
	life = JourneyProgress.new()
	bag.follow_game()
	life.follow_game()
	go(BED)
	await frames(2)
	walked = []
	told = [0, 0]
	bag.changed.connect(func() -> void: told[0] += 1)
	life.changed.connect(func() -> void: told[1] += 1)
	life.walked.connect(func(id: String, what: String) -> void: walked.append([id, what]))


func end() -> void:
	bag.let_go()
	life.let_go()
	bag = null
	life = null
	Game.leave()
	Game.keeps = true
	Game.game_time = false


func later(seconds: float) -> void:
	Game.realm.set_now(Game.realm.now() + int(seconds * 1e6))


## A minute's walk to a place on the web's map, and the realm told of it.
func go(web: Vector2) -> void:
	later(60)
	Game.place = Zones.here(web)
	Game.beat()


func gather(kind: String, n: int) -> void:
	for i in n:
		later(1)
		check(not Game.at_once("gather", {"node": "%s_%d" % [kind, i % 4]}).has("error"), "gathers " + kind)


## What only a rule may do says so in the log. A test of that must not count as a fault.
func hushed(what: Callable) -> Variant:
	Engine.print_error_messages = false
	var out: Variant = what.call()
	Engine.print_error_messages = true
	return out


func knife() -> String:
	return bag.craft(GameData.recipe("recipe_stone_knife"))


func test_a_new_character() -> void:
	await begin()
	same(bag.stacks.map(func(s: Dictionary) -> Array: return [s.def, s.count, s.equipped]), [["arm_cloth", 1, true]], "the clothes they stand in")
	check(bag.stacks[0].uid is String and bag.stacks[0].uid != "", "with the realm's uid")
	var old := Progress.new()
	same(life.to_data(), old.to_data(), "and nothing lived yet, not even the bell's own quest")
	same([life.level(), life.power(), life.max_hp(), life.max_stamina(), life.max_mana()], [old.level(), old.power(), old.max_hp(), old.max_stamina(), old.max_mana()], "the numbers of level 1")
	check(Game.sheet.quests.has("q_bell"), "the bell's quest has begun by itself")
	same(told, [0, 0], "a beat of the clock changes nothing")
	end()


func test_the_aid_and_what_is_worn() -> void:
	await begin([["wpn_stone_knife", 1], ["wpn_stone_pick", 1], ["mat_fibre", 3], ["cons_bandage", 2]])
	same([bag.count_of("wpn_stone_knife"), bag.count_of("mat_fibre"), bag.load_used()], [1, 3, 3], "counts")
	same(bag.equipped("main").id, "wpn_stone_knife", "the knife in hand")
	var pick := bag.next_main(true)
	same(bag.stacks[pick].def, "wpn_stone_pick", "the pick is next")
	check(bag.equip(pick), "put in hand")
	same([bag.equipped("main").id, told], ["wpn_stone_pick", [1, 0]], "at once, and told once")
	check(bag.equip(pick), "again is no fault")
	same(told, [1, 0], "but nothing new")
	check(not bag.equip(-1) and not bag.equip(99), "nothing there")
	check(not bag.equip(bag.stacks.find_custom(func(s: Dictionary) -> bool: return s.def == "mat_fibre")), "fibre is not worn")
	same(told, [1, 0], "and none of that was a change")
	# the hero's own order, by uid, with crowns nowhere in it
	var row := bag.stacks.map(func(s: Dictionary) -> String: return s.uid)
	row.reverse()
	Game.note("order", row)
	bag.read()
	same(bag.stacks.map(func(s: Dictionary) -> String: return s.uid), row, "the order of the diary")
	Game.note("order", row.slice(0, 2))
	bag.read()
	same(bag.stacks.map(func(s: Dictionary) -> String: return s.uid).slice(0, 2), row.slice(0, 2), "what it does not name comes after")
	end()


## Room as the old bag reckons it, item by item, for the same things carried.
func test_room_is_reckoned_as_before() -> void:
	await begin([["wpn_stone_knife", 1], ["mat_fibre", 13], ["mat_wood", 20], ["cons_bandage", 3]])
	var old := Inventory.new()
	for s in bag.stacks:
		old.stacks.append({"def": s.def, "count": s.count, "equipped": s.equipped})
	for id: String in GameData.items:
		if bag.room_for(id) != old.room_for(id) or bag.room_for(id, true) != old.room_for(id, true):
			check(false, "room for %s: %d, was %d" % [id, bag.room_for(id), old.room_for(id)])
	same([bag.room_for("mat_wood"), bag.room_for("cons_bandage")], [7, 1], "the load limit and the healing limit")
	end()


## What had no room for it is in the sheet's `owed`, which the realm hands over by itself.
func test_what_is_owed_is_shown() -> void:
	await begin()
	same(life.owed, {}, "nothing")
	Game.sheet["owed"] = {"cons_bandage": 1.0}
	Game.changed.emit(&"sheet")
	same([life.owed, told[1]], [{"cons_bandage": 1}, 1], "a bandage kept for them, told once")
	end()


## A recipe by the bench is made only beside one, and a refusal takes nothing.
func test_a_station_is_stood_at() -> void:
	await begin([["mat_wood", 20], ["mat_flint", 20], ["mat_fibre", 20], ["mat_stone", 20]])
	var benches := GameData.rows("recipes").filter(func(r: Dictionary) -> bool:
		return r.station == "bench" and int(r.get("level", 1)) <= 1 and r.inputs.all(func(i: Dictionary) -> bool: return bag.count_of(i.id) >= int(i.n)))
	check(not benches.is_empty(), "something the bench makes of this")
	go(Vector2(60, -10))
	told = [0, 0]
	var was := bag.to_data()
	same(bag.craft(benches[0]), "That needs a workbench.", "far from it")
	same([bag.to_data(), told[0]], [was, 0], "nothing taken")
	var at: Dictionary = Game.realm.content.stations_by_kind["bench"].filter(func(s: Dictionary) -> bool: return s.zone == "over")[0]
	go(Vector2(at.x, at.z))
	same(bag.craft(benches[0]), "", "beside it")
	same([bag.count_of(benches[0].out) >= 1, told[0]], [true, 1], "made, and told once")
	# four bandages are all anyone may carry
	for i in 4:
		same(bag.craft(GameData.recipe("recipe_bandage")), "", "a bandage")
	was = bag.to_data()
	same([bag.craft(GameData.recipe("recipe_bandage")), bag.to_data()], ["You can carry only 4 healing items.", was], "the fifth is refused in the web's words, and its fibre kept")
	var late := GameData.rows("recipes").filter(func(r: Dictionary) -> bool: return int(r.get("level", 1)) == 3)
	same(bag.craft(late[0]), "You need to be level 3 to craft that.", "what is too early is told before what is missing")
	JourneyAid.empty()
	same(bag.craft(GameData.recipe("recipe_stone_knife")), "Missing materials.", "with nothing to make it of")
	end()


func test_only_a_rule_changes_them() -> void:
	await begin([["mat_fibre", 3]])
	var was := [bag.to_data(), life.to_data()]
	same(hushed(func() -> Variant: return [bag.add("mat_wood", 2), bag.take("mat_fibre", 1), life.defeat("cookie"), life.mark("nonsense")]), [0, false, [], false], "answers")
	hushed(func() -> void:
		bag.from_data([])
		life.from_data({})
		life.gain(50)
		life.count_kill("goblin")
		life.owe("mat_wood", 2))
	same([bag.to_data(), life.to_data()], was, "as it was")
	same(told, [0, 0], "and nobody was told")
	end()


func test_the_first_loop_pays_once() -> void:
	await begin()
	var old := Progress.new()
	var old_bag := Inventory.new()
	var card := func() -> Array: return [FirstLoop.card(life, bag), FirstLoop.card(old, old_bag)]
	var both := func(what: String) -> void: same(card.call()[0], card.call()[1], "the same card: " + what)
	both.call("at the start")
	check(life.mark("read") and old.mark("read"), "the board")
	check(not life.mark("read"), "is read once")
	same(told[1], 1, "told once")
	both.call("read")
	check(not life.finish_first_loop() and not life.mark("ember"), "no ember without an edge")
	same([life.marks, life.xp, told[1]], [["read"] as Array[String], 0, 1], "and nothing changed")
	check(life.mark("talked") and old.mark("talked"), "Tanic")
	same([life.marks, told[1]], [["read", "talked"] as Array[String], 2], "told once")
	check(not life.mark("talked"), "met once")
	both.call("talked")
	same(knife(), old_bag.craft(GameData.recipe("recipe_stone_knife")), "refused in the same words")
	same(told[0], 0, "and nothing taken")
	gather("flint", 2)
	old_bag.add("mat_flint", 2)
	both.call("flint")
	same(knife(), old_bag.craft(GameData.recipe("recipe_stone_knife")), "still short of wood")
	gather("wood", 1)
	old_bag.add("mat_wood", 1)
	both.call("ready to make it")
	same(told[0], 3, "each piece told once")
	same([knife(), old_bag.craft(GameData.recipe("recipe_stone_knife"))], ["", ""], "made")
	same([bag.count_of("wpn_stone_knife"), bag.load_used(), told[0]], [1, 0, 4], "for what it takes, told once")
	same(bag.equipped("main").get("id", ""), "wpn_stone_knife", "and in hand, as in the web game")
	both.call("back to Tanic")
	await frames(2)
	told = [0, 0]
	check(life.finish_first_loop() and old.finish_first_loop(), "the ember")
	same([life.xp, life.crowns, life.marks, life.max_mana()], [80, 10, old.marks, old.max_mana()], "80 XP, 10 crowns and the ember, as before")
	same([life.xp, life.crowns, life.level()], [old.xp, old.crowns, old.level()], "the same pay")
	same(told, [0, 1], "told once, and the bag not at all: crowns are money")
	check(Game.sheet.quests.q_bell.done, "the quest itself is over")
	same([life.quests, bag.count_of("coin_crown"), bag.stacks.size()], [{}, 0, 2], "neither the main road nor crowns are listed")
	both.call("over")
	check(not life.finish_first_loop() and not life.mark("ember"), "once")
	go(BED)
	await frames(80)
	same([life.xp, life.crowns], [80, 10], "nor does the road pay it again")
	check(Game.sheet.quests.has("q_cookie") and walked == [["q_cookie", "start"]], "the next of the main road has begun: %s" % [walked])
	end()


## The five quests of the native land, call for call beside the old book.
func test_five_quests_answer_as_the_old_book_does() -> void:
	await begin([["wpn_stone_knife", 1], ["mat_copper", 5], ["mat_fibre", 3]])
	var old := Progress.new()
	var old_bag := Inventory.new()
	for s in bag.stacks:
		old_bag.stacks.append({"def": s.def, "count": s.count, "equipped": s.equipped})
	Game.realm.deal(PackedFloat64Array(range(40).map(func(_i: int) -> float: return 0.999999))) # no spoils
	life.mark("talked")
	old.mark("talked")

	var hand_over := func() -> void:
		for id: String in old.owed.keys():
			old.owed[id] -= old_bag.add(id, old.owed[id])
			if old.owed[id] <= 0:
				old.owed.erase(id)
	var all_same := func(what: String) -> void:
		hand_over.call()
		same([life.quests, life.follow, life.xp, life.crowns, life.level(), life.kills, life.owed], [old.quests, old.follow, old.xp, old.crowns, old.level(), old.kills, old.owed], what)
		for id: String in ["mat_copper", "mat_fibre", "cons_bandage"]:
			same(bag.count_of(id), old_bag.count_of(id), "%s: %s" % [what, id])
		for id in QuestBook.HERE:
			same(QuestBook.card(life, bag, id), QuestBook.card(old, old_bag, id), "%s: the card of %s" % [what, id])
	var take_up := func(id: String) -> bool:
		var now: int = told[1]
		var got := life.take_up(id)
		same(got, QuestBook.take_up(old, id), "taking up " + id)
		same(told[1] - now, 1 if got else 0, "told once for " + id)
		all_same.call(id + " asked")
		return got
	var step := func(id: String, web: Vector2, npc := "") -> String:
		go(web)
		var now: int = told[1]
		var got := life.pass_step(bag, id, web, npc)
		same(got, QuestBook.pass_step(old, old_bag, id, web, npc), "a step of %s before '%s'" % [id, npc])
		same(told[1] - now, 1 if got else 0, "told once for a step of " + id)
		all_same.call("%s after '%s'" % [id, got])
		return got

	for id in QuestBook.HERE + (["q_wolves", "q_bell", "q_cookie", "no_such"] as Array[String]):
		if id != "q_penn":
			check(not take_up.call(id), id + " not yet")
	same(step.call("q_penn", BEFORE.penn, "penn"), "", "not taken up")
	check(take_up.call("q_penn"), "Penn's before Tanic's")
	check(not take_up.call("q_penn"), "once")
	same(step.call("q_penn", BEFORE.penn, "penn"), "", "three fibre are not four")
	gather("fibre", 1)
	old_bag.add("mat_fibre", 1)
	same(step.call("q_penn", BEFORE.penn), "", "not without him")
	same(step.call("q_penn", BEFORE.mara, "mara"), "", "nor before somebody else")
	same([step.call("q_penn", BEFORE.penn, "penn"), step.call("q_penn", BEFORE.penn, "penn")], ["done", ""], "Penn's four fibre, once")
	check(not take_up.call("q_penn"), "nor a second time")

	life.finish_first_loop()
	old.finish_first_loop()
	all_same.call("the ember")
	same(life.level(), 2, "level 2")
	check(take_up.call("q_mara") and take_up.call("q_bridge_timber") and take_up.call("q_first_hearth"), "three at once")
	check(not take_up.call("q_stilt_camp"), "Edda asks for level 3")
	same(step.call("q_bridge_timber", BED), "", "far from the timber")
	same(step.call("q_bridge_timber", Vector2(82, 1)), "step", "on the timber")
	same(step.call("q_bridge_timber", BEFORE.bramble), "", "Bramble is not spoken to")
	same(step.call("q_bridge_timber", BEFORE.bramble, "bramble"), "done", "Bramble")
	same(step.call("q_mara", BEFORE.mara, "mara"), "done", "Mara's four copper")
	same(step.call("q_first_hearth", Vector2(-34, 60)), "step", "the hearth stone")
	same(step.call("q_first_hearth", Vector2(22, 110)), "step", "the shrine")
	same(step.call("q_first_hearth", BEFORE.v3, "v3"), "done", "Old Mabry")
	Game.at_once("use", {"uid": bag.stacks[bag.stacks.find_custom(func(s: Dictionary) -> bool: return s.def == "cons_bandage")].uid})
	old_bag.take("cons_bandage")

	var kill := func(mob: String) -> void:
		var at := Vector2(-40, 96)
		go(at)
		Game.at_once("mob_engage", {"mob": mob, "x": at.x, "z": at.y})
		later(5)
		check(Game.at_once("mob_killed", {"mob": mob, "x": at.x, "z": at.y}).ok, mob + " falls")
		var now: int = told[1]
		old.xp += int(Game.at_once("mob_reward", {"mob": mob}).xp_gained)
		old.count_kill("goblin")
		same(told[1] - now, 1, "told once of a kill")
		all_same.call("a goblin")
	kill.call("g1")
	check(take_up.call("q_stilt_camp"), "Edda's, at level 3")
	same(step.call("q_stilt_camp", Vector2(-42, 90)), "step", "the camp")
	same(step.call("q_stilt_camp", Vector2(-42, 90)), "", "those before do not count")
	kill.call("g2")
	kill.call("g3")
	same(step.call("q_stilt_camp", Vector2(-42, 90)), "step", "two driven off")
	same(step.call("q_stilt_camp", BEFORE.v2, "v2"), "done", "Edda")
	same(QuestBook.HERE.filter(func(id: String) -> bool: return QuestBook.done(life, id)).size(), 5, "all five")
	end()


## A step that looks met from here but not to the realm: nothing is taken and nothing told.
func test_the_realm_has_the_last_word() -> void:
	await begin([["wpn_stone_knife", 1]])
	life.finish_first_loop()
	Game.realm._put_char(Game.realm.characters[Game.hero], "xp", 200)
	check(not Game.at_once("mark_note", {"what": "zone"}).has("error"), "level 2")
	check(life.take_up("q_bridge_timber"), "asked")
	await frames(2)
	var was := life.to_data()
	told = [0, 0]
	same(life.pass_step(bag, "q_bridge_timber", Vector2(82, 0)), "", "said to be there, but standing at the bedroll")
	same([life.to_data(), told[1]], [was, 0], "as it was")
	end()


func test_beats_in_their_order() -> void:
	await begin()
	var old := Progress.new()
	for beat: String in ["lunch", "hand", "bowl", "home", "knocks", "knocks", "lunch", "home", "lid", "home", "hand", "nonsense"]:
		var now: int = told[1]
		var got := life.live(beat)
		same([got, life.beats], [old.live(beat), old.beats], beat)
		same(told[1] - now, 1 if got else 0, "told once of " + beat)
	same(Game.codex.sb, ["bowl", "knocks", "lunch", "lid", "home"], "in the diary, under the web's own key")
	same(life.journal(), old.journal(), "and in the journal")
	end()


func test_a_boss_is_told_once_and_the_road_goes_on() -> void:
	await begin([["wpn_stone_knife", 1]])
	life.finish_first_loop()
	await frames(2)
	same(life.next_boss(), "cookie", "Cookie is first")
	told = [0, 0]
	walked = []
	# as boss_hit leaves things: the world's flag, the grant and the pay in one answer
	var realm := Game.realm
	realm._begin()
	realm._now = realm.now()
	realm._me = realm.characters[Game.hero]
	realm._set_flag("cookie")
	realm._put(realm.grants, Game.hero, {"cookie": {"at": realm.now()}})
	realm._add_xp(realm._me, 400)
	check(realm._settle(), "Cookie falls")
	Game.sync()
	same([life.flags, life.xp, told[1]], [["cookie"] as Array[String], 480, 1], "the flag and the pay together")
	same(life.next_boss(), "bram", "the next")
	check(life.can_live("hand"), "and the hand on the door")
	await frames(2)
	same(walked, [["q_cookie", "step"], ["q_cookie", "step"], ["q_cookie", "step"], ["q_cookie", "done"], ["q_gate", "start"]], "his quest is over too, as in the web game")
	same([life.xp, life.crowns, life.quests], [730, 50, {}], "and paid, once")
	await frames(80)
	same(life.xp, 730, "once")
	end()


func test_kept_through_save_and_open() -> void:
	await begin([["wpn_stone_knife", 1], ["mat_fibre", 2]], true)
	life.mark("read")
	life.mark("talked")
	life.finish_first_loop()
	life.live("knocks")
	life.take_up("q_penn")
	life.follow = "" # the road, as Story.follow does it
	life.changed.emit()
	same(Game.codex.follow, "", "the choice goes into the diary")
	life.follow = "q_penn"
	life.changed.emit()
	var row := bag.stacks.map(func(s: Dictionary) -> String: return s.uid)
	row.reverse()
	Game.note("order", row)
	bag.read()
	var was := [bag.to_data(), life.to_data(), life.level(), life.max_mana()]
	Game.save(true)
	same(Game.written, OK, "written")
	end()
	Game.folder = SAVES
	same(Game.open(0), "", "opened")
	bag = JourneyBag.new()
	life = JourneyProgress.new()
	bag.follow_game()
	life.follow_game()
	same([bag.to_data(), life.to_data(), life.level(), life.max_mana()], was, "all as it was")
	check(life.quests.q_penn.s is int and bag.stacks[0].count is int, "whole numbers, not JSON's")
	same(life.follow, "q_penn", "what is followed")
	end()


## Whoever still listens when a journey is put away is not told that everything is lost, and the next one is told once and
## whole, with nothing of the last one's diary.
func test_from_one_journey_to_the_next() -> void:
	await begin([["wpn_stone_knife", 1], ["mat_fibre", 3]])
	life.mark("read")
	life.finish_first_loop()
	life.live("knocks")
	var row := bag.stacks.map(func(s: Dictionary) -> String: return s.uid)
	row.reverse()
	Game.note("order", row)
	bag.read()
	await frames(2)
	var was := [bag.to_data(), life.to_data()]
	told = [0, 0]
	Game.at_once("mark_note", {"what": "zone"})
	Game.leave()
	await frames(3)
	same([bag.to_data(), life.to_data(), told], [was[0], was[1], [0, 0]], "put away, and nothing told")
	var seen: Array = []
	bag.changed.connect(func() -> void: seen.append(bag.stacks.map(func(s: Dictionary) -> String: return s.def)))
	life.changed.connect(func() -> void: seen.append([life.beats.size(), life.marks.size(), life.xp]))
	same(Game.begin(1, "Edda", {}, [["mat_wood", 2], ["mat_flint", 1]]), "", "the next")
	await frames(3)
	same(seen, [["mat_flint", "mat_wood", "arm_cloth"], [0, 0, 0]], "told once each, and only of what is theirs")
	end()


## A page of the diary that cannot be read is an empty one, and the rest is still told.
func test_a_damaged_diary() -> void:
	await begin([["wpn_stone_knife", 1]])
	life.finish_first_loop()
	for page: Dictionary in [{"sb": "x", "follow": 3, "read": "yes", "order": [1, null, {}]}, {"sb": [1, null, "knocks"], "follow": null, "read": 1, "order": ["nobody"]}]:
		for what: String in page:
			Game.note(what, page[what])
		bag.read()
		life.follow_game()
		same([life.marks, life.follow, life.xp, bag.stacks.size()], [["ember"] as Array[String], "", 80, 2], "read past it")
	same(life.beats, ["knocks"] as Array[String], "and the word that can be read is kept")
	end()


## The hero reads Growth from the same sheet: the bars and the fight must agree at every level.
func test_the_numbers_are_the_heros() -> void:
	await begin([["wpn_stone_knife", 1]])
	life.finish_first_loop()
	var hero := Hero.new()
	hero.process_mode = Node.PROCESS_MODE_DISABLED
	add_child(hero)
	for l in range(1, GameData.level_xp.size() + 1):
		var realm := Game.realm
		realm._begin()
		realm._me = realm.characters[Game.hero]
		realm._put(realm._me, "talents", {"hardy": mini(3, l - 1), "fleet": mini(2, maxi(0, l - 4)), "breath": mini(1, maxi(0, l - 6))})
		realm._add_xp(realm._me, maxi(0, int(GameData.level_xp[l - 1]) - realm._me.xp))
		realm._put_char(realm._me, "updated_at", realm.now())
		realm._settle()
		Game.sync()
		var row := GameData.level_row(life.level())
		same([life.max_hp(), life.max_stamina(), life.max_mana(), life.power()], [roundi(hero.max_hp), roundi(hero.max_stamina), roundi(hero.max_mana), hero.growth.power], "level %d" % life.level())
		check(life.power() == float(row.power) and life.level() >= l, "the web's own row")
	hero.free()
	end()
