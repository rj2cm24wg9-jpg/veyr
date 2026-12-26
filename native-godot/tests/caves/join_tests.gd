extends Node
## The land and its caves in the running game, played with the controller's own actions: dig the grass, be told no in the
## village, break a wall of ore, walk in and through a cave, and find it all again in the save.

var _checks := 0
var _failed := 0
var main: Main
var hero: VillageHero
var site: DigLand
var land: LandSite
var told := "" ## the last thing the hero was told


func ok(what: String, good: bool, seen: Variant = "") -> void:
	_checks += 1
	if not good:
		_failed += 1
		print("  FAIL ", what, "  ", seen)


func _ready() -> void:
	Main.saving = false
	SaveGame.folder = "user://test_join_%d" % OS.get_process_id()
	await get_tree().process_frame
	Settings.file = SaveGame.folder.path_join("settings.json") # never the player's own
	DirAccess.make_dir_recursive_absolute(SaveGame.folder)
	Settings.put("preset", "performance") # Series S and Low: the budget to keep
	RenderingServer.render_loop_enabled = false # nothing is looked at here, and without a graphics card drawing takes minutes
	begin()
	_set_seed(1) # every new world has rock of its own, and a test wants the same one each time
	starts()
	await grass()
	await seams()
	await refused()
	Foes.held = true # the ways are walked here; who lives there is met in life_tests.gd
	await walk()
	Foes.held = false
	await kept()
	for f in DirAccess.get_files_at(SaveGame.folder):
		DirAccess.remove_absolute(SaveGame.folder.path_join(f))
	DirAccess.remove_absolute(SaveGame.folder)
	print("join: %d checks, %d failed" % [_checks, _failed])
	print("RESULT PASS" if _failed == 0 else "RESULT FAIL")
	get_tree().quit(0 if _failed == 0 else 1)


func begin() -> void:
	main = (load("res://scenes/main.tscn") as PackedScene).instantiate()
	add_child(main)
	hero = main.player
	site = main.world.site
	land = site.land
	hero.said.connect(func(what: String) -> void: told = what)


func _set_seed(n: int) -> void:
	var d: Dictionary = main.snapshot()
	d.dig.deep = {"shape": d.dig.deep.shape, "seed": n, "bytes": 0}
	main.restore(d)


## One frame of play. Headless ones take no time at all, and the threads need some.
func step() -> void:
	OS.delay_msec(3)
	await get_tree().physics_frame


## Puts the hero somewhere and waits until the ground there is as it will be.
func stand(at: Vector3, most := 900) -> int:
	hero.set_down(at, hero.yaw) # as the game itself does, or the realm would not believe the way we came
	hero.global_position = at
	hero.velocity = Vector2.ZERO
	hero.rise = 0.0
	for i in most:
		await step()
		if i > 3 and main.world.wilds.is_settled and land._tasks.is_empty() and land._plan.is_empty() and hero.is_physics_processing() and hero.is_on_floor():
			return i
	return most


func on_grass(x: float, z: float) -> Vector3:
	return Vector3(x, land.land.height(x, z) + 0.3, z)


func hold(id: String) -> void:
	if hero.bag.count_of(id) == 0:
		JourneyAid.give(id)
	JourneyAid.wear(id)


## So that the bag is never what stops a swing.
func no_stone() -> void:
	if hero.bag.count_of("mat_stone"):
		JourneyAid.take("mat_stone", hero.bag.count_of("mat_stone"))


## Looks along a way, up and down as well.
func look_along(way: Vector3) -> void:
	hero.face(way)
	hero.look(0, 9.0) # as far up as it goes, and down from there
	hero.look(0, (atan2(way.y, Vector2(way.x, way.z).length()) - 1.2) / Settings.part("look_speed"))


## Swings the pick with the controller's own button.
func swing(times := 1) -> void:
	for i in times:
		hero.stamina = hero.progress.max_stamina()
		no_stone()
		Pad.send("attack", true)
		await step()
		Pad.send("attack", false)
		for k in 60:
			if hero.swing_left() <= 0.0:
				break
			await step()


