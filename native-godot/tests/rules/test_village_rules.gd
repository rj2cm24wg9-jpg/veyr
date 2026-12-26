extends Suite
## The realm as the running village uses it, asked through Game: a bag of 27 places with pay that waits, the copper hill's
## ore, the rows laid over the tables, and the hour a world begins at.

const VILLAGE := "res://data/godot/village.json"
const SPAWN := Vector2(1.5, -22)
const HILL := WildsShape.HILL_AT


func _open_up(name_ := "Wren", aid: Array = []) -> void:
	Game.leave()
	Game.keeps = false
	Game.game_time = true
	Game.overlay = VILLAGE
	Game.bag_slots = Inventory.SLOTS
	same(Game.begin(0, name_, {}, aid), "", "a journey begins")
	_go(SPAWN)


func _shut() -> void:
	Game.leave()
	Game.keeps = true
	Game.game_time = false
	Game.overlay = ""
	Game.bag_slots = Inventory.SLOTS
	Game.folder = Game.FOLDER


func _wait(secs: float) -> void:
	Game.realm.set_now(Game.realm.now() + int(secs * 1e6))


## Walks there in the time it takes, and tells the realm.
func _go(web: Vector2) -> void:
	var from := Zones.web(Game.place) if Game.place.is_finite() else web
	_wait(maxf(0.5, from.distance_to(web) / 9.0))
	Game.zone = "over"
	Game.place = Zones.here(web)
	Game.beat()
	var m: Dictionary = Game.realm.members[Game.hero]
	check(m["x"] != null and Vector2(m["x"], m["z"]).distance_to(web) < 0.01, "the realm lets us stand at %s" % web)


## Puts things in the bag as no rule would.
func _put(def: String, n := 1) -> void:
	var r := Game.realm
	r._begin()
	r._put_item(Game.hero, def, n)
	r._touch(&"character", Game.hero)
	r._settle()
	Game.sync()


func _places() -> int:
	return Game.bag.filter(func(i: Dictionary) -> bool: return i["def"] != "coin_crown").size()


func _fill(leave_ := 0) -> void:
	while _places() < Inventory.SLOTS - leave_:
		_put("wpn_iron_mace")


func _uid(def: String) -> String:
	for i: Dictionary in Game.bag:
		if i["def"] == def:
			return i["uid"]
	return ""


## Frees one place as a player does: Corrin buys a mace.
func _sell_one() -> Dictionary:
	_go(Vector2(4.6, -4.2))
	return Game.at_once("sell", {"shop": "hf_corrin", "uid": _uid("wpn_iron_mace"), "n": 1})


func _owed() -> Dictionary:
	return Game.sheet["owed"]


# ------------------------------------------------------------------ the tables

func test_the_web_is_untouched() -> void:
	var shared := Realm.Content.shared()
	var laid := Realm.Content.laid_over(VILLAGE)
	check(is_same(laid, Realm.Content.laid_over(VILLAGE)), "laid once for a path")
	check(shared.bosses.cookie.zone == "castle" and int(shared.bosses.cookie.x) == 1200, "the shared tables stay as they were")
	check(laid.spawns == shared.spawns, "the foes are the web's own")
	var row: Dictionary = shared.bosses.cookie.duplicate()
	row.merge({"zone": "over", "x": 5, "z": 62}, true)
	check(laid.bosses.cookie == row, "Cookie's row changes in its place alone")
	same(laid.bosses.keys(), shared.bosses.keys(), "the bosses keep their order")
	check(laid.bosses_by_zone.over.has(laid.bosses.cookie) and not laid.bosses_by_zone.has("castle"), "he is found where he stands")
	check(is_same(laid.items, shared.items) and is_same(laid.quests, shared.quests) and laid.doors("over", true) == shared.doors("over", true), "the rest is the same table")
	same(Realm.new().bag_slots, 0, "a realm by itself has no limit of stacks")

	# without the overlay and without places, everything is as the web's
	Game.keeps = false
	Game.overlay = ""
	Game.bag_slots = 0
	same(Game.begin(0, "Plain", {}), "", "a plain journey")
	check(is_same(Game.realm.content, shared), "with the shared tables")
	check(not Game.sheet.has("owed"), "whose sheet is the web's")
	for i in 40:
		_put("wpn_iron_mace")
	same(_places(), 41, "and whose bag has no end")
	_shut()


func test_the_first_hour() -> void:
	_open_up()
	near(Game.realm.world.hour, 7.3, 0.02, "a new world begins at the web's 7.3 (schema.sql:84)")
	near(Game.hour, 7.3, 0.02, "and the game shows it")
	same(Game.day, 1, "on the first day")
	_shut()


# ------------------------------------------------------------------ the bag

