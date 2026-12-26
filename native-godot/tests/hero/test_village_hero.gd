extends Suite
## The web game's hero in today's village: walking, running, looking, working, fighting and the old names, on flat ground
## with a real journey under it. Played through the controller wherever a player would.

const HERE := Vector3(40, 0, 60)

var hero: VillageHero
var land: Node3D
var heard: Array[String] = []


func _open(aid: Array = []) -> void:
	Game.keeps = false
	Game.game_time = true
	same(Game.begin(0, "Wren", {}, aid), "", "a journey begins")
	land = Node3D.new()
	add_child(land)
	Land.root = land
	Land._maker = null
	Land.zone = "over"
	Game.hour = 12.0
	var ground := StaticBody3D.new()
	var shape := CollisionShape3D.new()
	shape.shape = BoxShape3D.new()
	(shape.shape as BoxShape3D).size = Vector3(200, 2, 200)
	shape.position = Vector3(40, -1, 60)
	ground.add_child(shape)
	ground.add_to_group("test_ground")
	add_child(ground)
	hero = VillageHero.new()
	hero.home = HERE
	add_child(hero)
	hero.place_at(HERE, 0.0)
	heard.clear()
	hero.said.connect(func(t: String) -> void: heard.append(t))
	await frames(4)


func _close() -> void:
	for a: JoyAxis in [JOY_AXIS_LEFT_X, JOY_AXIS_LEFT_Y, JOY_AXIS_RIGHT_X, JOY_AXIS_RIGHT_Y, JOY_AXIS_TRIGGER_LEFT, JOY_AXIS_TRIGGER_RIGHT]:
		axis(a, 0.0)
	for f in get_tree().get_nodes_in_group("foes"):
		f.queue_free()
	for g in get_tree().get_nodes_in_group("test_ground"):
		g.queue_free()
	hero.queue_free()
	land.queue_free()
	await frames(2)
	Near.clear()
	Game.leave()
	Land.root = null
	Land.zone = ""
	Game.keeps = true
	Game.game_time = false


## Puts these on the hotbar in place of what a new character has.
func _bar(ids: Array[String]) -> void:
	hero.bag.stacks.clear()
	for id in ids:
		hero.bag.stacks.append({"def": id, "count": 3 if GameData.item(id).kind == "consumable" else 1, "equipped": false})
	hero.bag.changed.emit()


func _foe(at: Vector3, kind := "goblin", boss := "") -> SliceFoe:
	var f := SliceFoe.make(kind, at, null, boss)
	f.target = hero
	add_child(f)
	return f


## The village's foes as the hero sees them.
func _old() -> Array[OldFoe]:
	var out: Array[OldFoe] = []
	for t: Target in Target.all:
		if t is OldFoe:
			out.append(t)
	return out


func _until(what: Callable, n := 300) -> bool:
	for i in n:
		if what.call():
			return true
		await frames(1)
	return false


func test_walks_at_the_rim_and_runs_on_l3() -> void:
	await _open()
	axis(JOY_AXIS_LEFT_Y, -1.0)
	await frames(60)
	near(hero.velocity.length(), 4.2, 0.05, "the stick's rim is a full walk")
	check(not hero.sprinting, "and not a run")
	await tap(JOY_BUTTON_LEFT_STICK)
	await frames(60)
	near(hero.velocity.length(), 6.4, 0.05, "L3 runs, and goes on when it is let go")
	near(hero.stamina, hero.max_stamina, 0.01, "running is free out of a fight")
	hero.combat = 3.0
	hero.stamina = 60.0
	await frames(30)
	near(hero.stamina, 60.0 - 11.0 * 0.5, 0.5, "in a fight it costs 11 a second")
	hero.combat = 0.0
	axis(JOY_AXIS_LEFT_Y, -0.3)
	await frames(10)
	axis(JOY_AXIS_LEFT_Y, -1.0)
	await frames(60)
	near(hero.velocity.length(), 4.2, 0.05, "the run ends when the stick comes back")
	await tap(JOY_BUTTON_LEFT_STICK)
	await tap(JOY_BUTTON_LEFT_STICK)
	await frames(60)
	near(hero.velocity.length(), 4.2, 0.05, "a second L3 ends it too")
	axis(JOY_AXIS_LEFT_Y, 0.0)
	await frames(40)
	Pad.using_pad = false
	Input.action_press("move_forward")
	await frames(60)
	near(hero.velocity.length(), 6.4, 0.05, "a key held runs")
	Input.action_release("move_forward")
	Pad.using_pad = true
	await _close()


