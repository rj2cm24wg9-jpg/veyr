extends Node
## Plays the real game with a controller and writes down every sound that begins, and where: that what happens is heard,
## once, from the right place, and that nothing else is.
##   godot --headless --fixed-fps 60 --path native-godot res://tests/heard/heard.tscn

var _checks := 0
var _failed: Array[String] = []
var _now := ""
## Every sound since the last clear(): [cue, place or null, second]
var _log: Array[Array] = []
var _clock := 0.0


func _ready() -> void:
	Main.saving = false
	Engine.max_fps = 0
	Settings.put("captions", "all") # a new player starts with Speech
	var only := OS.get_cmdline_user_args()
	Sound.heard.connect(func(cue: StringName, at: Variant) -> void:
		_log.append([String(cue), at, _clock]))
	await get_tree().process_frame
	for m: Dictionary in get_script().get_script_method_list():
		if not m.name.begins_with("test_") or not (only.is_empty() or only.has(m.name)):
			continue
		_now = m.name
		var bad := _failed.size()
		var had := _checks
		_log.clear()
		await call(m.name)
		for a: JoyAxis in [JOY_AXIS_LEFT_X, JOY_AXIS_LEFT_Y]:
			axis(a, 0.0)
		Pad.release_all()
		if _checks == had:
			_failed.append(_now + ": checked nothing")
		print("%s %s (%d)" % ["ok  " if _failed.size() == bad else "FAIL", _now, _checks - had])
	for f in _failed:
		print("  ", f)
	print("RESULT %s: %d checks, %d failed" % ["PASS" if _failed.is_empty() and _checks > 0 else "FAIL", _checks, _failed.size()])
	get_tree().quit(0 if _failed.is_empty() and _checks > 0 else 1)


func _process(dt: float) -> void:
	_clock += dt


func check(ok: bool, what: String) -> void:
	_checks += 1
	if not ok:
		_failed.append("%s: %s" % [_now, what])


func same(got: Variant, want: Variant, what: String) -> void:
	check(got == want, "%s: got %s, want %s" % [what, got, want])


func frames(n: int) -> void:
	for i in n:
		await get_tree().process_frame


func press(button: JoyButton, down: bool) -> void:
	var e := InputEventJoypadButton.new()
	e.button_index = button
	e.pressed = down
	e.pressure = 1.0 if down else 0.0
	Input.parse_input_event(e)


func tap(button: JoyButton) -> void:
	press(button, true)
	await frames(3)
	press(button, false)
	await frames(3)


func axis(a: JoyAxis, value: float) -> void:
	var e := InputEventJoypadMotion.new()
	e.axis = a
	e.axis_value = value
	Input.parse_input_event(e)


func start() -> Main:
	var m := (load("res://scenes/main.tscn") as PackedScene).instantiate() as Main
	add_child(m)
	await frames(20)
	_log.clear()
	return m


func stop(m: Main) -> void:
	get_tree().paused = false
	m.queue_free()
	await frames(3)


## The sounds whose names begin so, in order.
func all(cue: String) -> Array[Array]:
	var out: Array[Array] = []
	for e in _log:
		if str(e[0]).begins_with(cue):
			out.append(e)
	return out


func count(cue: String) -> int:
	return all(cue).size()


func until(cue: String, most := 600) -> bool:
	for i in most:
		if count(cue) > 0:
			return true
		await get_tree().process_frame
	return false


func put(p: Player, at: Vector3, way: Vector3) -> void:
	p.global_position = at
	p.velocity = Vector3.ZERO
	p.face(way)
	await frames(4)


## The foes are sent away, but for one or none, and the villagers stand where they are.
func alone(m: Main, but: SliceFoe = null) -> void:
	for v: Villager in m.story.people.values():
		v.set_physics_process(false)
	for f: SliceFoe in get_tree().get_nodes_in_group("foes"):
		if f != but:
			f.remove_from_group("foes")
			f.queue_free()
	if but != m.boss:
		m.boss = null
	await frames(2)


# ---------------------------------------------------------------- the hero

func test_steps_follow_the_ground() -> void:
	var m := await start()
	await alone(m) # the last step of whoever was walking is still heard
	_log.clear()
	await frames(60)
	same(count("step_"), 0, "standing still is silent")
	for g: Array in [["step_dirt", Vector3(-1, 0.1, 12)], ["step_grass", Vector3(-12, 0.1, 20)], ["step_stone", m.world.ring + Vector3(0, 0.1, 6)]]:
		await put(m.player, g[1], Vector3.FORWARD)
		_log.clear()
		var from := m.player.global_position
		axis(JOY_AXIS_LEFT_Y, -1.0)
		await frames(120)
		axis(JOY_AXIS_LEFT_Y, 0.0)
		var far := from.distance_to(m.player.global_position)
		var steps := count("step_")
		check(far > 6.0, "walked, %.1f m" % far)
		same(count(g[0]), steps, "all of them on %s" % g[0])
		check(steps >= floori(far / 1.3) and steps <= ceili(far / 0.8), "%d steps in %.1f m" % [steps, far])
		await frames(20)
	await stop(m)