func test_a_full_bag() -> void:
	_open_up("Wren", [["mat_flint", 5], ["mat_wood", 4], ["mat_fibre", 2]])
	_put("coin_crown", 500)
	_fill()
	same(_places(), 27, "27 places, crowns aside")
	var before := Game.bag.duplicate(true)
	same(Game.at_once("craft", {"recipe": "recipe_stone_knife", "station": "hand"}).get("error", ""), "Your bag is full", "no room for a knife")
	check(Game.bag == before, "and nothing was taken for it")
	_go(Vector2(4.6, -4.2))
	same(Game.at_once("buy", {"shop": "hf_corrin", "item": "wpn_stone_pick", "n": 1}).get("error", ""), "Your bag is full", "nor to buy one")
	same(Game.count("coin_crown"), 500, "the crowns stay")
	# a trader's goods, with more of what they ask for than they take
	var realm := Game.realm
	for need: Dictionary in realm.content.trades.t_copper.inputs:
		if Game.count(need.item) == 0:
			realm._begin()
			realm._drop_stack(Game.hero, _uid("wpn_iron_mace"))
			realm._settle()
		_put(need.item, int(need.n) + 1)
	_fill()
	before = Game.bag.duplicate(true)
	same(Game.at_once("trade", {"trade": "t_copper"}).get("error", ""), "Your bag is full", "nor to trade for copper")
	check(Game.bag == before, "and the trader takes nothing")
	check(not Game.at_once("buy", {"shop": "hf_corrin", "item": "mat_fibre", "n": 3}).has("error"), "a stack that is there takes more")
	same(_places(), 27, "in the place it has")
	# making room by what is used up: the last of the flint and the wood
	var r := Game.realm
	r._begin()
	r._take_item(Game.hero, "mat_flint", 3)
	r._settle()
	var made := Game.at_once("craft", {"recipe": "recipe_stone_knife", "station": "hand"})
	check(not made.has("error") and Game.count("wpn_stone_knife") == 1, "what the flint leaves is the knife's: %s" % made.get("error", ""))
	same(_places(), 27, "27 still")
	# healing keeps its own words
	_sell_one()
	_put("cons_bandage", 4)
	_sell_one()
	same(Game.at_once("buy", {"shop": "hf_corrin", "item": "cons_bandage", "n": 1}).get("error", ""), "You can carry only 4 healing items", "four healing items at most")
	_shut()


func test_a_gather_lies_down() -> void:
	_open_up()
	_fill()
	var r := Game.at_once("gather", {"node": "flint_0"})
	check(not r.has("error") and r.got == 0, "the flint is loose but finds no place")
	same(Game.ground.size(), 1, "and lies on the ground")
	var id: String = Game.ground.keys()[0]
	same(Game.at_once("pickup", {"id": id}).get("why", ""), "full", "it cannot be taken up")
	check(_owed().is_empty(), "nor does it wait: it was not pay")
	_sell_one()
	_go(SPAWN)
	check(Game.at_once("pickup", {"id": id}).get("ok", false) and Game.count("mat_flint") == 1, "with a place free it can")
	_shut()


func test_a_quests_pay_waits() -> void:
	_open_up()
	# Wolves at Dusk, with the wolves behind us: Sera pays two leather, which nothing in this bag has begun a stack of
	var def: Dictionary = Game.realm.content.quests.q_wolves
	var pay: Array = def.rewards.items[0]
	Game.realm.characters[Game.hero]["quests"] = {def.id: {"s": def.steps.size() - 1, "b": 0, "done": false}}
	_fill()
	_go(Vector2(0, 28))
	var r := Game.at_once("quest", {"quest": def.id, "op": "step"})
	check(r.get("done", false), "%s is done: %s" % [def.id, r.get("error", "")])
	same(r.get("full", 0), int(pay[1]), "the answer says that something found no room")
	same(_owed(), {pay[0]: int(pay[1])}, "and it waits")
	same(Game.sheet["xp"], int(def.rewards.xp), "the experience does not")
	same(Game.count("coin_crown"), int(def.rewards.crowns), "nor the crowns")
	check(Game.at_once("quest", {"quest": def.id, "op": "step"}).has("error"), "it pays once")
	# a stack is freed, and the same answer already holds what waited
	r = Game.at_once("equip", {"uid": _uid("wpn_iron_mace")})
	check(not r.has("error") and _owed().size() == 1, "nothing moves while there is no room")
	var realm := Game.realm
	realm._begin()
	realm._drop_stack(Game.hero, _uid("wpn_iron_mace"))
	realm._settle()
	r = Game.at_once("equip", {"uid": ""})
	check((r.items as Array).any(func(i: Dictionary) -> bool: return i["def"] == pay[0]), "the answer's bag holds it")
	same(Game.count(pay[0]), int(pay[1]), "and so does ours")
	check(_owed().is_empty(), "nothing waits any more")
	same(_places(), 27, "full again")
	_shut()


func test_the_order_it_was_earned_in() -> void:
	_open_up()
	_fill()
	var r := Game.realm
	r._begin()
	r._earn(Game.hero, "wpn_steel_sword", 1)
	r._earn(Game.hero, "cons_bandage", 6)
	r._earn(Game.hero, "wpn_copper_sword", 1)
	r._earn(Game.hero, "wpn_steel_sword", 1)
	r._settle()
	Game.sync()
	same(_owed(), {"wpn_steel_sword": 2, "cons_bandage": 6, "wpn_copper_sword": 1}, "three things wait")
	same(_owed().keys(), ["wpn_steel_sword", "cons_bandage", "wpn_copper_sword"], "in their order")
	_sell_one()
	check(Game.count("wpn_steel_sword") == 1 and Game.count("cons_bandage") == 0 and _owed()["wpn_steel_sword"] == 1, "the first comes first")
	_sell_one()
	_sell_one()
	check(Game.count("cons_bandage") == 4 and _owed() == {"cons_bandage": 2, "wpn_copper_sword": 1}, "healing comes as far as its limit")
	_sell_one()
	check(Game.count("wpn_copper_sword") == 1 and _owed() == {"cons_bandage": 2}, "and does not stand in the way of the rest")
	Game.at_once("use", {"uid": _uid("cons_bandage")})
	check(Game.count("cons_bandage") == 4 and _owed() == {"cons_bandage": 1}, "one used, one handed over")
	var worn := Game.sheet.duplicate(true)
	check(Game.at_once("use", {"uid": "nothing"}).has("error") and Game.sheet == worn, "a refusal hands nothing over")
	_shut()