func test_looks_with_the_stick() -> void:
	await _open()
	hero.set_process(false)
	var was := hero.cam_yaw
	axis(JOY_AXIS_RIGHT_X, 1.0)
	await frames(1)
	hero._process(0.1)
	near(angle_difference(was, hero.cam_yaw), -0.29 * Settings.part("look_speed"), 0.003, "the rim turns 2.9 a second")
	was = hero.cam_yaw
	hero.blocking = true
	hero._process(0.1)
	near(angle_difference(was, hero.cam_yaw), -0.29 * Settings.part("aim_speed"), 0.003, "slower behind a shield")
	hero.blocking = false
	axis(JOY_AXIS_RIGHT_X, 0.0)
	near(Hero.ease_in(0.5), 0.5 * (0.35 + 0.65 * 0.5), 0.0001, "a half lean is eased")
	near(Hero.ease_in(-1.0), -1.0, 0.0001, "the rim is whole")
	hero.turn_view(0.0, 9.0)
	near(hero.cam_pitch, 1.05, 0.0001, "from behind it looks down so far")
	hero.turn_view(0.0, -9.0)
	near(hero.cam_pitch, -0.15, 0.0001, "and up so far")
	hero.set_first_person(true)
	hero.look(0.0, -9.0)
	near(hero.cam_pitch, 1.51, 0.0001, "in first person further down")
	hero.look(0.0, 9.0)
	near(hero.cam_pitch, -1.4, 0.0001, "and up")
	hero.set_process(true)
	await _close()


func test_the_view() -> void:
	await _open()
	await frames(60)
	near(hero.camera.fov, 60.0, 0.01, "from behind the view is 60 degrees")
	near(hero._dist, 5.8, 0.05, "5.8 m back")
	axis(JOY_AXIS_LEFT_Y, -1.0)
	await tap(JOY_BUTTON_LEFT_STICK)
	await frames(40)
	near(hero.camera.fov, 60.0, 0.01, "also at a run")
	axis(JOY_AXIS_LEFT_Y, 0.0)
	await tap(JOY_BUTTON_RIGHT_STICK)
	await frames(60)
	check(hero.first_person and not hero.body.visible, "R3 looks through their own eyes")
	near(hero.camera.fov, float(Settings.value("fov")), 0.01, "with the player's own angle")
	near(hero.camera.global_position.y - hero.global_position.y, 1.62, 0.05, "from the height of the eyes")
	await tap(JOY_BUTTON_RIGHT_STICK)
	var cookie := _foe(hero.global_position + Vector3(0, 0, 30), "cookie", "cookie")
	await frames(120)
	near(hero._dist, 5.8, 0.05, "a boss who has not seen us changes nothing")
	cookie.state = SliceFoe.CHASE
	cookie.set_physics_process(false)
	await frames(180)
	near(hero._dist, 7.4, 0.05, "7.4 m back while a boss fights")
	cookie.fall()
	await frames(180)
	near(hero._dist, 5.8, 0.05, "and back again")
	Land.zone = "mine"
	await frames(180)
	near(hero._dist, 5.4, 0.05, "5.4 m under a roof")
	Land.zone = "over"
	await _close()


func test_the_lantern() -> void:
	await _open()
	same([hero.night_at(12.0), hero.night_at(0.0)], [0.0, 1.0], "day at noon, night at midnight")
	await frames(180)
	near(hero._lantern.light_energy, 7.0 / PI * 0.45 * hero.night_at(VillageHero.DUSK), 0.03, "a little of it in the village's standing dusk")
	Land.zone = "mine"
	await frames(180)
	near(hero._lantern.light_energy, 7.0 / PI, 0.05, "all of it under a roof")
	Land.zone = "over"
	await _close()