func starts() -> void:
	ok("the digging is one of the game's systems", main.systems.has("digging"))
	ok("the land is open", land != null and main.world.wilds is LandStream)
	ok("and follows the hero", main.world.wilds.focus == hero)
	ok("the hill is the hill", site.field.size == Vector3i(64, 40, 64) and site.field.edits.is_empty())
	var swings: Array = []
	var heard := func(where: Vector3, _r: float, _t: int) -> void: swings.append(where)
	site.swung.connect(heard)
	var top := site.to_global(Vector3(32, site.field.tops[32 + 64 * 32], 32) * DigField.CELL)
	var r := site.dig_at(top + Vector3(0, -0.2, 0), 0.95, 3)
	ok("the hill gives as it did", r.changed and not site.field.edits.is_empty() and land.field.edits.is_empty(), r)
	ok("and a friend would hear of it", swings.size() == 1)
	site.swung.disconnect(heard)
	print("caves here: ", land.of_land().rock().net.live.map(func(l: CaveNet.Live) -> String: return l.id))


## The pick in the grass, far from anything.
func grass() -> void:
	hold("wpn_stone_pick")
	var at := on_grass(-152.3, 20.4)
	var took := await stand(at)
	ok("the land comes", took < 900, took)
	hero.set_first_person(true)
	look_along(Vector3(0, -1.2, -1))
	await step()
	var before := land.of_land().sum
	await swing(3)
	ok("the grass gives to a swing", land.of_land().sum != before, told)
	ok("and the hole is in the land, not in the hill", not land.field.edits.is_empty())
	var k := CaveLand.column(hero.global_position.x, hero.global_position.z)
	for i in 400:
		if land.is_seen(k) or not land.of_land().broken.has(k):
			break
		await step()
	ok("one sees it", land._seen.size() > 0, land._left_out)
	look_along(Vector3(0, -3, -0.6))
	await swing(14)
	for i in 60:
		await step()
	ok("and can dig oneself down", hero.global_position.y < at.y - 1.0, hero.global_position.y - at.y)
	hero.set_first_person(false)


func refused() -> void:
	hold("wpn_stone_pick")
	var at := GameData.from_web(1.5, -20)
	await stand(at + Vector3(0, 0.2, 0))
	hero.set_first_person(true)
	look_along(Vector3(0, -1.2, -1))
	for i in 90:
		await step()
	var before := land.of_land().sum
	told = ""
	hero.stamina = 50.0
	Pad.send("attack", true)
	await step()
	Pad.send("attack", false)
	var least := hero.stamina
	for i in 60:
		if told:
			break
		least = minf(least, hero.stamina)
		await step()
	if main.world.get_script().get_script_constant_map().has("HALF"):
		print("Hearthfen stands on a floor of its own here: ", told)
	else:
		ok("nobody digs in the village, and is told why", told == LandHolds.VILLAGE, told)
		ok("which costs nothing", hero.stamina >= 49.9 and least >= 49.9, [least, hero.stamina])
	ok("the village is whole", land.of_land().sum == before)
	hero.set_first_person(false)


## Walks a line of places with the stick, digging where it is shut if `through`, and says how far off the end one stopped.
func follow(line: PackedVector3Array, through := false) -> float:
	var i := 1
	var dug := 0
	told = ""
	Input.action_press("move_forward")
	var stuck := 0
	var last := hero.global_position
	for n in 4000:
		if i >= line.size():
			break
		var to := line[i] - hero.global_position
		if Vector2(to.x, to.z).length() < 1.1 and not (through and to.y < -1.5):
			i += 1
			continue
		hero.face(Vector3(to.x, 0, to.z))
		await step()
		hero.hp = hero.progress.max_hp()
		if n % 30 or not hero.is_physics_processing():
			continue
		stuck = stuck + 1 if hero.global_position.distance_to(last) < 0.3 else 0
		last = hero.global_position
		if stuck > 0 and through and dug < 120:
			hero.set_first_person(true)
			var above := to.y < -1.5 # climbed onto what was dug: the way goes on below, so down it is
			for up: float in [-2.0, -1.0, -0.4] if above else [-0.7, 0.0, 0.5]:
				look_along(to.normalized() + Vector3.UP * up)
				await swing()
			dug += 3
			if stuck > 1: # that did not help: what holds a body is a lip overhead or an edge at either shoulder, and none of those three meets it
				var flat := Vector3(to.x, 0, to.z).normalized()
				for way: Vector3 in [flat + (Vector3.DOWN * 3.0 if above else Vector3.UP), flat.rotated(Vector3.UP, 0.8), flat.rotated(Vector3.UP, -0.8)]:
					look_along(way)
					await swing()
				dug += 3
		elif stuck > 5:
			break
	hero.set_first_person(false)
	Input.action_release("move_forward")
	return hero.global_position.distance_to(line[-1])