func test_a_cache_stays_shut() -> void:
	_open_up()
	var spot: Dictionary = Game.realm.content.cache_spots.chest
	var inside: Array = Game.realm.content.caches.chest
	_fill(inside.size() - 1)
	var m: Dictionary = Game.realm.members[Game.hero]
	m["zone"] = spot["zone"]
	m["x"] = spot["x"]
	m["z"] = spot["z"]
	same(Game.at_once("member_flag", {"flag": "chest"}).get("error", ""), "Your bag is full", "a chest that would not fit stays shut")
	var r := Game.realm
	r._begin()
	r._drop_stack(Game.hero, _uid("wpn_iron_mace"))
	r._settle()
	var got := Game.at_once("member_flag", {"flag": "chest"})
	check(not got.has("error") and (got.drops as Array).size() == inside.size() and _owed().is_empty(), "with room for all of it, all of it comes")
	_shut()


func test_what_a_piece_gives_back() -> void:
	_open_up()
	var r := Game.realm
	var kind := ""
	for k: String in r.content.pieces:
		if kind == "" and r.content.pieces[k]["footprint"] != "roof" and r.content.pieces[k]["cost"].any(func(p: Array) -> bool: return int(p[1]) > 1):
			kind = k
	var piece := r.snap_piece(kind, 0.0, -20.0, 0)
	r.homesteads[Game.hero] = r.read_plot({"pieces": [piece]})
	_fill()
	var back := 0
	for p: Array in r.content.pieces[kind]["cost"]:
		back += floori(int(p[1]) / 2.0)
	var a := Game.at_once("homestead_change", {"action": {"type": "remove", "key": r.piece_key(piece)}})
	check(not a.has("error") and (a.plot.pieces as Array).is_empty(), "a %s is taken down with a full bag: %s" % [kind, a.get("error", "")])
	check(a.get("full", 0) == back and _owed().values().reduce(func(n: int, m: int) -> int: return n + m, 0) == back, "half its cost waits, %d, and the answer says so" % back)
	_shut()


## Stands the hero by a cache, however far off it is.
func _by_cache(cache: String) -> void:
	var spot: Dictionary = Game.realm.content.cache_spots[cache]
	var m: Dictionary = Game.realm.members[Game.hero]
	m["zone"] = spot["zone"]
	m["x"] = spot["x"]
	m["z"] = spot["z"]


func test_a_cache_that_fits_its_stacks() -> void:
	_open_up()
	# roast, leather and crowns: a full bag that has begun a stack of each has room for them, though not for a bandage
	_put("cons_roast")
	_put("mat_leather")
	_fill()
	_by_cache("lodge_cellar")
	var got := Game.at_once("member_flag", {"flag": "lodge_cellar"})
	check(not got.has("error") and got.full == 0, "it opens: %s" % got.get("error", ""))
	check(Game.count("cons_roast") == 3 and Game.count("mat_leather") == 4 and _places() == 27, "and all of it lies on the stacks")
	_shut()


func test_a_cache_while_healing_waits() -> void:
	_open_up()
	_put("cons_bandage", 2)
	_put("mat_copper")
	_put("mat_leather")
	_fill()
	var r := Game.realm
	r._begin()
	r._earn(Game.hero, "cons_draught", 2)
	r._settle()
	Game.sync()
	same(_owed(), {"cons_draught": 2}, "two draughts wait for a place")
	_by_cache("hollow")
	var got := Game.at_once("member_flag", {"flag": "hollow"})
	check(not got.has("error") and got.full == 0 and Game.count("cons_bandage") == 3, "the hollow's bandage is not lost for them: %s" % got)
	# nor is a foe's, where its stack has room
	var drops: Array = []
	r._begin()
	same(r._drop_into(Game.hero, {"item": "cons_bandage", "n": 1}, drops), 0, "a foe's bandage goes on the stack")
	same(r._drop_into(Game.hero, {"item": "cons_bandage", "n": 1}, drops), 1, "up to four")
	r._settle()
	Game.sync()
	check(Game.count("cons_bandage") == 4 and _owed() == {"cons_draught": 2}, "and no more of it waits than did")
	_shut()