func test_wears_what_is_worn() -> void:
	await _open()
	check(hero.figure is HeroFigure, "one of the five stands there")
	check(hero.figure == hero.body, "figure and body are one")
	_bar(["arm_stump_shield", "wpn_stone_knife"])
	hero.bag.equip(0)
	hero.bag.equip(1)
	var f := hero.figure as HeroFigure
	same([f._main, f._off], ["wpn_stone_knife", "arm_stump_shield"], "knife and shield in hand")
	hero.yaw = 0.0
	hero.velocity = Vector2(1.0, 2.0)
	hero._pose()
	near(f.person._want.x if f.person._want.x else f.person._going.x, 1.0, 1.01, "goes sideways as well")
	await _close()


func test_rides_without_a_horse_to_show() -> void:
	await _open()
	hero.growth.level = 5
	hero.whistle()
	await frames(50)
	check(not hero.riding, "nobody rides what cannot be seen")
	hero._mount()
	check(hero.riding, "in the saddle, and nothing breaks for want of a horse's body")
	axis(JOY_AXIS_LEFT_Y, -1.0)
	await frames(60)
	near(hero.velocity.length(), 7.6, 0.05, "a trot at the rim")
	Land.zone = "mine"
	await frames(2)
	check(not hero.riding, "on foot under a roof")
	Land.zone = "over"
	await _close()


func test_falls_out_of_the_world() -> void:
	await _open()
	hero.global_position = Vector3(55, -30, 70)
	hero.grounded = false
	Land.floors.append(func(x: float, _z: float, _y: float, h: float) -> float: return -500.0 if x > 50.0 else h)
	await frames(3)
	Land.floors.clear()
	near(hero.global_position.distance_to(HERE), 0.0, 0.2, "set down at home")
	await _close()


func test_steps_the_hotbar() -> void:
	await _open()
	_bar(["wpn_stone_knife"])
	await tap(JOY_BUTTON_RIGHT_SHOULDER)
	same([hero.hot(), hero.bag.stacks[0].equipped], [0, true], "RB takes the one thing there is")
	await tap(JOY_BUTTON_RIGHT_SHOULDER)
	same(hero.hot(), 0, "and with one thing does nothing more")
	_bar(["wpn_stone_knife", "cons_bandage", "arm_stump_shield", "wpn_worn_pick" if not GameData.item("wpn_worn_pick").is_empty() else "wpn_stone_pick"])
	hero._on_bar = ""
	hero.hp = 50.0
	await tap(JOY_BUTTON_RIGHT_SHOULDER)
	check(hero.bag.stacks[0].equipped, "the first place: the knife is put on")
	await tap(JOY_BUTTON_RIGHT_SHOULDER)
	same([hero.hot(), hero.bag.stacks[1].count], [1, 3], "the second: the bandage is only stood on")
	near(hero.hp, 50.0, 1.0, "and mends nothing yet")
	await tap(JOY_BUTTON_RIGHT_SHOULDER)
	check(hero.holding_pick() and not hero.bag.stacks[0].equipped, "the next: the pick, in place of the knife")
	check(not hero.bag.stacks[2].equipped, "past the shield: armour is put on in the backpack")
	await tap(JOY_BUTTON_RIGHT_SHOULDER)
	same(hero.hot(), 0, "and round again")
	await tap(JOY_BUTTON_LEFT_SHOULDER)
	same(hero.hot(), 3, "LB goes the other way")
	hero.select(1)
	hero.hp = 50.0
	hero.select(1)
	same([hero.bag.stacks[1].count, hero.hp], [2, 78.0], "a second press on the bandage uses it")
	check(hero.use_selected() and hero.bag.stacks[1].count == 1, "so does X with nothing in front")
	hero.hp = hero.max_hp
	check(hero.use_selected() and hero.bag.stacks[1].count == 1 and heard.has("Already whole."), "but not on somebody whole")
	hero.select(3)
	check(not hero.use_selected(), "a pick is not eaten")
	await tap(JOY_BUTTON_Y)
	check(hero.bag.stacks[0].equipped, "Y changes the pick for the knife")
	await tap(JOY_BUTTON_Y)
	check(hero.holding_pick() and not hero.bag.stacks[2].equipped, "and back again, and leaves the shield alone")
	await _close()