## In at every mouth, through every room, down to the net. With `-- cave_mosshollow` only there.
func walk() -> void:
	for l in land.of_land().rock().net.live:
		if OS.get_cmdline_user_args() and not OS.get_cmdline_user_args().has(l.id):
			continue
		var front := l.mouth.place(0, -7)
		await stand(on_grass(front.x, front.y))
		if land.of_land().walls.has(l.id):
			await wall(l)
		var way := PackedVector3Array()
		for w in l.ways.slice(0, 1):
			way.append_array(w)
		var off := await follow(way)
		ok("%s: one walks in to its first room" % l.id, off < 2.0, "%.1f m from it at %s" % [off, hero.global_position])
		ok("%s: and is under the ground" % l.id, site.is_below(hero.global_position))
		for k in range(1, l.ways.size()):
			# back to where this way leaves from, then along it
			await follow(_lead(l, hero.global_position, l.ways[k][0]))
			var shut: bool = GameData.table("caves")[l.id].has("vein") and k == l.ways.size() - 1
			var left := await follow(l.ways[k], shut)
			ok("%s: way %d of %d is walked to its end" % [l.id, k, l.ways.size() - 1], left < 2.0, "%.1f m from it at %s, told %s" % [left, hero.global_position, told])
		await finds(l)
		await dressed(l)
	print("handing over a chunk took at most %.2f ms, %.2f ms on average, for %d" % [land.worst_apply_ms, land.apply_ms_sum / maxi(1, land.applied), land.applied])


## The way through a cave from one place to another, room by room.
func _lead(l: CaveNet.Live, from: Vector3, to: Vector3) -> PackedVector3Array:
	var best: Dictionary = {}
	var queue: Array = [[0.0, from, PackedVector3Array([from])]]
	while not queue.is_empty():
		queue.sort_custom(func(a: Array, b: Array) -> bool: return a[0] < b[0])
		var q: Array = queue.pop_front()
		if (q[1] as Vector3).distance_to(to) < 2.5:
			return q[2]
		for w in l.ways:
			for way: PackedVector3Array in [w, _back(w)]:
				if way[0].distance_to(q[1]) < 2.5 and not best.has(way[-1]):
					best[way[-1]] = true
					queue.append([q[0] + way[0].distance_to(way[-1]), way[-1], (q[2] as PackedVector3Array) + way])
	return PackedVector3Array([from, to])


static func _back(w: PackedVector3Array) -> PackedVector3Array:
	var out := w.duplicate()
	out.reverse()
	return out


## A wall of ore: it bars the way, a poor pick is told so, and the pick it wants brings it down, once.
func wall(l: CaveNet.Live) -> void:
	var front := hero.global_position
	hold("wpn_stone_pick")
	if hero.bag.count_of("wpn_prospector_pick"):
		JourneyAid.take("wpn_prospector_pick") # the Bramble Grotto's: as good as the one this wall wants
	var into := Vector3(l.mouth.into.x, 0, l.mouth.into.y)
	await follow(PackedVector3Array([front, l.mouth.frame() * Vector3(0, 0, 6)]))
	var in_ := l.mouth.from_world(hero.global_position).z
	ok("%s: nobody walks through its wall" % l.id, in_ > -1.5 and in_ < 0.5, in_)
	ok("X would break it", main._near().get("label", "") == "Break the ore wall", main._near())
	hero.set_first_person(true)
	look_along(into)
	await step()
	told = ""
	await swing()
	ok("a Stone Pick is told what it wants", told == "Your pick skates off it. This wall wants a Copper Pick or better.", told)
	told = ""
	hero.stamina = 40.0
	main._near().act.call()
	ok("and so is X", main.hud._line.text == "Your pick skates off it. This wall wants a Copper Pick or better.", main.hud._line.text)
	ok("which costs nothing, and the wall stands", hero.stamina == 40.0 and land.of_land().walls.has(l.id))
	hero.set_first_person(false)
	no_stone()
	JourneyAid.give("wpn_copper_pick")
	var sum := land.of_land().sum
	var had := [hero.bag.count_of("mat_dusk_quartz"), hero.bag.count_of("mat_copper")]
	var heard: Array = []
	var ear := func(where: Vector3, _r: float, t: int) -> void: heard.append([where, t])
	site.swung.connect(ear)
	Pad.send("interact", true)
	Pad.send("interact", false)
	await step()
	site.swung.disconnect(ear)
	ok("a Copper Pick in the pack brings it down", not land.of_land().walls.has(l.id) and land.of_land().sum != sum)
	ok("and is in the hand now", hero.bag.equipped("main").id == "wpn_copper_pick", hero.bag.equipped("main"))
	ok("a friend would hear of it", heard.size() == 1 and heard[0][1] == 3, heard)
	ok("its ore is the hero's", hero.bag.count_of("mat_dusk_quartz") == had[0] + 2 and hero.bag.count_of("mat_copper") >= had[1] + 3, hero.bag.to_data())
	ok("nothing is left to break", main._near().get("label", "") != "Break the ore wall")
	for i in 40:
		await step()