func test_a_mates_pay_waits_with_the_mate() -> void:
	var r := Realm.new()
	r.bag_slots = 27
	r.set_now(1000000000000000)
	var ids: Array[String] = []
	for name_: String in ["Ann", "Ben"]:
		var p: String = r.ask("", "register")["id"]
		ids.append(r.ask(p, "create_character", {"name": name_, "look": {}})["id"])
		if name_ == "Ann":
			r.ask(p, "create_world", {"name": "Moor"})
			r.ask(ids[0], "enter")
		else:
			r.ask(ids[1], "join", {"code": r.world.code})
		r.ask(ids[-1], "heartbeat", {"zone": "over", "x": 1.5, "z": -22.0, "yaw": 0.0, "hp": 100.0})
	var quest := ""
	for id in r.content.shared_quests:
		if quest == "" and not r.content.quests[id].get("rewards", {}).get("items", []).is_empty():
			quest = id
	check(quest != "", "there is a party mission that pays in things")
	var steps: Array = r.content.quests[quest].steps
	for id in ids:
		r.characters[id]["quests"] = {quest: {"s": steps.size(), "b": 0, "done": false}}
	r.characters[ids[1]]["quests"][quest]["s"] = steps.size()
	r._begin()
	r._put_item(ids[1], "wpn_iron_mace", 26)
	r._settle()
	var pay: Array = r.content.quests[quest].rewards.items[0]
	var a := r.ask(ids[0], "quest", {"quest": quest, "op": "step"})
	check(a.get("done", false) and a.party == 1, "Ann ends %s for both: %s" % [quest, a.get("error", "")])
	check(not a.has("full") and not r.characters[ids[0]]["owed"].has(pay[0]) and r._count(ids[0], pay[0]) > 0, "hers is in her bag, and no word of a full one")
	check(r.characters[ids[1]]["owed"].has(pay[0]), "Ben's waits with him: %s" % r.characters[ids[1]]["owed"])
	r._begin()
	r._take_item(ids[1], "wpn_iron_mace", 1)
	r._settle()
	r.ask(ids[1], "heartbeat", {"zone": "over", "x": 1.5, "z": -22.0, "yaw": 0.0, "hp": 100.0})
	check(r._count(ids[1], pay[0]) > 0, "and comes with his next heartbeat once there is a place")


# ------------------------------------------------------------------ the hill

func test_the_most_a_swing_breaks() -> void:
	# the rule's own limits against the rock's
	for mat: int in DigField.ORE:
		var ore: Dictionary = GameData.ores[DigField.ORE[mat]]
		same(Realm.HILL_ORE.get(ore.item, 0), int(ore.tier), "%s and the pick it wants" % ore.item)
	same(Realm.HILL_ORE.size(), DigField.ORE.size(), "and no other ore")
	var most := 0
	for i in 1000:
		var at := Vector3(i % 10, floori(i / 10.0) % 10, floori(i / 100.0)) * DigField.CELL / 10.0
		var n := 0
		for x in range(-2, 4):
			for y in range(-2, 4):
				for z in range(-2, 4):
					n += 1 if (Vector3(x, y, z) * DigField.CELL).distance_to(at) <= Player.DIG_RADIUS else 0
		most = maxi(most, n)
	var left := DigField.PER_ITEM - 1
	@warning_ignore("integer_division")
	same(Realm.HILL_MOST, (most + left) / DigField.PER_ITEM, "the most of one ore, %d points in the ball" % most)
	@warning_ignore("integer_division")
	same(Realm.HILL_MOST_ALL, (most + left * DigField.ORE.size()) / DigField.PER_ITEM, "the most of all together")