func test_the_people_of_hearthfen_are_heard_on_their_rounds() -> void:
	var m := await start()
	alone(m)
	var who: Villager = m.story.people.bramble # goes up and down the road
	who._set_out(0) # at their first stop, and resting there until they are sent
	who._wait = INF
	who._put(GameData.from_web(who._stops[0].x, who._stops[0].z))
	who.set_physics_process(true)
	await put(m.player, who.global_position + Vector3(0, 0.1, -Villager.IDLE_LOOKS - 3.2), Vector3.FORWARD)
	_log.clear()
	await frames(60)
	same(count("step_"), 0, "standing still is silent")
	who._wait = 0.0
	var far := 0.0
	var at := who.global_position
	var ears: Array[Vector3] = []
	for i in 300:
		await frames(1)
		far += at.distance_to(who.global_position)
		at = who.global_position
		ears.append(at)
	var steps := all("step_")
	check(far > 4.0, "walked, %.1f m" % far)
	check(absf(steps.size() - far / 0.8) <= 1.0, "%d steps in %.1f m" % [steps.size(), far])
	same(count("step_dirt"), steps.size(), "all of them on the road")
	check(steps.all(func(e: Array) -> bool: return ears.any(func(p: Vector3) -> bool: return p.distance_to(e[1]) < 0.1)), "from where they walk")
	await put(m.player, at + Vector3(0, 0.1, 0.3 - Villager.IN_THE_WAY), Vector3.FORWARD) # they stop only for whoever is in their way
	_log.clear()
	await frames(90)
	same(count("step_"), 0, "and not while they stand and look at us")
	await stop(m)


func test_a_swing_a_dodge_and_a_new_hand() -> void:
	var m := await start()
	alone(m)
	await put(m.player, Vector3(-1, 0.1, 12), Vector3.FORWARD)
	_log.clear()
	axis(JOY_AXIS_TRIGGER_RIGHT, 1.0)
	await frames(4)
	axis(JOY_AXIS_TRIGGER_RIGHT, 0.0)
	await frames(40)
	same(count("swing_"), 1, "one swing, heard once")
	same(count("hit_"), 0, "it struck nothing")
	_log.clear()
	check(m.player.dodge(), "dodged")
	await frames(60)
	same(count("dodge"), 1, "one dodge")
	check(count("step_") <= 2, "no steps in the roll, two to find the feet again")
	_log.clear()
	m.player.swap()
	await frames(6)
	same(count("ui"), 1, "another tool in the hand is a click")
	await stop(m)


func test_a_foe_held_in_sight() -> void:
	var m := await start()
	var f := SliceFoe.make("goblin", m.world.ring + Vector3(0, 0, 14), m.player)
	await alone(m)
	m.add_child(f)
	f.set_physics_process(false)
	await put(m.player, f.global_position + Vector3(0, 0.1, 6), Vector3.FORWARD)
	_log.clear()
	m.player.toggle_lock()
	await frames(6)
	check(m.player.lock_on == f, "it is held")
	same(count("ui"), 1, "with a click")
	m.player.toggle_lock()
	await frames(6)
	same(count("ui"), 2, "and let go with one")
	m.player.toggle_lock()
	await frames(6)
	f.take_hit(9999, m.player.global_position)
	await frames(6)
	check(m.player.lock_on == null, "it fell")
	same(count("ui"), 3, "which is no choice of ours, and silent")
	await stop(m)


func test_the_shield_and_a_wound() -> void:
	var m := await start()
	alone(m)
	var p := m.player
	_log.clear()
	p.take_hit(5, p.global_position + p.forward())
	await frames(3)
	same([count("hurt"), count("block"), count("parry")], [1, 0, 0], "a wound")
	await frames(20)
	p.blocking = true
	p.block_time = 5.0
	p.take_hit(5, p.global_position + p.forward())
	same([count("hurt"), count("block"), count("parry")], [2, 1, 0], "the shield takes it, and the arm feels it")
	await frames(20)
	p.blocking = true
	p.block_time = 0.01
	p.take_hit(5, p.global_position + p.forward())
	same([count("hurt"), count("block"), count("parry")], [2, 1, 1], "a parry")
	_log.clear()
	p.hp = 20.0
	await frames(3)
	check(p.heal(), "ate")
	await frames(3)
	same(count("pickup"), 1, "eating is heard")
	_log.clear()
	p.blocking = false
	p.take_hit(9999, p.global_position + p.forward())
	await frames(3)
	same(count("death"), 1, "and falling")
	await frames(200)
	check(p.hp > 0.0, "awake again")
	same(count("pickup"), 0, "waking in the village is not a meal")
	_log.clear()
	check(not p.cast_ember() and not p.heal(), "nothing to throw, and nothing to heal")
	await frames(3)
	same(count("deny"), 0, "what only the words refuse is silent")
	await stop(m)


# ---------------------------------------------------------------- foes

