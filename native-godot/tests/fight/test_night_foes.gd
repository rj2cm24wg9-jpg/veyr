extends Suite
## The night director (ticket 42): after dusk the night slots of Hearthfen's land wake where the web
## game puts them, and dawn takes the idle ones back. The bear stands at any hour.


func _plan(hour: float, at: Vector2, active := {}, died := {}, rolled := 0.99, now := 1000.0) -> Dictionary:
	return NightDirector.plan(GameData.rows("night_spawns"), hour, "over", at, now, active, died,
		func(_group: String) -> float: return rolled)


func _keys(plan: Dictionary) -> Array:
	return plan.wake.map(func(s: Dictionary) -> String: return s.key)


func test_night_is_the_web_games_night() -> void:
	check(not NightDirector.is_night(20.4), "dusk has not fallen at 20:24")
	check(NightDirector.is_night(20.5), "night from 20:30")
	check(NightDirector.is_night(5.4), "still night in the small hours")
	check(not NightDirector.is_night(5.5), "dawn at 05:30")
	same(NightDirector.night_of(3, 23.0), 3, "the evening belongs to its day")
	same(NightDirector.night_of(3, 2.0), 2, "the small hours belong to the evening before")
	near(NightDirector.roll(1, "ov_wraith"), 0.7711, 0.0001, "the roll is the web game's FNV-1a")
	same(NightDirector.roll(4, "ov_wraith"), NightDirector.roll(4, "ov_wraith"), "the same all night")


func test_the_director_wakes_only_what_the_web_game_wakes() -> void:
	# 40 m south of the warg's glade (web 28, 72), in the hero's own land
	same(_keys(_plan(12.0, Vector2(28, 32))), [], "by day the night slots sleep")
	same(_keys(_plan(23.0, Vector2(28, 32))), ["nt_ov_warg_1"], "at night the warg wakes")
	check("nt_ov_warg_1" not in _keys(_plan(23.0, Vector2(28, 66))), "nothing wakes beside the hero")
	same(_keys(_plan(23.0, Vector2(28, -40))), [], "nor somewhere the hero will not go")
	# the bear's slot is "always": it stands at any hour, near enough and no nearer
	same(_keys(_plan(12.0, Vector2(150, 110))), ["nt_ov_bear_1"], "the bear stands by day")
	# the wraith is a chance elite: tonight's roll decides, once for the group
	same(_keys(_plan(23.0, Vector2(100, 20), {}, {}, 0.1)), ["nt_ov_wraith_1"], "a low roll wakes the wraith")
	same(_keys(_plan(23.0, Vector2(100, 20), {}, {}, 0.9)), [], "a high roll leaves it sleeping")
	# a killed slot rests 180 s before it may wake again
	same(_keys(_plan(23.0, Vector2(28, 32), {}, {"nt_ov_warg_1": 900.0})), [], "a fresh kill rests")
	same(_keys(_plan(23.0, Vector2(28, 32), {}, {"nt_ov_warg_1": 800.0})), ["nt_ov_warg_1"],
		"and wakes when the rest is over")


func test_dawn_takes_the_idle_and_never_the_fighting() -> void:
	var idle := _plan(7.0, Vector2(28, 32), {"nt_ov_warg_1": false})
	same(idle.rest, ["nt_ov_warg_1"], "at dawn the idle warg is put to rest")
	var fighting := _plan(7.0, Vector2(28, 32), {"nt_ov_warg_1": true})
	same(fighting.rest, [], "a foe that is fighting is never pulled away")
	var left := _plan(23.0, Vector2(28, -60), {"nt_ov_warg_1": false})
	same(left.rest, ["nt_ov_warg_1"], "left far behind, it rests too")
	var bear := _plan(7.0, Vector2(150, 110), {"nt_ov_bear_1": false})
	same(bear.rest, [], "the bear is not taken at dawn")