func test_the_hills_ore() -> void:
	_open_up("Wren", [["wpn_stone_pick", 1]])
	same([Realm.HILL, Hearthfen.DIG_AT], [HILL, HILL], "the realm and the village have the hill where the land has it")
	same(Game.at_once("hill_ore", {"broke": {"mat_copper": 1}}).get("error", ""), "Too far away", "not from the village")
	_go(HILL + Vector2(14, 0))
	for no: Variant in [null, 3, {}, {"mat_copper": 0}, {"mat_copper": -1}, {"mat_gold": 1}, {"mat_copper": 1, "gem_ruby": 1}, {"mat_copper": 7}, {"mat_copper": 5, "mat_stone": 5}]:
		same(Game.at_once("hill_ore", {"broke": no}).get("error", ""), "The hill did not give that", "not %s" % [no])
	same(Game.at_once("hill_ore", {"broke": {"mat_coal": 1}}).get("error", ""), "That rock wants a stronger pick", "coal wants a better pick")
	same(Game.at_once("hill_ore", {"broke": {"mat_stone": 1, "mat_iron": 1}}).get("error", ""), "That rock wants a stronger pick", "and iron, even among stone")
	var xp: int = Game.sheet["xp"]
	var r := Game.at_once("hill_ore", {"broke": {"mat_copper": 2.0, "mat_stone": 1}})
	same(r.get("got", {}), {"mat_copper": 2, "mat_stone": 1}, "copper and stone come loose")
	check(r.full == 0 and Game.count("mat_copper") == 2 and Game.count("mat_stone") == 1, "and are in the bag")
	same(Game.sheet["xp"], xp, "digging teaches nothing, as in the web game")
	same(Game.at_once("hill_ore", {"broke": {"mat_copper": 1}}).get("error", ""), "Mining too fast", "one swing at a time")
	_wait(0.36)
	check(not Game.at_once("hill_ore", {"broke": {"mat_copper": 1}}).has("error"), "then the next")
	# the load, as a gather has it
	for i in 6:
		_wait(0.42)
		Game.beat()
		Game.at_once("hill_ore", {"broke": {"mat_copper": 6}})
	same(Game.count("mat_copper") + Game.count("mat_stone"), 40, "forty of raw things and no more")
	var lying := 0
	for g: Dictionary in Game.ground.values():
		lying += int(g["count"]) if g["def"] == "mat_copper" else 0
	same(lying, 0, "nothing over yet")
	_wait(0.42)
	same(Game.at_once("hill_ore", {"broke": {"mat_copper": 3}}).get("full", 0), 3, "the next finds no room")
	same(Game.ground.size(), 1, "and lies there")
	_shut()

	_open_up("Bare")
	_go(HILL + Vector2(14, 0))
	same(Game.at_once("hill_ore", {"broke": {"mat_stone": 1}}).get("error", ""), "That rock wants a stronger pick", "nor with bare hands")
	_put("wpn_stone_pick")
	_fill()
	r = Game.at_once("hill_ore", {"broke": {"mat_stone": 2}})
	check(r.get("full", 0) == 2 and (r.got as Dictionary).is_empty() and Game.ground.size() == 1, "a bag with no place leaves it on the ground")
	# digging on with a full bag: one heap grows, instead of a new one for each swing
	for i in 250:
		_wait(0.42)
		Game.beat()
		Game.at_once("hill_ore", {"broke": {"mat_stone": 1}})
	var most := 0
	var lying_ := 0
	for g: Dictionary in Game.ground.values():
		most = maxi(most, int(g["count"]))
		lying_ += int(g["count"])
	check(lying_ == 252 and most <= 40 and Game.ground.size() == 7, "252 stones in heaps of forty at most: %d in %d" % [lying_, Game.ground.size()])
	var maces := _uid("wpn_iron_mace")
	Game.realm.trading = true
	check(Game.at_once("drop", {"uid": maces, "n": 1}).get("ok", false), "and there is still ground to drop a thing on")
	_shut()


## The rock itself, dug as the player digs it: whatever it gives, the realm takes in.
func test_a_tunnel_into_the_hill() -> void:
	_open_up()
	_put("wpn_cookie_pick")
	_go(HILL + Vector2(14, 0))
	var field := DigField.new()
	var broke: Dictionary = {}
	var swings := 0
	var no: Array[String] = []
	for i in 400:
		var at := Vector3(3.0 + (i % 80) * 0.3, 8.0 - floori(i / 80.0) * 1.2, 16.0)
		var r := field.dig(at, Player.DIG_RADIUS, 4)
		_wait(Player.SWING_TIME)
		if (r.drops as Dictionary).is_empty():
			continue
		swings += 1
		Game.beat()
		var a := Game.at_once("hill_ore", {"broke": r.drops})
		if a.has("error"):
			no.append("%s for %s" % [a.error, r.drops])
			continue
		for id: String in r.drops:
			broke[id] = broke.get(id, 0) + int(r.drops[id])
	check(swings > 50 and no.is_empty(), "%d swings, none refused: %s" % [swings, no.slice(0, 3)])
	var there: Dictionary = {}
	for i: Dictionary in Game.bag:
		if broke.has(i["def"]):
			there[i["def"]] = there.get(i["def"], 0) + int(i["count"])
	for g: Dictionary in Game.realm.ground.values():
		there[g["def"]] = there.get(g["def"], 0) + int(g["count"])
	check(broke.size() > 1 and broke.keys().all(func(id: String) -> bool: return there.get(id, 0) == broke[id]), "in the bag or on the ground, nothing is lost: %s of %s" % [there, broke])
	_shut()


# ------------------------------------------------------------------ foes

func test_a_goblin_of_the_camp() -> void:
	_open_up()
	_go(Vector2(-8, 20))
	_go(Vector2(-16, 44))
	_go(Vector2(-26, 68))
	_go(Vector2(-37, 90))
	var at := {"mob": "g1", "x": -39.0, "z": 93.0}
	_put("coin_crown", 10)
	same(Game.at_once("mob_killed", at).get("why", ""), "unengaged", "nobody fought it")
	check(Game.at_once("mob_engage", at).get("new", false), "the fight begins")
	_wait(3.0)
	check(Game.at_once("mob_killed", at).get("ok", false), "it falls")
	_fill()
	Game.realm.deal(PackedFloat64Array([0.0, 0.0, 0.0]))
	var r := Game.at_once("mob_reward", {"mob": "g1"})
	check(r.get("ok", false) and r.xp_gained == 14 and Game.sheet["xp"] == 14, "14 experience: %s" % r)
	same(Game.sheet["kill_counts"], {"goblin": 1}, "and a goblin counted")
	same(Game.count("coin_crown"), 13, "its crowns need no place")
	same(_owed(), {"mat_leather": 1, "mat_fibre": 2}, "its leather and fibre wait")
	same(r.full, 3, "and the answer says so")
	check(Game.at_once("mob_reward", {"mob": "g1"}).xp_gained == 14 and Game.sheet["xp"] == 14, "asked again it answers the same and pays nothing")
	_wait(1.0)
	check(Game.at_once("mob_engage", at).get("dead", false), "it stays down")
	_shut()