func test_a_goblin_is_heard_where_it_stands() -> void:
	var m := await start()
	var f: SliceFoe
	for g: SliceFoe in get_tree().get_nodes_in_group("foes"):
		if g.kind == "goblin":
			f = g
	await alone(m, f)
	await put(m.player, f.global_position + Vector3(0, 0.1, 9), Vector3.FORWARD)
	check(await until("shriek"), "it cries when it sees the hero")
	var at: Vector3 = all("shriek")[0][1]
	check(at.distance_to(f.global_position) < 2.5, "from where it stands")
	check(await until("growl"), "a snarl before the blow")
	check(await until("swing_"), "the blow")
	check(all("swing_")[0][2] - all("growl")[0][2] > 0.35, "the snarl comes a third of a second before it")
	check(count("step_") > 3, "and it was heard to run")
	same(count("shriek"), 1, "one cry for one meeting")
	check(Sound._combat > 0.4, "the fight is on")
	_log.clear()
	f.take_hit(5, m.player.global_position)
	await frames(3)
	same(count("hit_"), 1, "a blow lands on it")
	f.take_hit(5, m.player.global_position)
	Sound.play(&"burn", f.global_position)
	await frames(3)
	same(count("hit_"), 1, "but the ember burns, and does not cut")
	await frames(10)
	Sound.play(&"burn", f.global_position + Vector3(8, 0, 0))
	f.take_hit(1, m.player.global_position)
	await frames(3)
	same(count("hit_"), 2, "a friend's ember that bursts on something else does not hide our blow")
	await frames(10)
	f.take_hit(9999, m.player.global_position)
	await frames(3)
	same([count("hit_"), count("shriek")], [3, 1], "its last cry")
	await frames(40)
	same(count("thud"), 1, "and it reaches the ground")
	await frames(30)
	same(Sound._combat, 0.0, "the fight is over")
	await stop(m)


## The camp's goblins stand quite still until somebody is near (story.gd).
func test_a_goblin_wakes_without_a_step() -> void:
	var m := await start()
	await alone(m)
	await put(m.player, Vector3(-1.5, 0.1, 20), Vector3.FORWARD)
	var f := SliceFoe.make("goblin", m.player.global_position + Vector3(0, 0, -18), m.player)
	m.add_child(f)
	f.set_physics_process(false)
	await frames(40)
	_log.clear()
	f.set_physics_process(true)
	await frames(10)
	check(f.is_on_floor() and f.state == SliceFoe.IDLE, "it stands there")
	same(count("step_"), 0, "it has not moved")
	await stop(m)


## At the end of its leash a foe turns back and comes on again many times a second.
func test_a_foe_at_the_end_of_its_leash_cries_once() -> void:
	var m := await start()
	await alone(m, m.boss)
	var f := SliceFoe.make("goblin", m.player.global_position + Vector3(0, 0, -6), m.player)
	m.add_child(f)
	for g: SliceFoe in [f, m.boss]:
		g.set_physics_process(false)
	m.player.global_position = m.boss.global_position + Vector3(0, 0.1, 9)
	f.global_position = m.boss.global_position + Vector3(4, 0, 4)
	await frames(5)
	_log.clear()
	for i in 200:
		for g: SliceFoe in [f, m.boss]:
			g.state = SliceFoe.CHASE if i % 2 == 0 else SliceFoe.IDLE
		await frames(2)
	same([count("shriek"), count("bell_660")], [1, 1], "one cry and one call for one meeting")
	await frames(320)
	for g: SliceFoe in [f, m.boss]:
		g.state = SliceFoe.CHASE
	await frames(3)
	same([count("shriek"), count("bell_660")], [2, 2], "and new ones when they had been calm")
	await stop(m)


func test_cookie_and_his_music_box() -> void:
	var m := await start()
	await alone(m, m.boss)
	var b := m.boss
	await put(m.player, m.world.ring + Vector3(0, 0.1, 25), Vector3.FORWARD)
	await frames(120)
	check(count("box_") > 2, "the music box, from the wood's edge")
	var here: Vector3 = all("box_")[-1][1]
	check(Sound.ear().distance_to(here) < 2.1 and (here - Sound.ear()).normalized().dot(Sound.ear().direction_to(b.global_position)) > 0.95, "from his side")
	var calm := Sound.beds.box_level
	var slides := [0]
	var was := [0]
	var watch := func() -> void:
		var sliding: bool = b.state == SliceFoe.STRIKE and (b as BossFoe).move == "slide"
		slides[0] += int(sliding and not was[0])
		was[0] = int(sliding)
	get_tree().physics_frame.connect(watch)
	await put(m.player, m.world.ring + Vector3(0, 0.1, 10), Vector3.FORWARD)
	check(await until("bell_660"), "he calls when he sees the hero")
	check(await until("clack"), "his key ticks before the peck")
	check(await until("squeak"), "and the beak squeaks")
	check(all("squeak")[0][2] - all("clack")[0][2] > 0.35, "with time to move")
	check(count("clack") > 3, "it ticks quickly: %d" % count("clack"))
	same(count("swing_light"), 0, "a toy has no arm to swing")
	check(count("swing_heavy") <= slides[0], "only his slide rushes, as in the web game: %d in %d slides" % [count("swing_heavy"), slides[0]])
	check(all("step_").all(func(e: Array) -> bool: return (e[1] as Vector3).distance_to(b.global_position) > 1.5), "nor feet that are heard")
	check(Sound.beds.box_level > calm, "the box is louder in the ring")
	same(Sound._boss, "cookie", "the boss's own music")
	get_tree().physics_frame.disconnect(watch)
	b.set_physics_process(false)
	await frames(3)
	_log.clear()
	b.hp = b.max_hp * 0.3
	await frames(3)
	same(Sound.beds.box_rate, 0.72, "the box runs down with him")
	same(count("squeak"), 1, "and he squeaks at that")
	b.take_hit(99999, m.player.global_position)
	same(count("clack"), 0, "a blow lands on him as on anybody")
	await frames(90)
	check(Sound.beds.box_level > 0.0 and Sound.beds.box_rate < 0.6, "it winds down when he falls")
	m.show_screen("bag")
	await frames(180)
	same(Sound.beds.box_level, 0.0, "and stops, even while the pack is open")
	m.show_screen("")
	await frames(20)
	same(Sound._boss, "", "so does the fight")
	check(count("reward") == 1, "a boss's fall is rewarded, once")
	await stop(m)