## Every hoard and rune stone of a cave: found once, with what the live game puts in it.
## The ore in the open: where the web game has it, worked by its rule, by swing or by X, and it grows back.
func seams() -> void:
	var all: Array = site.seams.filter(func(s: OreSeam) -> bool: return not s.id.begins_with("seam_cave_"))
	ok("thirteen seams stand in the open land", all.size() == 13, all.size())
	var trees := 0
	for s: OreSeam in all:
		var q := PhysicsShapeQueryParameters3D.new()
		q.shape = SphereShape3D.new()
		q.shape.radius = 0.8
		q.transform.origin = s.global_position + Vector3(0, 4.6, 0)
		q.collision_mask = 3
		trees += hero.get_world_3d().direct_space_state.intersect_shape(q).filter(func(hit: Dictionary) -> bool: return not hit.collider.get_parent() is LandMarks).size()
	ok("and no tree stands in one", trees == 0, trees)
	var s: OreSeam = all.filter(func(one: OreSeam) -> bool: return one.id == "seam_over_copper_0")[0]
	ok("copper is where the web game has it", (s.position * Vector3(1, 0, 1)).is_equal_approx(GameData.from_web(60, 28)), s.position)
	hold("wpn_iron_sword")
	await stand(s.global_position + Vector3(0, 0.2, -2.2))
	ok("it asks for a pick", str(main._near().get("label", "")).begins_with("Copper · Equip "), main._near().get("label", ""))
	hold("wpn_stone_pick")
	ok("and with one it is offered", main._near().get("label", "") == "Mine Copper · 0/4", main._near().get("label", ""))
	var ore: int = hero.bag.count_of("mat_copper")
	no_stone() # as every swing does
	var stone := 0
	var edits: int = site.land.of_land().edits.size()
	var blows := 0
	hero.set_first_person(true)
	look_along(s.global_position + Vector3.UP * 1.2 - hero.global_position - Vector3.UP * 1.6) # their own eyes have to be on it
	await step()
	while s.left > 0 and blows < 8:
		blows += 1
		hero.stamina = 100.0
		if blows % 2: # X
			Pad.send("interact", true)
			Pad.send("interact", false)
			for i in 45:
				await step()
		else: # RT, aimed at it
			look_along(s.global_position + Vector3.UP * 1.2 - hero.global_position - Vector3.UP * 1.6)
			for i in 20:
				await step()
			await swing()
		ok("blow %d takes one hit" % blows, s.left == 4 - blows, s.left)
		if blows < 4:
			ok("and pays nothing yet", hero.bag.count_of("mat_copper") == ore)
	ok("the last pays three copper and a stone", hero.bag.count_of("mat_copper") == ore + 3 and hero.bag.count_of("mat_stone") == stone + 1, [hero.bag.count_of("mat_copper") - ore, hero.bag.count_of("mat_stone") - stone])
	ok("the ground under it is whole", site.land.of_land().edits.size() == edits)
	ok("rubble bars nobody and is not offered", s._shape.disabled and not str(main._near().get("label", "")).begins_with("Mine"))
	JourneyAid.later(149.0)
	OreSeam.recall(all)
	ok("it is not back too soon", s.left == 0)
	JourneyAid.later(2.0)
	OreSeam.recall(all)
	ok("and is back after two and a half minutes", s.left == 4)
	hold("wpn_copper_pick")
	s.strike(s.global_position + Vector3.UP, 3)
	ok("a better pick takes two at a blow", s.left == 2, s.left)
	s.renew()
	hero.set_first_person(false)
	JourneyAid.take("wpn_copper_pick", 1)
	JourneyAid.take("wpn_iron_sword", 1)