func test_a_foes_healing_is_left_behind() -> void:
	_open_up()
	_put("cons_bandage", 4)
	var r := Game.realm
	var drops: Array = []
	r._begin()
	same(r._drop_into(Game.hero, {"item": "cons_bandage", "n": 2}, drops), 2, "over the limit nothing is taken up")
	r._settle()
	check(r.characters[Game.hero]["owed"].is_empty() and drops.is_empty(), "nor does it wait: that is the web's own limit")
	_shut()


func test_cookie_at_the_ring() -> void:
	_open_up()
	_put("wpn_steel_sword")
	Game.at_once("equip", {"uid": _uid("wpn_steel_sword")})
	_fill()
	check(Game.at_once("boss_hit", {"boss": "cookie"}).has("error"), "not from the road's start")
	for at: Vector2 in [Vector2(0, 0), Vector2(2, 30), Vector2(5, 55)]:
		_go(at)
	var r: Dictionary = {}
	for i in 200:
		_wait(0.5)
		Game.beat()
		r = Game.at_once("boss_hit", {"boss": "cookie", "heavy": true})
		if r.has("error") or r.dead:
			break
	check(r.get("dead", false) and r.get("granted", false), "he falls and pays: %s" % r.get("error", ""))
	check(Game.flag("cookie"), "the world knows")
	same(Game.sheet["xp"], 400, "400 experience")
	same(Game.count("coin_crown"), 80, "80 crowns")
	same(_owed(), {"wpn_cookie_blade": 1, "wpn_cookie_pick": 1, "key_cookie_core": 1}, "his three gifts wait")
	same(r.get("full", 0), 3, "and the answer says so")
	_wait(1.0)
	Game.at_once("boss_hit", {"boss": "cookie", "heavy": true})
	check(Game.sheet["xp"] == 400 and _owed().size() == 3 and Game.count("coin_crown") == 80, "only once")
	for def: String in ["wpn_cookie_blade", "wpn_cookie_pick", "key_cookie_core"]:
		var was := Game.count("coin_crown")
		for at: Vector2 in [Vector2(2, 30)]:
			_go(at)
		check(not _sell_one().has("error") and Game.count("coin_crown") > was, "a mace is sold")
		same(Game.count(def), 1, def + " is handed over")
	check(_owed().is_empty(), "all of it")
	_shut()


## The village's own Cookie falls by his own health and not by boss_hit.
func test_a_great_foe_that_fell() -> void:
	_open_up()
	for no: Dictionary in [{"boss": "nobody"}, {"kind": "nobody"}, {}]:
		check(Game.at_once("felled", no).has("error"), "nothing is paid for %s" % no)
	check(Game.at_once("felled", {"boss": "cookie"}).get("granted", false) and Game.flag("cookie"), "he pays, and the world knows")
	var paid := [Game.sheet["xp"], Game.count("coin_crown"), Game.count("key_cookie_core"), _owed().size()]
	same(paid, [400, 80, 1, 0], "what boss_hit pays")
	check(not Game.at_once("felled", {"boss": "cookie"}).get("granted", true), "a second time he does not")
	same([Game.sheet["xp"], Game.count("coin_crown"), Game.count("key_cookie_core"), _owed().size()], paid, "nothing more came")
	_shut()


## Only a quest that waits for more than the load has it: what is short of its number, and not one more.
func test_a_quest_goes_past_the_load() -> void:
	_open_up()
	var r := Game.realm
	_put("mat_stone", 40)
	same([r._terrain_room(Game.hero, "mat_fibre", false), r._terrain_room(Game.hero, "mat_copper", false)], [0, 0], "forty is a full load")
	(r.characters[Game.hero]["quests"] as Dictionary)["q_penn"] = {"s": 0, "b": 0, "done": false}
	same([r._terrain_room(Game.hero, "mat_fibre", false), r._terrain_room(Game.hero, "mat_copper", false)], [4, 0], "Penn waits for four of fibre")
	_put("mat_fibre", 3)
	same(r._terrain_room(Game.hero, "mat_fibre", false), 1, "then for one")
	_put("mat_fibre", 1)
	same(r._terrain_room(Game.hero, "mat_fibre", false), 0, "then for none")
	_shut()


# ------------------------------------------------------------------ where they stand

## Waking, coming home from a friend's world, being freed from rock: a place nobody walked to.
func test_set_down() -> void:
	_open_up()
	var far := Vector2(5, 55)
	var there := func() -> Vector2:
		var m: Dictionary = Game.realm.members[Game.hero]
		return Vector2(m["x"], m["z"])
	_wait(0.5)
	Game.place = Zones.here(far)
	Game.beat()
	check(there.call().distance_to(far) > 1.0, "nobody walks 77 metres in half a second: %s" % there.call())
	for no: Array in [["over", NAN, 0.0], ["over", 5000.0, 0.0], ["nowhere", 0.0, 0.0], ["over", null, 0.0]]:
		check(Game.at_once("set_down", {"zone": no[0], "x": no[1], "z": no[2]}).has("error"), "nor are they set down at %s" % [no])
	check(not Game.at_once("set_down", {"zone": "over", "x": far.x, "z": far.y}).has("error"), "the game sets them down")
	same(there.call(), far, "and there they stand")
	_wait(1.0)
	Game.place = Zones.here(far + Vector2(3, 0))
	Game.beat()
	check(there.call().distance_to(far + Vector2(3, 0)) < 0.01, "and walk on from")
	_shut()