func test_the_warg_stands_in_the_glade_after_dusk() -> void:
	var m := await start()
	m.hour = 23.0
	m.player.global_position = Vector3(-28, 0, -32) # 40 m from the warg's place, in Godot's turning of the map
	m._night_t = 0.0
	m._tend_night(0.1)
	await frames(3)
	check(m._night_foes.has("nt_ov_warg_1"), "the warg stands")
	var warg: SliceFoe = m._night_foes["nt_ov_warg_1"]
	same(warg.kind, "warg", "a warg, as the slot says")
	same(warg.called(), "Warg", "and it has its name")
	check(warg.global_position.distance_to(Vector3(-28, warg.global_position.y, -72)) < 2.0,
		"where the web game puts it: %s" % warg.global_position)
	check(warg.hp == 140.0, "with the web game's health")
	# asked again, it is not woken twice
	m._night_t = 0.0
	m._tend_night(0.1)
	same(m._night_foes.size(), 1, "one warg, however often the director is asked")
	# dawn takes it back, unpaid
	var xp: int = m.player.progress.xp
	m.hour = 7.0
	m._night_t = 0.0
	m._tend_night(0.1)
	await frames(3)
	check(m._night_foes.is_empty(), "at dawn the glade is empty again")
	same(m.player.progress.xp, xp, "and nobody was paid for it")
	await stop(m)


func test_a_killed_night_foe_pays_and_rests() -> void:
	var m := await start()
	m.hour = 23.0
	m.player.global_position = Vector3(-28, 0, -32)
	m._night_t = 0.0
	m._tend_night(0.1)
	await frames(3)
	var warg: SliceFoe = m._night_foes["nt_ov_warg_1"]
	var xp: int = m.player.progress.xp
	warg.take_hit(9999, m.player.global_position)
	await frames(3)
	same(m.player.progress.xp, xp + 48, "the warg pays its web xp")
	check(not m._night_foes.has("nt_ov_warg_1"), "the slot stands empty")
	m._night_t = 0.0
	m._tend_night(0.1)
	check(m._night_foes.is_empty(), "and rests before it wakes again, the same night")
	await stop(m)


func test_no_night_foes_behind_the_title_or_in_the_deep() -> void:
	var m := await start()
	m.hour = 23.0
	m.player.global_position = Vector3(-28, 0, -32)
	m.show_screen("title")
	m._night_t = 0.0
	m._tend_night(0.1)
	check(m._night_foes.is_empty(), "nothing wakes behind the title")
	m.show_screen("")
	m.player.global_position = Vector3(-28, 200, -32) # down the shaft
	m._night_t = 0.0
	m._tend_night(0.1)
	check(m._night_foes.is_empty(), "nor while the hero is in the deep")
	await stop(m)


func test_night_kinds_cry_in_their_own_voices() -> void:
	var m := await start()
	var heard: Array[String] = []
	var listen := func(cue: StringName, _at: Variant) -> void: heard.append(String(cue))
	Sound.heard.connect(listen)
	# kind, the cry it makes when it sees somebody, what warns before its blow (web mobs.ts)
	var voices := [["warg", "howl", "growl"], ["spider", "chitter", "chitter"], ["bat", "screech", "screech"],
		["skel_archer", "clack", "draw"], ["wraith", "wail", ""], ["bear", "roar", ""]]
	for voice: Array in voices:
		# a puppet, so its state is moved here as the host's word moves a guest's; FoeSound reads it the
		# same way on either console, and the host's own foe reaches these states through its fight
		var f := m._spawn(voice[0], m.player.global_position + Vector3(10, 0, 0))
		f.puppet = true
		await frames(2) # its sound is joined to it
		heard.clear()
		f.state = SliceFoe.CHASE
		await frames(3)
		check(voice[1] in heard, "the %s is heard as itself: %s" % [voice[0], heard])
		check("shriek" not in heard, "and never as a goblin")
		heard.clear()
		f.state = SliceFoe.TELL
		await frames(3)
		if voice[2] != "":
			check(voice[2] in heard, "the %s warns before its blow: %s" % [voice[0], heard])
		else:
			check(voice[1] not in heard, "the %s does not cry again for this blow: %s" % [voice[0], heard])
		heard.clear()
		f.state = SliceFoe.STRIKE
		await frames(3)
		if voice[0] == "skel_archer":
			check("twang" in heard, "the archer's arrow twangs: %s" % [heard])
		else:
			check(heard.any(func(c: String) -> bool: return c.begins_with("swing")),
				"the %s's blow swings: %s" % [voice[0], heard])
		heard.clear()
		f.fall()
		await frames(3)
		if voice[0] == "warg":
			check("yelp" in heard, "the warg yelps as it falls: %s" % [heard])
		else:
			check("yelp" not in heard and "shriek" not in heard,
				"the %s falls without a last cry, as in the web game: %s" % [voice[0], heard])
		f.queue_free()
		await frames(2)
	# a guest's puppet is heard the same way on the guest's console: the host's word moves its state
	var puppet := m._spawn("warg", m.player.global_position + Vector3(10, 0, 0))
	puppet.puppet = true
	await frames(2)
	heard.clear()
	puppet.state = SliceFoe.CHASE
	await frames(3)
	check("howl" in heard, "a friend's warg howls here too: %s" % [heard])
	Sound.heard.disconnect(listen)
	await stop(m)


