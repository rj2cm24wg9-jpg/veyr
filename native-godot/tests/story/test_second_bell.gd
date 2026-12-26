extends Suite
## The Second Bell against the live game: the same walk step for step, every case its rules are asked for
## (second_bell_web.json, which tools/story/second_bell.mjs has the live code write), and the whole quest played by controller.

var web: Dictionary = JSON.parse_string(FileAccess.get_file_as_string("res://tests/story/second_bell_web.json"))


## The quest without a game round it: writes down what it would have done.
class Told extends SecondBell:
	var beats: Array[String] = []
	var heard := {}
	var events: Array = []
	var t := 0.0

	func tell(row: Array) -> void:
		events.append([t] + row)
	func _lived(beat: String) -> bool:
		return beats.has(beat)
	func _live(beat: String) -> bool:
		if beats.has(beat):
			return false
		beats.append(beat)
		tell(["live", beat])
		return true
	func _heard(what: String) -> bool:
		return heard.has(what)
	func _say(text: String) -> void:
		tell(["say", text])
	func _toll(loud: float, _first: bool) -> void:
		tell(["toll", loud])
	func _dust(n: int, at: Vector2, up: float, speed: float, size: float) -> void:
		tell(["dust", n, at.x, up, at.y, speed, size])
	func _ripple(at: Vector2, wide: float, up := 0.0) -> void:
		tell(["ripple", at.x, up, at.y, wide])
	func _shake(how: float) -> void:
		tell(["shake", how])
	func _lift(on: bool) -> void:
		tell(["lift", on])
	func _high(_at: Vector2) -> float:
		return 0.0


## Alike: numbers by `give`, since the two grounds are not quite as high, and the rest exactly.
static func alike(a: Variant, b: Variant, give := 0.1) -> bool:
	if a is Array and b is Array:
		return a.size() == b.size() and range(a.size()).all(func(i: int) -> bool: return alike(a[i], b[i], give))
	if (a is float or a is int) and (b is float or b is int):
		return absf(a - b) <= give
	return typeof(a) == typeof(b) and a == b


func test_the_live_walk_step_for_step() -> void:
	var q := Told.new()
	var states: Array = []
	var held: Array = []
	var last := {}
	var walk: Array = web.walk
	var i := 0
	const STEP := 1.0 / 60.0
	while q.t < walk[-1][0]:
		q.t = i * STEP
		var k := 0
		while k + 1 < walk.size() and walk[k + 1][0] <= q.t:
			k += 1
		var a: Array = walk[k]
		var b: Array = walk[mini(k + 1, walk.size() - 1)]
		var s: float = 0.0 if k + 1 == walk.size() else (q.t - a[0]) / (b[0] - a[0])
		var here: Array = [1, 2, 3].map(func(n: int) -> float: return lerpf(a[n], b[n], s))
		for act: Array in web.acts:
			if act[0] > q.t - STEP and act[0] <= q.t:
				match act[1]:
					"strike": q.struck(Vector2(act[2], act[3]))
					"live": q._live(act[2])
					_: q.heard[act[1]] = true
		q.step(STEP, {"x": here[0], "z": here[1], "cam_x": here[0], "cam_z": here[1] - 4.0, "hour": here[2], "playing": a[4], "cookie": a[5]})
		var now := {"bowl": q.bowl_out, "hand": q.hand_seen, "digging": q.digging_seen, "lid": not q.lid.is_empty(), "ring": q.ring_seen,
			"filled": q.filled if q.ring_seen else 0, "light": [q.light.x, 0.4, q.light.z, q.light.tall] if q.light else null,
			"words": GameData.story.light[q.words] if q.words else ""}
		for key: String in now:
			if not last.has(key) or not alike(last[key], now[key], 0.001):
				states.append([q.t, key, now[key]])
		last = now
		if q.lid and i % 30 == 0:
			held.append([q.t, q.lid.at.x, q.lid.at.y, q.lid.at.z, q.lid.turn.x, q.lid.turn.y, q.lid.turn.z, q.lid.size])
		i += 1
	# the one thing done otherwise: the beat comes with the ore, and its bank 5.6 s later
	var want: Array = web.events.duplicate()
	var knocks: int = range(want.size()).filter(func(n: int) -> bool: return want[n].slice(1) == ["live", "knocks"])[0]
	want.pop_at(knocks)
	want.insert(range(want.size()).filter(func(n: int) -> bool: return want[n][0] > 47.5)[0], [47.5, "live", "knocks"])
	_compare(q.events, want, "what happens")
	_compare(states, web.states, "what is seen")
	_compare(held, web.lid, "where the lid is")
	q.free()


func _compare(got: Array, want: Array, what: String) -> void:
	same(got.size(), want.size(), what + ", so often")
	for i in mini(got.size(), want.size()):
		if absf(got[i][0] - want[i][0]) > 0.03 or not alike(got[i].slice(1), want[i].slice(1)):
			check(false, "%s, the %dth: got %s, want %s" % [what, i, got[i], want[i]])
			return
	check(true, what)