func test_what_x_would_use_is_shown() -> void:
	var m := await start()
	var p: VillageHero = m.player
	m.set_down(m.world.spawn, 0.0)
	await frames(10)
	var plate := func(i: int) -> StyleBox: return (m.hud._slots.get_child(i) as PanelContainer).get_theme_stylebox("panel")
	var at := p.bag.stacks.find_custom(func(s: Dictionary) -> bool: return s.def == "cons_bandage")
	same([m.hud._prompt_row.visible, plate.call(at)], [false, m.hud._slot_style], "a bandage among the rest")
	for i in Inventory.HOTBAR:
		if p.hot() != at:
			await tap(JOY_BUTTON_RIGHT_SHOULDER)
	same([p.hot(), plate.call(at)], [at, m.hud._held_style], "RB comes to it, and it is seen")
	check(m.hud._prompt_row.visible and m.hud._prompt.text == "Use Bandage", "with what X does: " + m.hud._prompt.text)
	p.hp = 50.0
	await tap(JOY_BUTTON_X)
	check(p.hp >= 78.0 and p.bag.count_of("cons_bandage") == 1, "and X does it (%.1f)" % p.hp)
	m.set_down(m.world.tanic + Vector3(2, 0.1, 0), 0.0)
	await frames(10)
	same(m.hud._prompt.text, "Speak to Tanic", "somebody in front comes first")
	await stop(m)


func test_mends() -> void:
	await _open()
	_bar(["wpn_stone_knife", "cons_bandage"])
	check(not hero.heal(), "nobody whole is bandaged")
	hero.hp = 40.0
	press(JOY_BUTTON_LEFT_SHOULDER, true)
	await frames(2)
	await tap(JOY_BUTTON_B)
	press(JOY_BUTTON_LEFT_SHOULDER, false)
	await frames(2)
	near(hero.hp, 68.0, 0.5, "LB + B binds a wound")
	check(not hero.dodging() and hero.hot() == -1, "and neither rolls nor steps the hotbar")
	_bar(["wpn_stone_knife"])
	check(not hero.heal() and heard[-1].begins_with("Nothing to heal with"), "nothing to heal with")
	await _close()


func test_mends_from_the_journey() -> void:
	await _open([["cons_bandage", 2]])
	hero.bag.stacks.assign(Game.bag.map(func(s: Dictionary) -> Dictionary: return s.duplicate()))
	same(hero.carried(), Game.bag, "a bag of the realm's is read from the realm")
	hero.hp = 40.0
	check(hero.heal(), "the realm takes a bandage")
	near(hero.hp, 68.0, 0.5, "and it mends")
	same(Game.count("cons_bandage"), 1, "one is gone")
	await _close()


## The browser game's hunger: how it falls, what it does, what raw meat gives, and that the diary keeps it.
func test_hunger() -> void:
	await _open()
	JourneyAid.give("mat_meat", 2)
	var bag := JourneyBag.new()
	hero.bag = bag
	bag.follow_game()
	await frames(1)
	var rules: Dictionary = GameData.table("hunger").hunger
	var told: Array[String] = []
	var hear := func(words: String) -> void: told.append(words)
	Game.said.connect(hear)
	hero.hunger = 60.0
	hero.combat = 0.0
	await frames(120)
	near(hero.hunger, 60.0 - float(rules.HUNGER_DRAIN) / 30.0, 0.02, "it falls as it does there")
	hero.hunger = 40.01
	await frames(60)
	check(told.has("You are getting hungry. Eat something, or cook at a fire."), "it says so: %s" % [told])
	hero.hunger = 0.0
	hero.hp = 50.0
	hero.combat = 0.0
	hero._rest = 0.0
	await frames(120)
	near(hero.hp, 50.0 - 2.0 * float(rules.STARVE_BLEED), 0.05, "starving, health runs out instead of coming back")
	hero.hp = hero.max_hp * float(rules.STARVE_FLOOR) + 0.1
	await frames(60)
	near(hero.hp, ceilf(hero.max_hp * float(rules.STARVE_FLOOR)), 0.01, "but nobody dies of it")
	var i := hero.bag.stacks.find_custom(func(s: Dictionary) -> bool: return s.def == "mat_meat")
	check(hero.consume(i), "raw meat can be eaten")
	near(hero.hunger, float(rules.FOODS.mat_meat.nourish), 0.05, "and fills a little")
	same(Game.count("mat_meat"), 1, "one piece is gone")
	near(Game.codex.hu, hero.hunger, 0.1, "the diary has it")
	hero.hunger = 90.0
	hero.read_hunger()
	near(hero.hunger, float(rules.FOODS.mat_meat.nourish), 0.1, "and gives it back")
	Game.codex.erase("hu")
	hero.read_hunger()
	near(hero.hunger, float(rules.HUNGER_START), 0.0, "a journey that never wrote it starts as a new one")
	hero.hunger = 10.0
	hero.stand_up()
	near(hero.hunger, float(rules.HUNGER_RESPAWN), 0.0, "whoever wakes is not starving")
	Game.said.disconnect(hear)
	hero.bag = Inventory.new()
	bag.let_go()
	await _close()