# ---------------------------------------------------------------- the rock

func test_the_pick_in_the_rock() -> void:
	var m := await start()
	alone(m)
	var p := m.player
	if not p.holding_pick():
		p.swap()
	var hill := GameData.from_web(Hearthfen.DIG_AT.x, Hearthfen.DIG_AT.y)
	await put(p, hill + Vector3(14.5, 1.5, 0), Vector3(-1, -0.2, 0))
	for want: Array in [[DigField.SOIL, "step_dirt"], [DigField.STONE, "gather_rock"], [DigField.COPPER, "gather_copper"]]:
		var where := _find(m.world.site, want[0])
		_log.clear()
		await put(p, where + Vector3(0, 0, 1.0), Vector3.FORWARD)
		for i in 12:
			if count(want[1]) > 0 and (want[0] != DigField.COPPER or count("spent_copper") > 0):
				break
			p.mine(where, Vector3.ZERO)
			await frames(2)
		check(count(want[1]) > 0, "%s sounds like %s" % [want[0], want[1]])
	check(count("spent_copper") > 0 and count("pickup") > 0, "ore that comes loose falls and is taken up")
	# a pack with no room for it
	for s in p.bag.stacks:
		s.count = 9999
	while p.bag.stacks.size() < Inventory.SLOTS:
		p.bag.stacks.append({"def": "wpn_stone_knife", "count": 1, "equipped": false})
	p.bag.changed.emit()
	await frames(4)
	var more := _find(m.world.site, DigField.COPPER)
	await put(p, more + Vector3(0, 0, 1.0), Vector3.FORWARD)
	_log.clear()
	for i in 12:
		p.mine(more, Vector3.ZERO)
		await frames(20)
	check(count("spent_copper") > 0 and count("deny") > 0, "it falls, and is refused")
	same(count("pickup"), 0, "and nobody takes it up")
	await stop(m)


func test_a_poor_pick_skates() -> void:
	var m := await start()
	alone(m)
	var p := m.player
	if not p.holding_pick():
		p.swap()
	for what: int in [DigField.BEDROCK, DigField.COAL, DigField.IRON]:
		var where := _find(m.world.site, what)
		await put(p, where + Vector3(0, 0, 1.0), Vector3.FORWARD)
		_log.clear()
		p.mine(where, Vector3.ZERO)
		await frames(3)
		same([count("block"), count("gather_"), count("deny")], [1, 0, 0], "%d will not give, whatever softer rock beside it does" % what)
	await stop(m)


func test_what_rings_like_ore() -> void:
	for want: Array in [[DeepRock.STONE, "gather_rock"], [DeepRock.RUBBLE, "gather_rock"], [DeepRock.COPPER, "gather_copper"], [DeepRock.GOLD, "gather_iron"]]:
		_log.clear()
		HeroSound.rock({"broke": [want[0]], "drops": {}}, Sound.ear(), null)
		same(all("gather_").map(func(e: Array) -> String: return e[0]), [want[1]], "%d" % want[0])


func test_three_knocks_from_below() -> void:
	var m := await start()
	alone(m)
	var p := m.player
	await put(p, GameData.from_web(1.0, -18.0) + Vector3(0, 0.1, 0), Vector3.FORWARD)
	_log.clear()
	check(p.progress.live("knocks"), "the first ore is answered")
	await frames(400)
	var knocks := all("thud")
	same(knocks.size(), 3, "three knocks")
	for i in knocks.size():
		check((knocks[i][1] as Vector3).y < p.global_position.y + 0.1, "from under the ground")
		if i > 0:
			check(absf(knocks[i][2] - knocks[i - 1][2] - 1.0) < 0.1, "a second apart")
	await frames(300)
	same(count("thud"), 3, "and never again")
	await stop(m)