func test_its_rules_in_every_case() -> void:
	for i: int in web.tolls.size():
		var row: Array = web.tolls[i]
		# worked out as the live side did: read from the file it is wrong in the last digit, which one of these hangs on
		var to := fmod(row[0] + [0.01, 0.1, 0.2, 0.21, -0.1, 5.0][i % 6] + 24.0, 24.0)
		check(is_equal_approx(to, row[1]) and SecondBell.tolls(row[0], to) == row[2], "a toll from %s to %s" % [row[0], row[1]])
	for row: Array in web.laid:
		check(SecondBell.bowl_laid(row[0], row[1], row[2]) == row[3], "the bowl at %s, %s s after a toll" % [row[0], row[1]])
	var all: Array = GameData.story.beats
	for down in 2:
		var says := 0
		var leads := 0
		for bits in 1 << all.size():
			var p := Progress.new()
			p.beats.assign(range(all.size()).filter(func(i: int) -> bool: return bits & (1 << i)).map(func(i: int) -> String: return all[i]))
			if down:
				p.flags.append("cookie")
			says += int(SecondBell.wife_says(p.beats, down == 1) != web.says[int(web.wife[down][bits])])
			var led := 0
			for e in p.journal():
				if e.has("lead"):
					led |= 1 << all.find(e.id)
			leads += int(led != int(web.leads[down][bits]))
		same(says, 0, "what she says, Cookie down: %d" % down)
		same(leads, 0, "where the Journal leads, Cookie down: %d" % down)


# ------------------------------------------------------------------ played

func put(m: Main, at: Vector2) -> void:
	m.set_down(m.story.places.ground(at) + Vector3(0, 0.3, 0), m.player.yaw)
	await frames(20)


## Nobody but the miner's wife is about, to walk up and be talked to instead.
func quiet(m: Main) -> void:
	for v: Villager in m.story.people.values():
		if v.id != SecondBell.WIFE:
			v.process_mode = Node.PROCESS_MODE_DISABLED
			v.global_position.x += 200.0


func prompt(m: Main) -> String:
	return m._near().get("label", "")


## Hears a talk out.
func hear(m: Main) -> int:
	var lines := 0
	while not m._lines.is_empty() and lines < 20:
		lines += 1
		await tap(JOY_BUTTON_X, 6)
	return lines


func test_the_quest_played_through() -> void:
	var m := await start()
	quiet(m)
	var p: Progress = m.player.progress
	JourneyAid.give("wpn_stone_knife")
	p.finish_first_loop()
	m.hud.hush(true)
	JourneyAid.take("wpn_stone_pick", m.player.bag.count_of("wpn_stone_pick"))
	var rock: GatherNode = m.world.nodes.filter(func(n: GatherNode) -> bool: return n.item == "mat_copper")[0]
	same(m.world.nodes.filter(func(n: GatherNode) -> bool: return n.item == "mat_copper").size(), 4, "copper by the creek")
	await put(m, Vector2(0, 45.8))
	same(prompt(m), "Gather " + str(GameData.item("mat_copper").name), "the rock can be asked")
	await tap(JOY_BUTTON_X)
	same(m.player.bag.count_of("mat_copper"), 0, "but not without a pick")
	check(m.hud._line.text.begins_with("Copper wants a pick"), "which it says")
	check(not p.beats.has("knocks"), "and nothing answers")
	await frames(300)
	check(p.beats.has("edge"), "Tanic's lead is noted")
	JourneyAid.give("wpn_stone_pick")
	await put(m, Vector2(-6, 40))
	same(m.second_bell.words, "copper", "the light stands over the copper")
	check(GameData.story.light.copper in m._next().where, "and the card says so")
	check(m.second_bell._parts.light.visible, "to be seen")
	await put(m, Vector2(0, 45.8))
	await tap(JOY_BUTTON_X)
	await frames(40) # the hand reaches down
	same(m.player.bag.count_of("mat_copper"), 1, "copper")
	same(rock.left, rock.most - 1, "off the rock")
	check(p.beats.has("knocks"), "the first ore is answered")
	check(not m.second_bell._parts.digging.visible, "the bank still holds")
	await put(m, Vector2(-11.6, 34.3))
	check(prompt(m) != Story.said("secondBellPrompts", 0), "with nothing to look at")
	await frames(340)
	check(m.second_bell._parts.digging.visible, "and then has slipped")
	same(prompt(m), "Look at the laid stone", "the old digging")
	await tap(JOY_BUTTON_X)
	same(await hear(m), 4, "all four lines of it")
	check(p.beats.has("lunch"), "a place laid for two")
	await put(m, Vector2(-5.5, 40.5))
	check(m.second_bell._ring.visible or m.second_bell._parts.ring.visible, "a ring in the ruts")
	await put(m, Vector2(-5.5, 38.5))
	await frames(100)
	check(p.beats.has("lid") and m.second_bell._parts.lid.visible, "the lid is found and held up")
	await put(m, Vector2(-14.0, 1.4))
	check(p.beats.has("home"), "the lid comes home")
	await frames(10)
	var stool: Array = GameData.story.set.stool
	near(m.second_bell._parts.lid.global_position.distance_to(m.story.places.ground(Vector2(stool[0], stool[2])) + Vector3(0, stool[1], 0)), 0.0, 0.05, "onto his stool")
	var wife: Villager = m.story.people[SecondBell.WIFE]
	m.set_down(wife.global_position + Vector3(0, 0.1, -1.4), m.player.yaw)
	await frames(10)
	same(prompt(m), "Talk · The miner's wife", "she can be spoken with")
	await tap(JOY_BUTTON_X)
	same(m._lines[0], GameData.story.wife_says.home[0], "of what has come home")
	await hear(m)
	check(p.beats.has("bowl"), "and her bowls have been seen")
	Game.at_once("felled", {"boss": "cookie"})
	await put(m, Vector2(GameData.story.set.door[0] + 0.9, GameData.story.set.door[2] - 0.9))
	same(prompt(m), "Look at the chalk hand", "the hand on her door")
	await tap(JOY_BUTTON_X)
	await hear(m)
	check(p.beats.has("hand"), "is remembered")
	check(p.journal()[0].text.length() > 0 and p.journal().size() >= 7, "all of it in the Journal")
	await stop(m)