func test_a_new_level_makes_whole() -> void:
	await _open()
	hero.hp = 30.0
	hero.stamina = 10.0
	JourneyAid.learn(20)
	await frames(1)
	check(hero.hp < 35.0 and hero.stamina < 20.0, "a little experience does not: %.0f, %.0f" % [hero.hp, hero.stamina])
	JourneyAid.learn(100)
	await frames(1)
	check(hero.growth.level == 2 and hero.max_hp > 100.0, "the second level")
	same([hero.hp, hero.stamina], [hero.max_hp, hero.max_stamina], "all their health and breath")
	await _close()


func test_eats() -> void:
	await _open([["cons_bandage", 1]])
	var food := ""
	for id: String in GameData.table("hunger").hunger.FOODS:
		if GameData.item(id).get("kind", "") == "consumable" and int(GameData.item(id).heal) > 0:
			food = id
			break
	hero.hunger = 100.0
	same(hero.refusal(food), "You are too full to eat.", "whole and full, nobody eats")
	hero.hp = 50.0
	same(hero.refusal(food), "", "hurt, they do")
	hero.hp = hero.max_hp
	hero.hunger = 50.0
	same(hero.refusal(food), "", "so do the hungry")
	same(hero.refusal("cons_bandage"), "Already whole.", "but no bandage on a whole skin")
	await _close()


func test_opens_a_back() -> void:
	await _open()
	var g := _foe(HERE + Vector3(0, 0, 1.4))
	g.set_physics_process(false)
	g.rotation.y = PI # it looks along +Z, away from us
	await frames(2)
	var t := _old()[0]
	same(t.opening(HERE), "Backstab", "from behind, before it knows")
	g.state = SliceFoe.CHASE
	same(t.opening(HERE), "", "not once it has turned on us")
	g.state = SliceFoe.IDLE
	same(t.opening(g.global_position + Vector3(0, 0, 2)), "", "nor from in front")
	check(t.unaware(), "it has seen nobody")
	await _close()


func _hill() -> DigSite:
	var site := DigSite.new()
	var half := site.half_width()
	site.position += HERE + Vector3(0, 0, 14.0) - Vector3(half.x, 0, half.y)
	add_child(site)
	hero.site = site
	return site


func test_digs_while_the_trigger_is_held() -> void:
	await _open()
	var site := _hill()
	_bar(["wpn_stone_pick"])
	hero.bag.equip(0)
	hero.place_at(HERE + Vector3(0, 0, 1.5), 0.0)
	hero.look(0.0, 0.1)
	await frames(30)
	check(not hero.rock_ahead().is_empty(), "rock in reach")
	var bites: Array[int] = []
	var step := [0]
	hero.mined.connect(func(r: Dictionary, _where: Vector3) -> void:
		if r.changed:
			bites.append(step[0]))
	var breath := hero.stamina
	axis(JOY_AXIS_TRIGGER_RIGHT, 1.0)
	for i in 240:
		step[0] = i
		await frames(1)
	axis(JOY_AXIS_TRIGGER_RIGHT, 0.0)
	await frames(50)
	check(bites.size() >= 4, "held, it bites again and again: %s" % [bites])
	var n := bites.size()
	near(float(bites[1] - bites[0]), 46.5, 1.6, "a stroke of 0.7 s, asked for every quarter second")
	near(hero.stamina, breath, 0.01, "work costs no breath")
	check(site.field.edits.size() > 0, "the hill shows it")
	await frames(60)
	same(bites.size(), n, "let go, it stops")
	await _close()
	site.queue_free()