## A place in the field, not at its edge, where the rock is this.
func _find(site: DigSite, mat: int) -> Vector3:
	var f := site.field
	for y in range(f.size.y - 6, 0, -1):
		for z in range(16, f.size.z - 16, 2):
			for x in range(16, f.size.x - 16, 2):
				var p := Vector3i(x, y, z)
				if f.at(p) == 255 and f.material[f.index(p)] == mat:
					return site.to_global(Vector3(p) * DigField.CELL)
	check(false, "no %d in the hill" % mat)
	return Vector3.ZERO


# ---------------------------------------------------------------- the place

func test_the_bell_with_no_rope() -> void:
	var m := await start()
	alone(m)
	await put(m.player, m.world.bell + Vector3(-12, 0.1, 0), Vector3.FORWARD) # it hangs to the right
	_log.clear()
	m._clock = float(GameData.story.firstToll) + 1.0
	check(await until("second_bell", 30), "it rings")
	var at: Vector3 = all("second_bell")[0][1]
	check(at.x > m.player.global_position.x + 1.5, "from where it hangs")
	check(_captions().shown().has("[the second bell, right]"), "and is written: %s" % [_captions().shown()])
	await frames(120)
	same(count("second_bell"), 1, "once")
	_log.clear()
	m.player.progress.live("bowl")
	await frames(30)
	same([count("ui"), count("quest")], [1, 0], "what is read opens with a click")
	m.player.progress.live("edge")
	await frames(30)
	same(count("ui"), 1, "what is only noted in the Journal is silent")
	await stop(m)


func test_picks_far_down_after_the_bell() -> void:
	var m := await start()
	alone(m)
	await put(m.player, m.world.wife + Vector3(-2.5, 0.1, 0), Vector3.FORWARD)
	_log.clear()
	m.player.progress.live("bell")
	await frames(600)
	var picks := all("thud")
	same(picks.size(), 4, "four, and then not")
	check(picks.all(func(e: Array) -> bool: return (e[1] as Vector3).y < m.world.wife.y - 7.0), "from far under her table")
	await stop(m)


func test_the_planks_of_the_kingsbridge() -> void:
	var m := await start()
	for g: Array in [[82.0, 0.0, "wood"], [88.0, 1.0, "wood"], [71.0, -2.0, "wood"], [82.0, 9.0, "grass"]]:
		same(VillageSound.ground(m.world, GameData.from_web(g[0], g[1])), g[2], "at %s, %s" % [g[0], g[1]])
	await stop(m)


func test_the_air() -> void:
	var was := Game.hour
	Game.hour = 19.9
	var m := await start()
	alone(m)
	await put(m.player, Vector3(-1, 0.1, 12), Vector3.FORWARD)
	await frames(240)
	var a := Sound.beds
	check(a.level[a.WIND] > 0.02 and a.level[a.FOREST] > 0.02, "wind and birds: %s" % a.level)
	same(a.target[a.NIGHT], 0.0, "no crickets before eight")
	same(Sound.theme, &"hearthfen", "the village's tune")
	check(a.fires.size() >= 3, "the forge, the shrine and the camp")
	for f in a.fires:
		var ground := m.story.places.ground(Vector2(-f.x, -f.z)).y
		check(f.y >= ground and f.y < ground + 3.0, "a fire burns above the ground: %s over %s" % [f, ground])
	var birds: float = a.level[a.FOREST]
	await put(m.player, GameData.from_web(8, 45) + Vector3(0, 0.1, 0), Vector3.FORWARD)
	await frames(240)
	check(a.level[a.FOREST] > birds * 2.0, "more birds in the wood")
	same(Sound.theme, &"forest", "and the wood's tune")
	Game.hour = 20.1
	await frames(30)
	check(a.target[a.FOREST] == 0.0 and a.target[a.NIGHT] > 0.02, "the birds are silent and the crickets begin when the clock says so")
	Game.hour = 6.1
	await frames(30)
	check(a.target[a.FOREST] > 0.02 and a.target[a.NIGHT] == 0.0, "until the morning")
	Game.hour = was
	# the forge, and a tunnel
	await put(m.player, GameData.from_web(10.5, 5.0) + Vector3(0, 0.1, 0), Vector3.FORWARD)
	await frames(4)
	check(a._fire[0].playing and db_to_linear(a._fire[0].volume_db) > 0.05, "the forge")
	await put(m.player, GameData.from_web(-18, -20) + Vector3(0, 0.1, 0), Vector3.FORWARD)
	await frames(4)
	check(not a._fire[0].playing, "not from across the village")
	var hill := GameData.from_web(Hearthfen.DIG_AT.x, Hearthfen.DIG_AT.y)
	for i in 18:
		for k in 3:
			m.world.site.dig_at(hill + Vector3(12.5 - i * 0.6, 1.3, 0), 1.45, 9)
	await frames(20)
	var open: float = a.target[a.WIND]
	await put(m.player, hill + Vector3(5.0, 0.6, 0), Vector3(-1, 0, 0))
	await frames(30)
	check(a.indoor and a.target[a.WIND] < open * 0.6, "a tunnel shuts the wind out")
	await stop(m)