## Whoever is only a guest in a realm cannot say any of it.
func test_not_by_a_guest() -> void:
	var r := Realm.new()
	r.set_now(1000000000000000)
	var ids: Array[String] = []
	for name_: String in ["Ann", "Ben"]:
		var p: String = r.ask("", "register")["id"]
		ids.append(r.ask(p, "create_character", {"name": name_, "look": {}})["id"])
		if name_ == "Ann":
			r.ask(p, "create_world", {"name": "Moor"})
			r.host = ids[0]
			r.ask(ids[0], "enter")
		else:
			r.ask(ids[1], "join", {"code": r.world.code})
		r.ask(ids[-1], "heartbeat", {"zone": "over", "x": 1.5, "z": -22.0, "yaw": 0.0, "hp": 100.0})
	for call_: Array in [["felled", {"boss": "cookie"}], ["felled", {"kind": "goblin"}], ["set_down", {"zone": "over", "x": 5.0, "z": 55.0}], ["pulled_up", {"part": 0.3}]]:
		same(r.ask(ids[1], call_[0], call_[1]).get("error", ""), "Only the world's own console can say that", "%s is not for a guest" % call_[0])
	check(not r.world.flags.has("cookie") and r.characters[ids[1]]["xp"] == 0, "nothing came of it")
	check(r.ask(ids[0], "felled", {"kind": "goblin"}).get("xp_gained", 0) > 0, "it is for the one whose world it is")


# ------------------------------------------------------------------ the save

## By a friend whose console our own realm does not know of (GB-GODOT-83).
func test_pulled_up() -> void:
	_open_up()
	same(Game.at_once("pulled_up", {"part": 0.3}).get("error", ""), "You are on your feet", "nobody lies there")
	Game.hp = 0.0
	Game.beat()
	same(Game.sheet["hp"], 0.0, "down")
	for part: Variant in [0.31, 1.0, 0.0, -1.0, NAN, INF, "all", null]:
		check(Game.at_once("pulled_up", {"part": part}).has("error"), "not with %s of their health" % part)
	same(Game.sheet["hp"], 0.0, "still down")
	check(not Game.at_once("pulled_up", {"part": 0.3}).has("error"), "with a third of it they are")
	same(Game.sheet["hp"], 30.0, "which the journey keeps")
	Game.hp = 30.0
	Game.beat()
	same(Game.sheet["hp"], 30.0, "and goes on from")
	same(int(Game.sheet["deaths"]), 0, "nobody died of it")
	_shut()


func test_what_waits_is_kept() -> void:
	Game.folder = SAVES + "_journeys"
	for tail: String in ["", ".bak"]:
		DirAccess.remove_absolute(Game.path(0) + tail)
	Game.keeps = true
	Game.game_time = true
	Game.overlay = VILLAGE
	same(Game.begin(0, "Wren", {}), "", "a journey that is written")
	_go(SPAWN)
	_fill()
	var r := Game.realm
	r._begin()
	r._earn(Game.hero, "wpn_steel_sword", 1)
	r._earn(Game.hero, "mat_leather", 5)
	r._settle()
	Game.sync()
	var hour := Game.realm.world.hour as float
	Game.leave()
	same(Game.open(0), "", "opened again")
	same(_owed(), {"wpn_steel_sword": 1, "mat_leather": 5}, "it still waits")
	same(_owed().keys(), ["wpn_steel_sword", "mat_leather"], "in its order")
	same(_places(), 27, "and the bag is as it was")
	check(Game.realm.content.spawns.has("g1") and Game.realm.bag_slots == 27, "with the village's rows and the 27 places")
	near(Game.realm.world.hour, hour, 0.05, "at the hour it was left")
	_sell_one()
	check(Game.count("wpn_steel_sword") == 1 and _owed() == {"mat_leather": 5}, "and is handed over")
	var data := Game.realm.to_data()
	Game.leave()

	# a save from before this, one with nonsense in it, and one from a newer game
	var c: Dictionary = data.characters.values()[0]
	c.erase("owed")
	var old := Realm.from_data(data.duplicate(true), Realm.Content.laid_over(VILLAGE))
	check(old.load_notes.is_empty() and old.characters.values()[0]["owed"] == {}, "an old save opens, and nothing waits: %s" % old.load_notes)
	c["owed"] = {"mat_leather": -2, "mat_bone": "x", "mat_wood": 3.0, "from_a_newer_build": 2}
	var odd := Realm.from_data(data.duplicate(true), Realm.Content.laid_over(VILLAGE))
	odd.bag_slots = 27
	var id: String = odd.characters.keys()[0]
	same(odd.characters[id]["owed"], {"mat_wood": 3, "from_a_newer_build": 2}, "what makes no sense is dropped, what is not known is kept")
	odd._begin()
	odd._drop_stack(id, odd._bag(id).values().filter(func(i: Dictionary) -> bool: return i["def"] == "wpn_iron_mace")[0]["uid"])
	odd._settle()
	odd.ask(id, "equip", {"uid": ""})
	same(odd.characters[id]["owed"], {"from_a_newer_build": 2}, "and goes on waiting for the build that knows it")
	for tail: String in ["", ".bak"]:
		DirAccess.remove_absolute(Game.path(0) + tail)
	DirAccess.remove_absolute(Game.folder)
	_shut()