func test_what_was_broken_goes_through_the_realm() -> void:
	await _open([["wpn_stone_pick", 1]])
	# as in the game: awake on the road, then at the copper hill, a walk later
	var road: Vector3 = GameData.from_web(Realm.ROAD.x, Realm.ROAD.y)
	var hill: Vector3 = GameData.from_web(Hearthfen.DIG_AT.x, Hearthfen.DIG_AT.y)
	hero.place_at(road)
	hero._tell()
	Game.beat()
	for i in 20:
		hero.place_at(road.lerp(hill, (i + 1) / 20.0))
		await frames(30)
	var site := _hill()
	site.position += hill - HERE
	for s: Dictionary in Game.bag:
		if s.def == "wpn_stone_pick":
			Game.at_once("equip", {"uid": s.uid, "item": s.uid})
			break
	hero.bag.stacks.assign(Game.bag.map(func(s: Dictionary) -> Dictionary: return s.duplicate()))
	hero.bag.changed.emit()
	check(hero.holding_pick(), "a pick of the realm's in hand")
	heard.clear()
	var at := hill + Vector3(0, 2.0, 10.0)
	var broke := {}
	for i in 12:
		var r := hero.mine_at(at + Vector3(0, 0, i * 0.4), Vector3(0, 0, -1))
		for id: String in r.drops:
			broke[id] = int(broke.get(id, 0)) + int(r.drops[id])
		await frames(42) # a stroke
	check(not broke.is_empty(), "stone came loose: %s" % broke)
	for id: String in broke:
		same(Game.count(id), broke[id], "every %s of it is in the bag: %s" % [id, heard])
	hero.may_dig = false
	heard.clear()
	var edits := site.field.edits.size()
	same(hero.mine_at(at, Vector3(0, 0, -1)), {"removed": 0, "drops": {}}, "a friend's rock waits")
	same([heard, site.field.edits.size()], [["The rock waits for your friend."], edits], "and says so")
	await _close()
	site.queue_free()


func test_a_work_prompt_is_worked_at() -> void:
	await _open()
	var done := [0]
	Near.put("bush", hero.global_position + Vector3(0, 0, 1), "Gather fibre", func() -> void: done[0] += 1)
	await frames(10)
	axis(JOY_AXIS_TRIGGER_RIGHT, 1.0)
	await frames(50)
	axis(JOY_AXIS_TRIGGER_RIGHT, 0.0)
	await frames(3)
	check(done[0] >= 3 and hero.action == "", "RT works at it as X does, while it is held: %d" % done[0])
	Near.put("bush", hero.global_position + Vector3(0, 0, 1), "Talk to Tanic", func() -> void: done[0] = -9)
	await frames(10)
	axis(JOY_AXIS_TRIGGER_RIGHT, 1.0)
	await frames(3)
	axis(JOY_AXIS_TRIGGER_RIGHT, 0.0)
	await frames(3)
	check(done[0] > 0 and hero.action == "light1", "but talk is not work")
	await _close()


func test_fights_the_village_foes() -> void:
	await _open()
	_bar(["wpn_stone_knife", "arm_stump_shield"])
	hero.bag.equip(0)
	hero.bag.equip(1)
	var g := _foe(HERE + Vector3(0, 0, 1.4))
	g.set_physics_process(false)
	await frames(3)
	await tap(JOY_BUTTON_A)
	check(hero.lock_on is OldFoe and (hero.lock_on as OldFoe).foe == g, "A holds the goblin")
	axis(JOY_AXIS_TRIGGER_RIGHT, 1.0)
	await frames(3)
	axis(JOY_AXIS_TRIGGER_RIGHT, 0.0)
	check(await _until(func() -> bool: return g.hp < g.max_hp, 60), "RT strikes it")
	check(g.state == SliceFoe.CHASE and hero.stamina < hero.max_stamina, "it wakes, and the blow cost breath")
	check(hero.swing_left() <= Player.SWING_TIME, "a friend sees a swing of their own length")
	g.hp = 1.0
	await frames(60)
	hero.strike()
	check(not g.alive(), "strike() fells it")
	await frames(3)
	check(hero.lock_on == null, "and the hold is gone")
	heard.clear()
	await tap(JOY_BUTTON_A)
	check(heard.has("Nothing to hold in view") and hero.is_on_floor(), "nobody left to hold, and no hop for it")
	await frames(200)
	same(_old().size(), 0, "nothing is left of it")
	await _close()