func test_music_for_a_calm_and_for_a_fight() -> void:
	var m := await start()
	alone(m)
	for i in 30 * 60: # a minute of calm, a minute of fight
		Sound.advance(1.0 / 30.0)
	check(Sound.themes.playing == &"hearthfen" or Sound.soundtrack.track != "", "there is a tune for the village")
	var calm := [Sound.themes.playing, Sound.soundtrack.track]
	for id: String in ["", "cookie", "grave_king"]:
		for i in 30 * 30:
			Sound.fight(true, id, 1.0)
			Sound.advance(1.0 / 30.0)
		check([Sound.themes.playing, Sound.soundtrack.track] != calm, "another in a fight, %s" % Sound.soundtrack.track)
	await stop(m)
	await frames(30)
	check(Sound.pool.busy() == 0 and Sound.theme == &"none" and not Sound.beds.live, "leaving the game is quiet")


func test_a_recording_that_will_not_play_is_passed_over() -> void:
	var m := await start()
	alone(m)
	var s: Node = Sound.soundtrack
	var cues: Array = s.music_cues.duplicate()
	var lists := cues.map(func(c: Variant) -> PackedStringArray: return c.playlist.duplicate())
	for i in 40 * 30:
		Sound.fight(true, "", 1.0)
		Sound.advance(1.0 / 30.0)
	var first: String = s.track
	check(first != "", "a fight has its recording")
	s._give_up(s._deck(first))
	for i in 30:
		Sound.advance(1.0 / 30.0)
	check(s.track != "" and s.track != first, "the next takes its place at once: %s" % s.track)
	while s.track != "" and s.active == "combat":
		s._give_up(s._deck(s.track))
		Sound.advance(1.0 / 30.0)
	for i in 30:
		Sound.advance(1.0 / 30.0)
	check(s.active != "combat" and Sound.theme == &"hearthfen", "with none left the game's own theme goes on")
	for i in cues.size(): # as it was
		cues[i].playlist = lists[i]
	s.music_cues.assign(cues)
	await stop(m)


## The Forgotten Kingdom breaks off at its end, and so has its last seconds taken down (web: soundtrack/player.ts).
func test_a_recording_that_breaks_off_dies_away() -> void:
	var m := await start()
	alone(m)
	var s: Node = Sound.soundtrack
	for i in 40 * 30:
		Sound.fight(true, "", 1.0)
		Sound.advance(1.0 / 30.0)
	var d: Variant = s._deck(s.track)
	for i in 6000:
		if not d.loading:
			break
		await frames(1)
	for i in 3 * 30: # it fades in from when it has arrived, however long the disk took
		Sound.fight(true, "", 1.0)
		Sound.advance(1.0 / 30.0)
	var t: Variant = s.tracks[s.track]
	check(absf(d.level - t.gain) < 0.001, "it plays")
	var was: float = t.outro
	t.outro = 5.0
	d.player.seek(t.duration - 4.0)
	Sound.advance(2.0)
	check(d.level > 0.0 and d.level < t.gain * 0.75, "it goes down before it ends: %.2f of %.2f" % [d.level, t.gain])
	t.outro = was
	await stop(m)


## Going from place to place faster than a tune is read from the disk must leave none of them with the loader, which keeps
## what nobody takes and reports it as an error when the game quits.
func test_a_tune_given_up_is_let_go() -> void:
	var m := await start()
	for id: String in ["title", "kingdom", "hunt", "kennel", "mire", "keep", "waste", "title", "forest", "none"]:
		Sound.music(id)
		Sound.advance(0.01)
		Sound.advance(2.0) # wanted long enough to be sent for
	same(Sound.themes.playing, &"", "silence was asked for last")
	await frames(300)
	var left: Array[String] = []
	for t in Sound.themes.themes.values():
		for path: String in [t.base, t.fight]:
			if path != "" and ResourceLoader.load_threaded_get_status(path) != ResourceLoader.THREAD_LOAD_INVALID_RESOURCE:
				left.append(path.get_file())
	same(left, [] as Array[String], "nothing is left with the loader")
	Sound.music("")
	await stop(m)


# ---------------------------------------------------------------- menus and words

func test_menus_and_volumes() -> void:
	var m := await start()
	alone(m)
	_log.clear()
	m.show_screen("pause")
	await frames(8)
	same(count("ui"), 1, "a screen opens with one click")
	_log.clear()
	await tap(JOY_BUTTON_DPAD_DOWN)
	same(count("ui"), 0, "looking down the list is silent")
	_log.clear()
	m.show_screen("options")
	await frames(8)
	(m.hud._list.get_child(0) as SettingsPage).turn(3)
	await frames(8)
	var music := AudioServer.get_bus_index(&"Music")
	var ambience := AudioServer.get_bus_index(&"Ambience")
	var before := AudioServer.get_bus_volume_db(ambience)
	_log.clear()
	Settings.put("vol_music", 40)
	Settings.put("vol_effects", 50)
	await frames(8)
	same(count("ui"), 0, "a slider is heard by what it moves")
	check(absf(db_to_linear(AudioServer.get_bus_volume_db(music)) - 0.4) < 0.01, "the music goes down with its slider, as far as the slider says (web)")
	check(absf(db_to_linear(AudioServer.get_bus_volume_db(AudioServer.get_bus_index(&"Effects"))) - 0.5) < 0.01, "and the effects")
	check(absf(AudioServer.get_bus_volume_db(ambience) - before) < 0.2, "the surroundings keep their own")
	Settings.put("vol_master", 0)
	await frames(4)
	check(AudioServer.get_bus_volume_db(0) < -80.0, "nothing at all")
	for id: String in ["vol_master", "vol_music", "vol_effects"]:
		Settings.put(id, Settings.ALL[id].default)
	await frames(8)
	_log.clear()
	m.show_screen("")
	await frames(8)
	same(count("ui"), 0, "it closes in silence")
	m._talk("Tanic", m.player.global_position, ["One.", "Two."])
	await frames(8)
	same(count("ui"), 1, "somebody begins to speak with a click")
	m._next_line()
	await frames(8)
	same(count("ui"), 2, "and goes on with one")
	m._next_line()
	await frames(8)
	same(count("ui"), 2, "and has done")
	await stop(m)