func test_a_fallen_night_foe_leaves_its_loot() -> void:
	var m := await start()
	var bag := m.player.bag
	var pelt: int = bag.count_of("mat_bear_pelt")
	var meat: int = bag.count_of("mat_meat")
	var xp: int = m.player.progress.xp
	var bear := m._spawn("bear", m.player.global_position + Vector3(6, 0, 0))
	bear.take_hit(9999, m.player.global_position)
	await frames(3)
	same(bag.count_of("mat_bear_pelt"), pelt + 1, "the bear leaves its pelt, every time (web loot table)")
	same(bag.count_of("mat_meat"), meat + 3, "and its meat")
	same(m.player.progress.xp, xp + 110, "and pays its web xp")
	# a guest whose puppet falls is paid the same way, as with the xp
	var puppet := m._spawn("bear", m.player.global_position + Vector3(6, 0, 0))
	puppet.puppet = true
	puppet.fall()
	await frames(3)
	same(bag.count_of("mat_bear_pelt"), pelt + 2, "a friend's fallen bear leaves its pelt here too")
	# crowns go to the purse, not the pack: the archer's table, rolled in order
	var archer := m._spawn("skel_archer", m.player.global_position + Vector3(6, 0, 0))
	seed(99)
	var rolls := [randf(), randf(), randf(), randf()]
	var crowns: int = m.player.progress.crowns
	seed(99)
	m._night_loot(archer)
	same(m.player.progress.crowns, crowns + (14 if rolls[1] < 0.6 else 0),
		"the archer's crowns land in the purse when the roll says so")
	same(bag.count_of("coin_crown"), 0, "and never in the pack")
	archer.queue_free()
	# a full pack leaves the rest behind, and says so
	bag.add("mat_stone", 999)
	same(bag.room_for("mat_bear_pelt"), 0, "the pack is full of stone")
	var second := m._spawn("bear", m.player.global_position + Vector3(6, 0, 0))
	second.take_hit(9999, m.player.global_position)
	await frames(3)
	same(bag.count_of("mat_bear_pelt"), pelt + 2, "what will not fit is left behind")
	check(m.hud._line.text.contains("left behind"), "and said so: " + m.hud._line.text)
	await stop(m)