func test_the_bell_and_the_well() -> void:
	var m := await start()
	quiet(m)
	await put(m, Vector2(-4.5, 1.2))
	same(prompt(m), "Look at the cut rope", "the rope first")
	await tap(JOY_BUTTON_X)
	same(await hear(m), 1, "one line before it has rung")
	same(prompt(m), "Toss a pebble at the bell", "a pebble after that")
	await tap(JOY_BUTTON_X)
	check(m.second_bell._swing > 2.0, "and the bell swings")
	m.player.hp = m.player.progress.max_hp() - 40.0
	await put(m, Vector2(-2.0, -6.0))
	same(prompt(m), "Drink from the well", "the well")
	await tap(JOY_BUTTON_X)
	check(m.player.hp >= m.player.progress.max_hp() - 25.5 and m.player.hp < m.player.progress.max_hp() - 23.0, "a drink gives fifteen, beside what mends by itself: %.1f" % m.player.hp)
	check(m.hud._line.text.begins_with("Cold water. +15"), "and says so")
	await stop(m)


func test_it_rings_once_for_whoever_stands_by() -> void:
	var m := await start()
	await put(m, Vector2(-4.5, 8))
	m.hud.hush(true)
	m._clock = float(GameData.story.firstToll) - 0.5
	await frames(10)
	check(not m.player.progress.beats.has("bell"), "not yet")
	for i in 40:
		if not m.player.progress.beats.has("bell"):
			await frames(30)
	check(m.player.progress.beats.has("bell"), "it rings with no hand on it")
	check(m.second_bell._swing > 0.0 and m.second_bell._parts.bowl.visible, "swinging, over a table laid for two")
	await frames(60 * 10)
	check(not m.second_bell._parts.bowl.visible, "and she takes the second bowl away")
	await stop(m)


func test_beginning_again_leaves_nothing_hanging() -> void:
	var m := await start()
	var q := m.second_bell
	JourneyAid.past_tanic()
	q.struck(q.copper)
	await frames(110)
	m._begin_again()
	await frames(400)
	check(m.player.progress.beats.filter(func(b: String) -> bool: return b != "bell").is_empty(), "the last journey's knocks bring no bank")
	check(not q._parts.digging.visible and not q._parts.light.visible and not q._parts.ring.visible, "and nothing of it is seen")
	Game.note("sb", ["knocks", "lunch"])
	await put(m, Vector2(-5.5, 38.5))
	await frames(110)
	check(q._parts.lid.visible, "the lid held up")
	m._begin_again()
	await frames(5)
	check(not q._parts.lid.visible and is_zero_approx(m.player.camera.h_offset), "is put away too")
	await stop(m)


func test_the_bank_buries_nobody() -> void:
	var m := await start()
	for off: Vector2 in [Vector2.ZERO, Vector2(0.8, -1.0), Vector2(-0.5, 0.4), Vector2(1.17, -1.56)]:
		Game.note("sb", [])
		await put(m, Vector2(-14, 35.8) + off)
		Game.note("sb", ["knocks"])
		await frames(90)
		var from: Vector3 = m.player.global_position
		axis(JOY_AXIS_LEFT_Y, -1.0)
		await frames(90)
		axis(JOY_AXIS_LEFT_Y, 0.0)
		var ahead := from.distance_to(m.player.global_position)
		axis(JOY_AXIS_LEFT_Y, 1.0)
		await frames(90)
		axis(JOY_AXIS_LEFT_Y, 0.0)
		check(maxf(ahead, from.distance_to(m.player.global_position)) > 1.5, "whoever stood at %s walks away" % off)
		check(absf(m.player.global_position.y) < 2.3, "over the ground")
	await stop(m)