## A button that does something with a sound of its own does not click as well.
func test_a_button_is_heard_once() -> void:
	var m := await start()
	alone(m)
	var plain := Button.new()
	var maker := Button.new()
	maker.pressed.connect(func() -> void: Sound.play(&"craft"))
	for b: Button in [plain, maker]:
		m.add_child(b)
	await frames(30)
	_log.clear()
	plain.pressed.emit()
	await frames(20)
	same([count("ui"), _log.size()], [1, 1], "a click")
	_log.clear()
	maker.pressed.emit()
	await frames(20)
	same([count("ui"), count("craft")], [0, 1], "the hammer, and no click with it")
	await stop(m)


func test_words_for_what_is_heard() -> void:
	var m := await start()
	alone(m)
	var words := _captions()
	await put(m.player, Vector3(-1, 0.1, 12), Vector3.FORWARD)
	await frames(300)
	var here := m.player.global_position
	Sound.play(&"howl", here + Vector3(9, 0, 0))
	Sound.play(&"roar", here + Vector3(0, 0, 9))
	Sound.play(&"wail", here + Vector3(0, 0, -9))
	await frames(3)
	same(words.shown(), ["[a howl, right]", "[a roar, behind]", "[a wail]"] as Array[String], "what, and from where")
	Sound.play(&"howl", here + Vector3(-9, 0, 0))
	await frames(3)
	same(words.shown().size(), 3, "the same again is not news")
	await frames(240)
	same(words.shown().size(), 0, "and they go")
	var plate := words._rows[0].plate
	Sound.play(&"screech", here + Vector3(-9, 0, 0))
	await frames(3)
	var view := get_viewport().get_visible_rect().size
	check(plate.get_global_rect().end.x <= view.x * 0.951 and plate.get_global_rect().position.x > view.x * 0.6, "inside the television's edge, at the right")
	check(words._rows[0].label.get_theme_font_size("font_size") * 1080.0 / 720.0 >= 26.0, "large enough to read from a sofa")
	Settings.put("captions", "speech")
	await frames(3)
	same(words.shown().size(), 0, "off is off")
	Sound.play(&"gurgle", here + Vector3(-9, 0, 0))
	await frames(3)
	same(words.shown().size(), 0, "and stays off")
	Settings.put("captions", "all")
	await stop(m)


## What a friend's console reports of them.
func tell(f: Friend, at: Vector3, hp := 100.0, flags := 0, swing := 0.0) -> void:
	f.hear(PackedFloat32Array([at.x, at.y, at.z, 0.0, hp, 100.0, flags, swing]))


func test_a_friend_is_heard_from_where_they_are() -> void:
	var m := await start()
	await alone(m)
	await put(m.player, Vector3(-1.5, 0.1, 20), Vector3.FORWARD)
	var f := Friend.new()
	f.id = 7
	f.held = "wpn_stone_knife"
	m.add_child(f)
	await frames(10)
	_log.clear()
	var at := m.player.global_position + Vector3(6, 0, 0)
	tell(f, at)
	await frames(5)
	same(_log.size(), 0, "somebody who stands there makes no sound")
	tell(f, at, 100.0, 0, 0.4)
	await frames(6)
	tell(f, at, 100.0, 0, 0.36) # the same swing, told a little late
	await frames(3)
	same(count("swing_light"), 1, "one swing")
	check((all("swing_light")[0][1] as Vector3).distance_to(at) < 1.5, "from where they stand")
	await frames(30)
	var dress := Friend.dress_of({}, m.player.bag)
	dress[2] = "wpn_stone_pick"
	f.wear(dress)
	tell(f, at, 100.0, 0, 0.4)
	await frames(3)
	same([count("swing_light"), count("swing_heavy")], [1, 1], "the pick swings heavier")
	for i in 3:
		tell(f, at, 100.0, Friend.DODGING)
		await frames(3)
	same(count("dodge"), 1, "one dodge")
	tell(f, at, 80.0)
	await frames(3)
	tell(f, at, 75.0, Friend.BLOCKING)
	await frames(3)
	same([count("hurt"), count("block")], [2, 1], "a wound, and one on the shield")
	tell(f, at, 0.0)
	await frames(3)
	tell(f, at, 100.0)
	await frames(3)
	same([count("death"), count("hurt")], [1, 2], "their fall, and waking is no wound")
	same(count("step_"), 0, "all that without a step")
	f.set_physics_process(false) # we walk them, not their reports: without any they are not there to be heard
	for i in 60:
		f.global_position = at + Vector3(0, 0, i * -0.07)
		await frames(1)
	check(count("step_grass") >= 3 and count("step_grass") <= 6, "their steps")
	await stop(m)