func test_the_wargs_howl_rouses_the_hounds() -> void:
	var m := await start()
	var at: Vector3 = m.player.global_position
	var warg := m._spawn("warg", at + Vector3(10, 0, 0))
	var mate := m._spawn("warg", at + Vector3(28, 0, 0)) # 18 m off: within earshot, beyond its own sight
	var spider := m._spawn("spider", at + Vector3(10, 0, 15)) # within earshot, but no hound
	var far := m._spawn("warg", at + Vector3(45, 0, 0)) # beyond the howl's 20 m
	await frames(5)
	same(warg.state, SliceFoe.CHASE, "the warg notices the hero")
	check(warg.notice_left > 0.0, "and stands for its howl (web NOTICE_T)")
	check(warg.frenzy_left > 7.0, "running hot from its own howl")
	same(mate.state, SliceFoe.CHASE, "the hound within earshot joins the hunt")
	check(mate.frenzy_left > 7.0, "and runs hot too (web FRENZY_T)")
	same(spider.state, SliceFoe.IDLE, "the spider does not answer a hound's howl")
	same(far.state, SliceFoe.IDLE, "nor does a hound beyond earshot")
	var stood: Vector3 = warg.global_position
	await frames(20)
	check(warg.global_position.distance_to(stood) < 0.5, "the howl is stood still for: strike first")
	# once the notice is over the frenzy runs it a quarter faster than its web run
	await frames(80)
	check(warg.notice_left <= 0.0, "the notice ends")
	warg.global_position = m.player.global_position + Vector3(12, 0, 0)
	warg.state = SliceFoe.CHASE
	await frames(3)
	check(Vector2(warg.velocity.x, warg.velocity.z).length() > 7.5,
		"and it comes on faster than its run: %s" % warg.velocity)
	# and the wait between blows shortens while the frenzy lasts
	warg._cool = 2.0
	await frames(30)
	check(warg._cool < 1.4, "the frenzy shortens the wait: %s" % warg._cool)
	await stop(m)


func test_the_archer_keeps_its_range_and_looses_at_the_spot() -> void:
	var m := await start()
	var at: Vector3 = m.player.global_position
	# at its keep distance the dead archer draws on the spot the hero stands (web volley)
	var archer := m._spawn("skel_archer", at + Vector3(11, 0, 0))
	for i in 30:
		await frames(1)
		if archer.state == SliceFoe.TELL:
			break
	same(archer.state, SliceFoe.TELL, "the archer draws at its range, it does not close to bite")
	check(Vector2(archer._aim.x - at.x, archer._aim.z - at.z).length() < 1.6,
		"aimed at the spot the hero stands: %s" % archer._aim)
	# step aside once the aim has let go (first part of the tell), and the arrow lands empty
	await frames(20)
	m.player.global_position = at + Vector3(0, 0, 7)
	var hp: float = m.player.hp
	await frames(60)
	same(m.player.hp, hp, "stepping off the spot, the arrow misses")
	# stand in the spot and it lands
	m.player.global_position = at
	archer.global_position = at + Vector3(11, 0, 0)
	archer.state = SliceFoe.CHASE
	archer._cool = 0.0
	await frames(90)
	check(m.player.hp < hp, "standing in the spot, the arrow lands: %s" % m.player.hp)
	# pressed inside its keep, it steps back rather than trading blows
	archer.global_position = m.player.global_position + Vector3(2, 0, 0)
	archer.state = SliceFoe.CHASE
	archer._cool = 5.0
	await frames(30)
	check(archer.global_position.distance_to(m.player.global_position) > 3.0,
		"pressed, the archer gives ground: %s" % archer.global_position.distance_to(m.player.global_position))
	archer.queue_free()
	# the bat keeps its own distance too, circling instead of closing to bite (web flyer/keep)
	var bat := m._spawn("bat", m.player.global_position + Vector3(4, 0, 0))
	bat.state = SliceFoe.CHASE
	bat._cool = 5.0
	await frames(30)
	var bat_far := bat.global_position.distance_to(m.player.global_position)
	check(bat_far > 3.0 and bat_far < 6.5, "the bat holds its distance: %s" % bat_far)
	await stop(m)