func test_meets_a_blow() -> void:
	await _open()
	var words: Array[String] = []
	hero.hurt_shown.connect(func(_n: int, how: String) -> void: words.append(how))
	var g := _foe(HERE + Vector3(0, 0, 1.4))
	g.set_physics_process(false)
	await frames(2)
	var from := g.global_position
	same(hero.take_hit(10, from), "hit", "a plain blow")
	near(hero.max_hp - hero.hp, 10.0, 0.01, "takes what it says from somebody in cloth")
	await frames(40)
	axis(JOY_AXIS_TRIGGER_LEFT, 1.0)
	await frames(4)
	var had := hero.hp
	g.state = SliceFoe.STRIKE
	same(hero.take_hit(10, from), "parry", "LT at the last moment")
	same([hero.hp, g.state], [had, SliceFoe.RECOVER], "costs nothing and leaves it open")
	same(_old()[0].opening(HERE), "Reeling", "and reeling")
	await frames(20)
	var breath := hero.stamina
	same(hero.take_hit(10, from), "block", "held longer it is a block")
	near(had - hero.hp, 6.0, 0.01, "six tenths of it with bare hands")
	near(breath - hero.stamina, 13.0, 0.01, "for 1.3 breath a point")
	same(hero.take_hit(10, HERE - Vector3(0, 0, 2)), "hit", "a blow from behind is not blocked")
	axis(JOY_AXIS_TRIGGER_LEFT, 0.0)
	await frames(40)
	await tap(JOY_BUTTON_B, 1)
	check(hero.dodging(), "B rolls")
	same(hero.take_hit(10, from), "dodge", "through the blow")
	await frames(40)
	same(words, ["hit", "parry", "block", "hit", "dodge"], "and each is told")
	var died := [0]
	hero.died.connect(func() -> void: died[0] += 1)
	same(hero.take_hit(150, from), "hit", "the last one")
	same([died[0], hero.hp, hero.dead], [1, 0.0, true], "falls, once")
	same(hero.take_hit(10, from), "dodge", "nobody strikes the fallen")
	hero.home = HERE + Vector3(6, 0, 0)
	hero.revive()
	await frames(2)
	same([hero.dead, hero.hp], [false, hero.max_hp], "on their feet and whole")
	near(hero.global_position.distance_to(hero.home), 0.0, 0.01, "at home")
	await _close()


func test_a_guard_without_breath_breaks() -> void:
	await _open()
	axis(JOY_AXIS_TRIGGER_LEFT, 1.0)
	await frames(20) # past the last moment
	hero.stamina = 5.0
	heard.clear()
	same(hero.take_hit(10, HERE + Vector3(0, 0, 1.4)), "hit", "ten and thirteen breath, of five")
	near(hero.max_hp - hero.hp, 10.0, 0.01, "the whole blow comes through")
	check(heard.has("Guard broken") and hero.stamina == 0.0, "and it is said: %s" % [heard])
	await frames(48)
	check(hero.busy() and not hero.blocking, "LT still down, they reel for most of a second")
	await frames(60)
	check(not hero.busy() and not hero.blocking, "and has to raise it anew, as in the web game")
	axis(JOY_AXIS_TRIGGER_LEFT, 0.0)
	await frames(2)
	axis(JOY_AXIS_TRIGGER_LEFT, 1.0)
	await frames(2)
	check(hero.blocking, "LT again does")
	axis(JOY_AXIS_TRIGGER_LEFT, 0.0)
	await _close()