func test_what_a_friend_does_is_heard() -> void:
	var m := await start()
	await alone(m)
	var rock := _find(m.world.site, DigField.STONE)
	await put(m.player, rock + Vector3(0, 0, 1.0), Vector3.FORWARD)
	_log.clear()
	for i in 2:
		m.world.site.dig_at(rock, Player.DIG_RADIUS, 1)
	m.world.site.dig_for_friend(rock, Player.DIG_RADIUS, 1)
	m.world.site.dig_at(rock, Player.DIG_RADIUS, 1)
	await frames(3)
	same(count("gather_rock") + count("thud"), 1, "of four swings at once one is a friend's, and ours are the hero's to sound")
	for i in 6:
		m.world.site.dig_for_friend(rock, Player.DIG_RADIUS, 1)
		await frames(2)
	check(count("gather_rock") > 0, "under the soil it rings")
	check(all("gather_rock").all(func(e: Array) -> bool: return (e[1] as Vector3).distance_to(rock) < 0.1), "where it strikes")
	var ahead := m.player.global_position + Vector3(4, 1.3, 0)
	var down := Vector3(0, -0.5, -1) # until the ground stops it
	FriendBolt.seen(m, ahead, down)
	await frames(3)
	same(count("ember"), 1, "their ember")
	check(await until("burn", 80), "it bursts")
	var burst: Variant = all("burn")[0][1]
	check(burst is Vector3 and burst.distance_to(m.player.global_position) > 3.0, "where it struck: %s" % burst)
	_log.clear()
	EmberBolt.loose(m, ahead, down, 1)
	check(await until("burn", 80) and all("burn")[0][1] == null, "our own is as near as in the web game")
	await stop(m)


func test_foes_that_the_host_moves() -> void:
	var m := await start()
	await alone(m, m.boss)
	await put(m.player, Vector3(-1.5, 0.1, 20), Vector3.FORWARD)
	var f := SliceFoe.make("goblin", m.player.global_position + Vector3(0, 0, -6), m.player)
	f.puppet = true
	m.add_child(f)
	await frames(5)
	_log.clear()
	for i in 60:
		f.global_position.x += 0.05
		await frames(1)
	check(count("step_") >= 2, "it is heard to walk")
	f.take_hit(5, m.player.global_position)
	await frames(3)
	same(count("hit_"), 1, "our own blow at once")
	f.hp -= 5.0
	await frames(3)
	same(count("hit_"), 1, "and not again when the host tells of it")
	f.hp -= 5.0
	await frames(3)
	same(count("hit_"), 2, "a friend's blow")
	f.fall()
	await frames(3)
	same(count("shriek"), 1, "its last cry")
	_log.clear()
	var friend := Friend.new()
	m.add_child(friend)
	m.boss.meet([m.player, friend] as Array[Node3D])
	await frames(3)
	m.boss.meet([m.player] as Array[Node3D])
	await frames(3)
	same(count("hit_"), 0, "a boss who has less health for fewer heroes is not wounded")
	m.boss.state = SliceFoe.CHASE
	m.boss.set_physics_process(false)
	await frames(30)
	check(m.boss.global_position.distance_to(m.player.global_position) > float(GameData.bosses.cookie.r) + VillageSound.BOSS_NEAR, "he is far off")
	same(Sound._combat, 0.0, "and a friend's fight has no music here")
	await stop(m)


func test_a_reward_is_heard_once_whoever_gives_it() -> void:
	var m := await start()
	alone(m)
	await frames(30)
	_log.clear()
	m.player.progress.gain(int(GameData.level_xp[2]))
	await frames(40)
	same(count("reward"), 1, "a new level")
	_log.clear()
	m.player.progress.gain(int(GameData.level_xp[4]))
	if m.get(&"story") == null: # stands for the game's own, a moment later; with lane 4's story there is one
		await frames(8)
		Sound.play(&"reward")
	await frames(40)
	same(count("reward"), 1, "the game's own is enough")
	await stop(m)


func test_a_new_journey_starts_clean() -> void:
	var m := await start()
	alone(m)
	m.player.progress.live("knocks")
	m.player.bag.add("cons_bandage", 3)
	m.player.hp = 40.0
	await frames(30)
	_log.clear()
	m._begin_again()
	await frames(300)
	same(count("pickup"), 0, "another pack is not a meal")
	same(count("thud"), 0, "the last journey's knocks do not follow")
	same(count("reward") + count("quest"), 0, "nor does anything else")
	m.player.progress.live("knocks")
	await frames(130)
	same(count("thud"), 1, "this one has its own")
	await stop(m)


func _captions() -> SoundCaptions:
	return Hearing.get_child(0)