## It is dark in every room and dressed the same each time, nothing hangs in the air, and it is day again on the grass.
func dressed(l: CaveNet.Live) -> void:
	var caves: Node = main.systems["caves"]
	for d: CaveDress in caves._dress.filter(func(one: CaveDress) -> bool: return one.cave == l):
		await stand(d.room().at + Vector3(0, 0.4, 0))
		for n in 60:
			await step()
		var lamps := d.find_children("*", "OmniLight3D", true, false).size()
		ok("%s room %d is dressed and lit" % [l.id, d.i], d.laid and lamps > 0 and lamps < 9, [d.laid, lamps])
		ok("and neither sun nor sky is in it", caves._dark.dark == 1.0 and hero.camera.environment.background_mode == Environment.BG_COLOR and not caves._dark._sun.visible)
		var here: Array = d._stood.duplicate()
		d.lay(land)
		ok("and laid again it is the same", d._stood == here)
		ok("on the floor", here.all(func(p: Vector3) -> bool: return site.land.of_land().solid_at(p - Vector3(0, 0.6, 0))))
	var sun: DirectionalLight3D = caves._dark._sun
	await stand(on_grass(-130.0, 20.4)) # well beside the pit of grass()
	for n in 90:
		await step()
	ok("and out on the grass it is day again", hero.camera.environment == null and sun.visible, [caves._dark.dark, hero.global_position])


func finds(l: CaveNet.Live) -> void:
	for f in l.finds:
		no_stone()
		await stand(f.at + Vector3(1.2, 0.4, 0))
		var label: String = main._near().get("label", "")
		ok("%s offers itself" % f.id, label == ("Open the cache" if f.kind == "cache" else "Read the rune stone"), label)
		var had := {}
		for one: Array in f.loot:
			had[one[0]] = hero.progress.crowns if one[0] == "coin_crown" else hero.bag.count_of(one[0]) + int(hero.progress.owed.get(one[0], 0))
		Pad.send("interact", true)
		Pad.send("interact", false)
		await step()
		for one: Array in f.loot:
			var now: int = hero.progress.crowns if one[0] == "coin_crown" else hero.bag.count_of(one[0]) + int(hero.progress.owed.get(one[0], 0))
			ok("%s holds %d %s" % [f.id, one[1], one[0]], now - had[one[0]] == int(one[1]), now - had[one[0]])
		ok("%s tells what it is" % f.id, main.hud._line.text == f.text, main.hud._line.text)
		ok("%s is found once" % f.id, hero.progress.marks.has(f.id) and main._near().get("label", "") != label)
		var r := land.of_land().dig(f.at + Vector3(0, -0.6, 0), 0.6, 9)
		ok("%s keeps the floor it stands on" % f.id, not r.changed and r.why == (LandHolds.HOARD if f.kind == "cache" else LandHolds.RUNES), r)


## What was done is in the save, and in the next session.
func kept() -> void:
	var sum := land.of_land().sum
	var stood := land.of_land().walls.keys() # none, once every cave was walked
	var at := hero.global_position
	if OS.get_cmdline_user_args().is_empty():
		ok("no wall stands any more", stood.is_empty(), stood)
	var text := JSON.stringify(main.snapshot())
	var d: Dictionary = JSON.parse_string(text)
	ok("the save knows the land", d.dig.has("deep") and int(d.dig.deep.seed) == land.field.world_seed)
	var plain := DigField.new()
	ok("and an older game can still read the hill in it", plain.from_data(d.dig) and plain.edits.size() == site.field.edits.size())
	print("the save is %d bytes, %d of them the land" % [text.length(), JSON.stringify(d.dig.deep).length()])
	remove_child(main)
	main.free()
	begin()
	ok("a new journey has land nobody has dug", land.of_land().untouched())
	ok("and its walls stand", main.systems.caves._walls.size() == land.of_land().rock().net.live.filter(func(l: CaveNet.Live) -> bool: return GameData.table("caves")[l.id].has("vein")).size())
	main.restore(d)
	ok("what was broken open stays open", land.of_land().walls.keys() == stood and main.systems.caves._walls.keys() == stood)
	ok("the same land again", land.of_land().sum == sum and land.field.world_seed == int(d.dig.deep.seed), [land.of_land().sum, sum])
	var low := INF
	var frames := 0
	for i in 600:
		await step()
		low = minf(low, hero.global_position.y)
		frames += 1
		if hero.is_physics_processing() and hero.is_on_floor():
			break
	ok("and the hero wakes where it was, on its floor", hero.global_position.distance_to(at) < 0.6 and low > at.y - 0.6, [at, hero.global_position, low, frames])
	# a save from before there was a land
	var old: Dictionary = d.duplicate(true)
	old.dig.erase("deep")
	old.pos = [0, 0.2, -20]
	main.restore(old)
	ok("a save without it has whole land", land.of_land().untouched() and site.field.edits.size() > 0)
	# and one that cannot be read
	var bad: Dictionary = d.duplicate(true)
	bad.dig.deep.bytes = 7
	main.restore(bad)
	ok("one that is damaged has whole land too, and the hero is not left in rock", land.of_land().untouched() and not site.is_below(hero.global_position), hero.global_position)