func test_friends_trade_within_their_places() -> void:
	var r := Realm.new()
	r.bag_slots = 27
	r.trading = true
	r.set_now(1000000000000000)
	var ids: Array[String] = []
	for name_: String in ["Ann", "Ben"]:
		var p: String = r.ask("", "register")["id"]
		ids.append(r.ask(p, "create_character", {"name": name_, "look": {}})["id"])
		if name_ == "Ann":
			r.ask(p, "create_world", {"name": "Moor"})
			r.ask(ids[0], "enter")
		else:
			r.ask(ids[1], "join", {"code": r.world.code})
		r.ask(ids[-1], "heartbeat", {"zone": "over", "x": 1.5, "z": -22.0, "yaw": 0.0, "hp": 100.0})
	r._begin()
	r._put_item(ids[0], "wpn_iron_sword", 2)
	r._put_item(ids[1], "wpn_iron_mace", 26)
	r._settle()
	var swords := r._bag(ids[0]).values().filter(func(i: Dictionary) -> bool: return i["def"] == "wpn_iron_sword")
	var mace: Dictionary = r._bag(ids[1]).values().filter(func(i: Dictionary) -> bool: return i["def"] == "wpn_iron_mace")[0]
	for gives: Array in [[1, false], [2, true]]:
		var x: String = r.ask(ids[0], "xchg_open", {"target": ids[1]})["trade"]["id"]
		r.ask(ids[0], "xchg_offer", {"xchg": x, "offer": [{"uid": swords[0]["uid"], "n": 1}]})
		var t := r.ask(ids[1], "xchg_offer", {"xchg": x, "offer": [{"uid": mace["uid"], "n": 1}] if gives[1] else []})
		r.ask(ids[0], "xchg_accept", {"xchg": x, "version": t["trade"]["version"]})
		var done := r.ask(ids[1], "xchg_accept", {"xchg": x, "version": t["trade"]["version"]})
		if gives[1]:
			check(done.ok and r._count(ids[1], "wpn_iron_sword") == 1, "one for one goes through with a full bag: %s" % done.get("why", done.get("error", "")))
		else:
			check(not done.ok and done.get("why", "") == "full" and r._count(ids[0], "wpn_iron_sword") == 2, "a gift into a full bag does not")


func test_the_ore_under_the_land() -> void:
	_open_up("Wren", [["wpn_stone_pick", 1]])
	same(Game.at_once("land_ore", {"broke": {"mat_cloth": 1}}).get("error", ""), "The rock did not give that", "only what is ore")
	same(Game.at_once("land_ore", {"broke": {"mat_silver": 1}}).get("error", ""), "That rock wants a stronger pick", "silver wants a better pick")
	same(Game.at_once("land_ore", {"broke": {"mat_tin": 7}}).get("error", ""), "The rock did not give that", "no more than a swing can")
	same(Game.at_once("land_ore", {"broke": {"mat_tin": 2}}).get("got", {}), {"mat_tin": 2}, "tin comes loose anywhere in the land")
	same(Game.count("mat_tin"), 2, "and is in the bag")
	_shut()


func test_what_a_cave_holds_is_found_once() -> void:
	_open_up("Wren", [["wpn_stone_pick", 1]])
	var fern: Dictionary = GameData.table("caves")["cave_fernhollow"]
	var moss: Dictionary = GameData.table("caves")["cave_mosshollow"]
	same(Game.at_once("find", {"id": "c_nowhere"}).get("error", ""), "There is nothing like that", "no such hoard")
	same(Game.at_once("find", {"id": moss.vein}).get("error", ""), "Too far away", "a wall is broken from close by")
	_go(Vector2(fern.x, fern.z))
	var row: Dictionary = GameData.table("cave_layouts")["cave_fernhollow"].finds.filter(func(f: Dictionary) -> bool: return f.id == "c_cave_fernhollow")[0]
	var had: Array = row.loot.map(func(one: Array) -> int: return Game.count(one[0]))
	check(not Game.at_once("find", {"id": row.id}).has("error"), "a hoard is opened")
	for i: int in row.loot.size():
		same(Game.count(row.loot[i][0]) - had[i], int(row.loot[i][1]), "which holds %s" % row.loot[i][0])
	same(Game.codex.get("fd"), [row.id], "the diary has it, where the web game keeps it")
	same(Game.at_once("find", {"id": row.id}).get("error", ""), "You have found that already", "and only once")
	Game.note("read", true)
	same(Game.at_once("codex").get("fd"), [row.id], "a later note loses nothing of it")
	_go(Vector2(moss.x, moss.z))
	same(Game.at_once("find", {"id": moss.vein}).get("error", ""), "That wants a Copper Pick", "the wall wants its pick")
	_put("wpn_copper_pick")
	check(not Game.at_once("find", {"id": moss.vein}).has("error"), "which breaks it")
	same([Game.count("mat_dusk_quartz"), Game.codex.get("mg")], [2, [moss.vein]], "and it pays")
	_shut()