## By a friend who fell, or at something on the ground.
func test_kneels_with_empty_hands() -> void:
	await _open([["wpn_stone_knife", 1]])
	var bag := JourneyBag.new()
	hero.bag = bag
	bag.follow_game()
	JourneyAid.give("arm_leather_chest")
	check(JourneyAid.wear("wpn_stone_knife") and JourneyAid.wear("arm_leather_chest"), "a knife and a jerkin on")
	await frames(4)
	var held: StringName = hero.figure.person.held
	check(held != &"bare", "a knife in hand: %s" % held)
	hero.kneel(1.5, Vector3(1, 0, 0))
	await frames(4)
	check(hero.hands and hero.swing_left() > 1.3, "on one knee, for as long as it takes: %.2f" % hero.swing_left())
	near(hero.yaw, PI / 2, 0.01, "turned to whoever it is")
	same(hero.figure.person.held, &"bare", "the knife is put by")
	JourneyAid.give("mat_fibre")
	await frames(4)
	same(hero.figure.person.held, &"bare", "and stays so, whatever comes into the bag meanwhile")
	check(hero.outfit.cut > 0.0, "armour on: %.3f" % hero.outfit.cut)
	var had := hero.hp
	hero.take_hit(20, HERE + Vector3(0, 0, 2))
	var plain := roundf(20.0 * (1.0 - hero.outfit.cut))
	near(had - hero.hp, plain, 0.01, "a blow is what it always is")
	await frames(40)
	hero.open_to_harm = Rescue.HURT_MORE
	had = hero.hp
	hero.take_hit(20, HERE + Vector3(0, 0, 2))
	near(had - hero.hp, roundf(plain * 1.25), 0.01, "a quarter worse for whoever helps, after the armour")
	hero.open_to_harm = 1.0
	hero.kneel(1.5)
	await frames(80)
	hero.kneel(0.6)
	await frames(30)
	check(hero.hands and hero.swing_left() < 0.2, "a while longer, if it takes longer: %.2f" % hero.swing_left())
	hero.kneel(0.0)
	await frames(4)
	check(not hero.hands and hero.swing_left() == 0.0, "up again")
	same(hero.figure.person.held, held, "with the knife")
	bag.let_go()
	await _close()


func test_a_real_goblin_comes() -> void:
	await _open()
	_foe(HERE + Vector3(0, 0, 6))
	check(await _until(func() -> bool: return hero.combat > 0.0, 240), "a foe on the way is a fight")
	await _close()


func test_throws_the_ember() -> void:
	await _open([["wpn_stone_knife", 1]])
	check(not hero.cast_ember(), "no ember yet")
	same(heard, [] as Array[String], "and nothing is said of it, as in the web game")
	check(not Game.at_once("char_flag", {"flag": "ember"}).has("error"), "Tanic gives one to who has an edge")
	await frames(2)
	same([Game.flag("ember"), hero.max_mana], [true, 30.0], "an ember, and the breath for it")
	hero.mana = 30.0
	var g := _foe(HERE + Vector3(0, 0, 7))
	g.set_physics_process(false)
	await frames(2)
	var seen: Array[Vector3] = []
	hero.threw.connect(func(from: Vector3, way: Vector3) -> void: seen.assign([from, way]))
	press(JOY_BUTTON_LEFT_SHOULDER, true)
	await frames(2)
	await tap(JOY_BUTTON_X)
	press(JOY_BUTTON_LEFT_SHOULDER, false)
	near(hero.mana, 22.0, 0.6, "LB + X costs eight breath")
	check(not hero.cast_ember(), "one at a time")
	check(await _until(func() -> bool: return g.hp < g.max_hp, 90), "it burns the goblin")
	check(seen.size() == 2 and seen[1].z > 0.9, "a friend is told where it went")
	await _close()


func test_old_names() -> void:
	await _open()
	hero.face(Vector3.LEFT)
	await frames(30)
	near(hero.forward().distance_to(Vector3.LEFT), 0.0, 0.001, "looks where it was turned")
	check(hero.aim().dot(Vector3.LEFT) > 0.85, "and so does the camera")
	check(hero.reach_down() and hero.action == "gather" and not hero.reach_down(), "reaches down once")
	await frames(45)
	var kept := hero.to_data()
	same([kept.yaw, kept.hp, kept.first], [hero.yaw, hero.hp, false], "says where it is")
	hero.controls = false
	await tap(JOY_BUTTON_B)
	same(hero.action, "", "a menu has the controller")
	hero.controls = true
	var other := Inventory.new()
	hero.bag = other
	other.stacks.append({"def": "wpn_stone_pick", "count": 1, "equipped": true})
	other.changed.emit()
	check(hero.holding_pick(), "another bag is followed from then on")
	await _close()