func test_the_wraith_blinks_to_your_flank() -> void:
	var m := await start()
	var heard: Array[String] = []
	var listen := func(cue: StringName, _at: Variant) -> void: heard.append(String(cue))
	Sound.heard.connect(listen)
	# beyond arm's length but within its furthest blow's reach, it may blink instead of closing
	var wraith := m._spawn("wraith", m.player.global_position + Vector3(10, 0, 0))
	await frames(2) # its sound is joined to it; too far to blink yet
	wraith.global_position = m.player.global_position + Vector3(3, 0, 0)
	wraith.state = SliceFoe.CHASE
	wraith._cool = 0.0
	heard.clear()
	seed(7)
	await frames(3)
	same(wraith.state, SliceFoe.TELL, "the wraith blinks straight into its tell, as in the web game")
	check(wraith.blinked, "and this tell was come to by blinking")
	var flank := wraith.global_position.distance_to(m.player.global_position)
	check(flank > 2.2 and flank < 3.0, "landing at your flank, 2.6 m off: %s" % flank)
	check("wail" in heard, "and wails as it comes: %s" % [heard])
	# a guest's puppet is told the blink: it snaps to the flank and wails there too, never sliding
	var puppet := m._spawn("wraith", m.player.global_position + Vector3(10, 0, 0))
	puppet.puppet = true
	await frames(2)
	heard.clear()
	puppet.hear(wraith.report())
	check(puppet.blinked, "the host tells a guest the blink")
	check(puppet.global_position.distance_to(m.player.global_position) < 3.0,
		"and the puppet stands at the flank at once: %s" % puppet.global_position)
	await frames(3)
	check("wail" in heard, "a friend's wraith wails here too: %s" % [heard])
	puppet.queue_free()
	# an older host tells no blink, and is still heard
	var old := wraith.report()
	old.resize(8)
	puppet = m._spawn("wraith", m.player.global_position + Vector3(10, 0, 0))
	puppet.puppet = true
	puppet.hear(old)
	check(not puppet.blinked, "an older host's word carries no blink and does not break")
	puppet.queue_free()
	# already close, there is no blink: it simply tells, and does not wail for the blow
	wraith.global_position = m.player.global_position + Vector3(2, 0, 0)
	wraith._enter(SliceFoe.CHASE)
	wraith._cool = 0.0
	heard.clear()
	await frames(3)
	same(wraith.state, SliceFoe.TELL, "close in, the wraith tells as any foe does")
	check(not wraith.blinked, "with no blink in it")
	check("wail" not in heard, "and no wail for this blow: %s" % [heard])
	Sound.heard.disconnect(listen)
	await stop(m)


func test_the_spider_spits_web_at_the_spot() -> void:
	var m := await start()
	var heard: Array[String] = []
	var listen := func(cue: StringName, _at: Variant) -> void: heard.append(String(cue))
	Sound.heard.connect(listen)
	var at: Vector3 = m.player.global_position
	# within the web attack's shipped reach, it spits instead of closing to bite
	var spider := m._spawn("spider", at + Vector3(6, 0, 0))
	spider._cool = 5.0
	await frames(2) # its sound is joined to it, and it has seen the hero
	spider.state = SliceFoe.CHASE
	spider._cool = 0.0
	heard.clear()
	await frames(5)
	same(spider.state, SliceFoe.TELL, "the spider winds up its web at range")
	same(spider._hit.name, "web", "the web blow itself, from the shipped table")
	check("chitter" in heard, "and chitters its warning: %s" % [heard])
	check(Vector2(spider._aim.x - at.x, spider._aim.z - at.z).length() < 1.6,
		"aimed at the spot the hero stands: %s" % spider._aim)
	# step aside once the aim has let go, and the web lands empty
	await frames(20)
	m.player.global_position = at + Vector3(0, 0, 7)
	var hp: float = m.player.hp
	await frames(140)
	same(m.player.hp, hp, "stepping off the spot, the web misses")
	same(spider._hit.name, "bite", "and its honest blow is the bite again after")
	# stand in the spot and it lands for the shipped damage, less whatever armour keeps
	m.player.global_position = at
	spider.global_position = at + Vector3(6, 0, 0)
	spider.state = SliceFoe.CHASE
	spider._cool = 0.0
	await frames(90)
	check(m.player.hp < hp, "standing in the spot, the web lands: %s" % m.player.hp)
	# close in, there is no web: it bites as any foe does
	spider.global_position = m.player.global_position + Vector3(2, 0, 0)
	spider._enter(SliceFoe.CHASE)
	spider._cool = 0.0
	await frames(3)
	same(spider.state, SliceFoe.TELL, "close in, the spider tells its bite")
	same(spider._hit.name, "bite", "with no web in it")
	Sound.heard.disconnect(listen)
	await stop(m)
