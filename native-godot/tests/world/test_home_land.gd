extends Suite
## The running village under the ported hero: Land asked, and a real Hero walked over it with the stick. Places are the web's
## (x, z) unless a name says otherwise.

var place: Node3D
var town: Hearthfen
var land: HomeLand
var hero: Hero
## Every upright box of the village and what stands in it: [Transform3D of its middle, half its size].
var boxes: Array = []


func _stand(village: Hearthfen) -> void:
	place = Node3D.new()
	add_child(place)
	town = village
	place.add_child(town)
	land = HomeLand.under(town, place)


func _open(with_hero := true) -> void:
	_stand(Hearthfen.new())
	_count_boxes()
	if not with_hero:
		await frames(2)
		return
	Game.keeps = false
	Game.game_time = true
	same(Game.begin(0, "Wren", {}), "", "a journey begins")
	hero = Hero.new()
	place.add_child(hero)
	town.wilds.focus = hero
	hero.place_at(town.spawn, 0.0)
	await frames(3)


func _count_boxes() -> void:
	boxes.clear()
	for c: CollisionShape3D in place.find_children("*", "CollisionShape3D", true, false):
		var b := c.get_parent() as StaticBody3D
		if b and c.shape is BoxShape3D and b.collision_layer & 1:
			boxes.append([c.global_transform, (c.shape as BoxShape3D).size * 0.5])


func _close() -> void:
	axis(JOY_AXIS_LEFT_Y, 0.0)
	if hero:
		hero = null
		Game.leave()
		Game.keeps = true
		Game.game_time = false
	place.queue_free()
	await frames(2)


func at(x: float, z: float, y := 0.0) -> Vector3:
	return GameData.from_web(x, z) + Vector3(0, y, 0)


## By the copper hill: so far past its middle for whoever comes from the village, and so far to the web's south of that way.
func by_hill(on: float, south: float) -> Vector2:
	return Vector2(Hearthfen.DIG_AT.x - on, Hearthfen.DIG_AT.y + south)


func hill(on: float, south: float, y := 0.0) -> Vector3:
	var p := by_hill(on, south)
	return at(p.x, p.y, y)


## Where the ground alone has the word: inside the land, outside the palisade, away from the hill, the river and what is built.
func is_open(x: float, z: float) -> bool:
	var web := Vector2(-x, -z)
	var built: Dictionary = GameData.table("over_land")
	for p: Array in built.posts:
		if web.distance_to(Vector2(p[0], p[1])) < p[2] + 3.0:
			return false
	for w: Array in built.walls + built.shut:
		if web.distance_to(Vector2(w[0], w[1])) < Vector2(w[2], w[3]).length() + 3.0:
			return false
	return town.bounds.grow(-4.0).has_point(Vector2(x, z)) and web.length() > WildsShape.INNER + 4.0 \
			and not (Vector2(x, z) - Vector2(-Hearthfen.DIG_AT.x, -Hearthfen.DIG_AT.y)).length() < WildsShape.HILL_HALF * 1.5 and town.water_at(x, z) == 0.0 and town.surface_at(x, z) in [&"grass", &"dirt"]


## How deep a standing circle is inside the village's boxes, worked out by hand, not by the physics server.
func inside(p: Vector3, r: float) -> float:
	var worst := 0.0
	for b: Array in boxes:
		var t: Transform3D = b[0]
		var half: Vector3 = b[1]
		if not t.basis.y.is_equal_approx(Vector3.UP) or t.origin.y + half.y <= p.y + Hero.STEP_UP or t.origin.y - half.y >= p.y + 1.7:
			continue
		var l := t.affine_inverse() * Vector3(p.x, t.origin.y, p.z)
		var out := Vector2(maxf(0.0, absf(l.x) - half.x), maxf(0.0, absf(l.z) - half.z)).length()
		if out == 0.0:
			worst = maxf(worst, r + minf(half.x - absf(l.x), half.z - absf(l.z)))
		else:
			worst = maxf(worst, r - out)
	return worst


func test_there_and_gone() -> void:
	same(Land.scene, null, "no land before")
	Near.put("old", Vector3.ZERO, "Old", func() -> void: pass)
	Land.walls.append(func(x: float, z: float, _r: float, _y: float) -> Vector2: return Vector2(x + 9.0, z))
	var calls := [0]
	var told := func(_zone: String) -> void: calls[0] += 1
	Land.arrived.connect(told)
	await _open(false)
	Land.arrived.disconnect(told)
	same(calls[0], 0, "nobody calls the land's foes")
	check(Land.scene == land and Land.data == land and land.data == land and Land.root == place, "Land stands on it")
	same(Land.zone, "over", "the zone")
	check(Land.floors.size() == 1 and Land.walls.is_empty() and Near._things.is_empty(), "what the last land left is gone")
	check(land.is_settled and land.village == town, "settled, and knows its village")
	same([Land.surface_at(-3, -4), Land.surface_at(-82, 0), Land.surface_at(-5.11, -45.85)], [&"grass", &"wood", &"wood"], "underfoot: grass, and the planks of both bridges")
	same([Land.surface_at(3, 4), Land.surface_at(-1.5, 22)], [town.surface_at(3, 4), &"dirt"], "as the village says")
	check(Land.water_at(3, 4) == 0.0 and Land.water_at(-82, 0) > 0.0, "no water here, the river there")
	check(not Land.barred(3, 4) and land.cover_at(3, 4) == 0.0, "nothing barred, no roof")
	check(Land.anchor("bed").is_equal_approx(at(-7.4, -11.9)), "the bedroll's place is the web's")
	check(Land.anchor("spawn") == town.spawn, "the start of the road")
	# a second village before the first is gone, as when a journey begins again
	var old := place
	await _open(false)
	old.queue_free()
	await frames(2)
	check(Land.scene == land and Land.floors.size() == 1 and Land.zone == "over", "the old one leaves the new one alone")
	await _close()
	check(Land.scene == null and Land.data == null and Land.root == null and Land.zone == "" and Land.floors.is_empty(), "nothing is left behind")
	same(Land.floor_at(3, 4), 0.0, "and the ground is flat again")


## What the village answers is what everybody hears.
class RealGround:
	extends Hearthfen

	func height_at(x: float, _z: float) -> float:
		return 2.0 + x * 0.001

	func surface_at(_x: float, _z: float) -> StringName:
		return &"stone"

	func water_at(_x: float, _z: float) -> float:
		return 0.4


func test_the_village_has_the_word() -> void:
	_stand(RealGround.new())
	near(land.height_at(100, 0), 2.1, 1e-4, "its height")
	same(Land.surface_at(0, 0), &"stone", "its ground")
	same(Land.water_at(0, 0), 0.4, "its water")
	same(land.cover_at(0, 0), 0.0, "what it does not know stays plain")
	await _close()


func test_floors() -> void:
	await _open(false)
	for p: Vector2 in [Vector2(1.5, -22), Vector2(-14, 20)]:
		var h := at(p.x, p.y)
		near(Land.floor_at(h.x, h.z), 0.0, 1e-3, "flat at %s" % p)
		near(Land.floor_at(h.x, h.z, 3.0), 0.0, 1e-3, "from the air at %s" % p)
	var middle := hill(0, 0)
	var top := Land.floor_at(middle.x, middle.z)
	check(top > 5.0 and top < 10.0, "the top of the hill: %.2f" % top)
	near(Land.floor_at(middle.x, middle.z, top), top, 0.02, "and from its own height")
	for deck: Array in [[82, 0, 3.77], [5.1, 46, 0.13]]:
		var over := at(deck[0], deck[1])
		near(Land.floor_at(over.x, over.z), deck[2], 0.05, "the planks of a bridge, and not the river under them")
		check(Land.floor_at(over.x, over.z, town.height_at(over.x, over.z)) < deck[2] - 1.0, "but under it for who wades there")
	# a house and a tree are walls, not ground
	var house := at(-12, -13)
	near(Land.floor_at(house.x, house.z), 0.0, 1e-3, "nobody is put on a roof")
	var well := at(-3.6, -6)
	near(Land.floor_at(well.x, well.z, 1.0), 1.2, 0.01, "a jump ends on the well")
	# out in the hills, with nobody there and nothing solid made
	# a line where the rock's faces meet, and the corners of the squares outside
	var gaps := 0
	for i in 300:
		gaps += int(Land.floor_at(middle.x - 3.0 + i * 0.02, middle.z) < 5.0) + int(Land.floor_at(middle.x - 3.0 + i * 0.02, middle.z, 9.0) < 5.0)
	same(gaps, 0, "nothing falls through where two faces meet")
	var worst := 0.0
	var walls := 0
	var asked := 0
	var r := RandomNumberGenerator.new()
	r.seed = 3
	while asked < 60:
		var p := Vector2(r.randf_range(town.bounds.position.x, town.bounds.end.x), r.randf_range(town.bounds.position.y, town.bounds.end.y))
		if is_open(p.x, p.y):
			asked += 1
			worst = maxf(worst, absf(Land.floor_at(p.x, p.y) - town.height_at(p.x, p.y)))
	check(worst < 0.25, "ground at once anywhere in the hills: off by %.3f" % worst)
	var wood := town.wilds.shape.trees(Vector2i(2, -4))
	for t in wood:
		walls += int(Land.solid(t.x, t.z, 0.42, t.y))
	check(wood.size() > 10 and walls == wood.size(), "its trees stand there too: %d of %d" % [walls, wood.size()])
	await _close()


## A circle pushed about at random, far more often than a hero is: never in a wall, never held fast.
func test_never_in_a_wall() -> void:
	await _open(false)
	var r := RandomNumberGenerator.new()
	r.seed = 11
	var worst := 0.0
	var fast := 0
	var last := Vector3.ZERO
	for i in 60:
		var p := at(r.randf_range(-24, 24), r.randf_range(-24, 28))
		for k in 6: # set down inside something: out it goes
			var out := Land.push_out(p.x, p.z, Hero.RADIUS, 0.0)
			p = Vector3(out.x, 0, out.y)
		var way := Vector2.from_angle(r.randf() * TAU)
		for k in 500:
			if k % 100 == 99:
				way = Vector2.from_angle(r.randf() * TAU)
			var to := Land.push_out(p.x + way.x * 0.107, p.z + way.y * 0.107, Hero.RADIUS, 0.0)
			p = Vector3(to.x, 0, to.y)
			var deep := inside(p, Hero.RADIUS)
			if deep > worst:
				worst = deep
				last = p
		# wherever that ended, one of twelve ways leads out
		var far := 0.0
		for d in 12:
			var q := p
			var dir := Vector2.from_angle(TAU * d / 12.0)
			for k in 60:
				var to := Land.push_out(q.x + dir.x * 0.07, q.z + dir.y * 0.07, Hero.RADIUS, 0.0)
				q = Vector3(to.x, 0, to.y)
			far = maxf(far, q.distance_to(p))
		fast += int(far < 1.5)
	check(worst < 0.1, "never in a wall: %.3f m at %s" % [worst, Zones.web(last)])
	same(fast, 0, "places nobody gets out of")
	check(not Land.solid(town.spawn.x, town.spawn.z, 1.5), "room on the road for a big one")
	near(Land.push_out(at(-3.6, -6).x + 1.2, at(-3.6, -6).z, 1.5, 0.0).x, at(-3.6, -6).x + 2.5, 0.01, "who is held as far off as he is wide")
	var tried := 0
	var where: Array[Vector2] = []
	for i in 1000:
		var q := at(r.randf_range(-60, 220), r.randf_range(75, 200))
		if not is_open(q.x, q.z):
			continue
		q.y = Land.floor_at(q.x, q.z)
		var alone := true
		for t in town.wilds.shape.trees(Vector2i(floori(q.x / 32), floori(q.z / 32))):
			alone = alone and Vector2(t.x - q.x, t.z - q.z).length() > 4.0
		var edge := Vector2(fposmod(q.x, 32), fposmod(q.z, 32))
		if alone and edge.x > 4 and edge.y > 4 and edge.x < 28 and edge.y < 28:
			tried += 1
			if Land.solid(q.x, q.z, 1.5, q.y) or Land.solid(q.x, q.z, Hero.RADIUS, q.y):
				where.append(Zones.web(q).snapped(Vector2(0.1, 0.1)))
	check(tried > 200, "asked at %d places" % tried)
	same(where, [] as Array[Vector2], "no slope outside holds anybody up")
	for name_: String in ["bed", "spawn", "forge"]:
		var spot := Land.anchor(name_)
		check(not Land.solid(spot.x, spot.z, Hero.RADIUS, 0.0), "room to stand at the %s" % name_)
	# the camera and a bolt: a ball at its own height
	var house := at(-12, -13)
	check(Land.solid(house.x, house.z, 0.05, 1.5), "a house stops a bolt")
	check(not Land.solid(house.x, house.z, 0.05, 6.0), "over the roof it flies on")
	check(Land.solid(house.x, house.z, 0.1) and not Land.solid(house.x, house.z, 0.1, 4.1), "a thin body and a ball as thin are two things")
	check(not Land.solid(town.spawn.x, town.spawn.z, 0.22, 0.1), "the ground is no wall to the camera")
	check(not Land.clear_between(at(-12, -20, 1.2), at(-12, -6, 1.2)), "a house stands between")
	check(Land.clear_between(at(1.5, -22, 1.2), at(1.5, -10, 1.2)), "the road is open")
	var middle := hill(0, 0)
	check(Land.solid(middle.x, middle.z, 0.05, 2.0), "a bolt does not fly on in the rock")
	await _close()


## Walks there with the stick. Answers the worst of the way: {there, wall, under, rock, high}.
func walk(goals: Array, secs := 20.0) -> Dictionary:
	var seen := {"there": true, "wall": 0.0, "under": INF, "rock": 0, "high": -INF, "low": INF}
	axis(JOY_AXIS_LEFT_Y, -0.9)
	for g: Vector2 in goals:
		var goal := at(g.x, g.y)
		var left := int(secs * 60)
		while left > 0 and hero.flat().distance_to(Vector2(goal.x, goal.z)) > 0.4:
			left -= 1
			hero.cam_yaw = atan2(goal.x - hero.global_position.x, goal.z - hero.global_position.z)
			await get_tree().physics_frame
			var p := hero.global_position
			seen.wall = maxf(seen.wall, inside(p, Hero.RADIUS))
			seen.high = maxf(seen.high, p.y)
			seen.low = minf(seen.low, p.y)
			if maxf(absf(p.x), absf(p.z)) > WildsShape.INNER:
				seen.under = minf(seen.under, p.y - town.height_at(p.x, p.z))
			seen.rock += int(land.is_deep_in_rock(p))
		if left == 0:
			seen.there = false
			seen["stopped"] = [g, Zones.web(hero.global_position), hero.global_position.y]
			break
	axis(JOY_AXIS_LEFT_Y, 0.0)
	await frames(30)
	return seen


func test_a_walk_from_the_village_into_the_hills() -> void:
	await _open()
	var round_ := await walk([Vector2(1, -17), Vector2(-6, -8), Vector2(-7.5, 5), Vector2(-15, 14), Vector2(-12, 19), Vector2(0, 17), Vector2(9, 14), Vector2(16, 13), Vector2(15, 1), Vector2(6, 0)])
	check(round_.there, "round the houses: %s" % round_)
	check(round_.wall < 0.1 and round_.low > -0.01 and round_.high < 0.7, "through none of them: %s" % round_)
	var out := await walk([Vector2(0, 26), Vector2(0, 34), Vector2(5.1, 40), Vector2(5.1, 52), Vector2(5, 62), Vector2(2, 86), Vector2(2, 110), Vector2(27, 136), Vector2(-20, 170)], 40.0)
	check(out.there, "through the gap, over the footbridge and up the forest road: %s" % out)
	check(out.wall < 0.1 and out.under > -0.3 and out.high > 1.0, "on the ground all the way: %s" % out)
	# against the palisade it does not go on, whichever way it is pushed
	hero.place_at(at(4, -22), 0.0)
	var shut := await walk([Vector2(14, -31)], 4.0)
	check(not shut.there and shut.wall < 0.1 and Zones.web(hero.global_position).length() < 30.0, "the stakes hold: %s" % shut)
	var back := await walk([Vector2(2, -20)], 6.0)
	check(back.there, "and let go: %s" % back)
	# set down far off: ground in the same frame
	for p: Vector2 in [Vector2(150, 120), Vector2(-100, 190)]:
		hero.place_at(at(p.x, p.y), 0.0)
		var y := hero.global_position.y
		near(y, town.height_at(hero.global_position.x, hero.global_position.z), 0.25, "set down at %s" % p)
		await frames(20)
		near(hero.global_position.y, y, 0.25, "and stays up at %s" % p)
	await _close()


func test_wandering_among_the_houses() -> void:
	await _open()
	var r := RandomNumberGenerator.new()
	r.seed = 23
	var deep := 0.0
	var still := 0
	var longest := 0
	var mark := hero.global_position
	var high := 0.0
	axis(JOY_AXIS_LEFT_Y, -0.9)
	for i in 60 * 90:
		if i % 45 == 0:
			hero.cam_yaw = r.randf() * TAU
			if r.randf() < 0.2:
				hero.dodge()
		await get_tree().physics_frame
		deep = maxf(deep, inside(hero.global_position, Hero.RADIUS))
		high = maxf(high, absf(hero.global_position.y))
		still += 1
		if hero.global_position.distance_to(mark) > 0.4:
			mark = hero.global_position
			longest = maxi(longest, still)
			still = 0
	axis(JOY_AXIS_LEFT_Y, 0.0)
	check(deep < 0.1, "never in a wall: %.3f" % deep)
	check(maxi(longest, still) < 60 * 5, "never held in a corner: %.1f s at the longest" % (maxi(longest, still) / 60.0))
	check(high < 0.7, "always on the ground: %.2f" % high)
	await _close()


func test_over_the_timber_bridge() -> void:
	await _open()
	place.add_child(QuestPlaces.make(town.wilds.shape))
	_count_boxes()
	hero.place_at(at(68, 0), 0.0)
	var over := await walk([Vector2(74, 0), Vector2(82, 0), Vector2(90, 0), Vector2(100, 0)], 12.0)
	check(over.there, "over the bridge: %s" % over)
	check(over.high > 3.5 and over.high < 4.1 and over.wall < 0.1, "on its deck: %s" % over)
	hero.place_at(at(82, 0), 0.0)
	near(hero.global_position.y, 3.77, 0.1, "set down on it, not under it")
	await _close()


## Digs a bore as a pick does, swing after swing, until nothing more comes away.
func bore(from: Vector3, to: Vector3) -> void:
	var n := ceili(from.distance_to(to) / 0.4)
	for i in n + 1:
		for k in 30:
			if not town.site.dig_at(from.lerp(to, float(i) / n), Player.DIG_RADIUS, 9).changed:
				break


func test_into_the_hill_and_out() -> void:
	await _open()
	hero.place_at(hill(-22, 0.5), 0.0)
	# over it first
	var over := await walk([by_hill(-16, 0.5), by_hill(0, 0), by_hill(20, 0.5)], 12.0)
	check(over.there and over.high > 4.0 and over.rock == 0, "up the hill and down: %s" % over)
	# a bore from the foot to the middle, with a turn in it and a small room at the end
	for y: float in [1.0, 1.5]:
		bore(hill(-13, 0, y), hill(-1, 0, y))
		bore(hill(-1, 0, y), hill(-1, 5, y))
		bore(hill(-2, 5, y), hill(0, 6, y))
	await frames(70)
	hero.place_at(hill(-16, 0), 0.0)
	var into := await walk([by_hill(-13, 0), by_hill(-1.2, 0), by_hill(-1, 5)], 12.0)
	check(into.there and into.high < 1.0 and into.low > -1.0 and into.rock == 0, "into the bore: %s" % into)
	var floor_ := hero.global_position.y
	# jump under the low roof, and press on all sides of the room
	var high := floor_
	var wide := 0.0
	for i in 12:
		hero.place_at(hill(-1, 5, floor_), 0.0)
		hero.lock_or_jump()
		hero.cam_yaw = TAU * i / 12.0
		axis(JOY_AXIS_LEFT_Y, -0.9)
		for k in 60:
			await get_tree().physics_frame
			high = maxf(high, hero.global_position.y)
			if hero.grounded and land.is_deep_in_rock(hero.global_position):
				high = INF
			# the way in lies toward the web's south
			var off := Zones.web(hero.global_position) - by_hill(-1, 5)
			wide = maxf(wide, off.length() if off.y > -1.0 else 0.0)
	axis(JOY_AXIS_LEFT_Y, 0.0)
	await frames(10)
	check(high < floor_ + 1.3, "a jump in the bore stays in it: %.2f from %.2f" % [high, floor_])
	check(wide > 0.3 and wide < 2.2, "and in the room: %.2f from its middle" % wide)
	hero.place_at(hill(-1, 5, floor_), 0.0)
	var out := await walk([by_hill(-1, 5), by_hill(-1.2, 0), by_hill(-13, 0), by_hill(-16, 0)], 12.0)
	check(out.there and out.rock == 0 and out.high < 1.0, "and out again: %s" % out)
	# a pit under the feet
	hero.place_at(hill(0, 0), 0.0)
	var was := hero.global_position.y
	bore(hill(0, 0, was + 0.5), hill(0, 0, was - 1.5))
	await frames(90)
	check(hero.global_position.y < was - 1.2 and hero.global_position.y > was - 3.5, "down with the floor that was dug away: %.2f, was %.2f" % [hero.global_position.y, was])
	near(hero.global_position.y, Land.floor_at(hero.global_position.x, hero.global_position.z, hero.global_position.y), 0.01, "and stands")
	# shut in
	check(land.is_deep_in_rock(hill(4, -4, 1.0)), "undug rock is known")
	check(not land.is_deep_in_rock(hill(-1, 5, 0.1)) and not land.is_deep_in_rock(town.spawn), "a dug room and the road are free")
	await _close()


## Swings at random round a hero who walks about in what they leave, as a player digs: never shut in, never through.
func test_a_warren() -> void:
	await _open()
	for y: float in [1.0, 1.5]:
		bore(hill(-8, 0, y), hill(-2, 0, y))
	await frames(40)
	hero.place_at(hill(-3, 0, 0.5), 0.0)
	var r := RandomNumberGenerator.new()
	r.seed = 5
	var shut := 0
	var drop := 0.0
	var trail := 0.0
	axis(JOY_AXIS_LEFT_Y, -0.9)
	for i in 60 * 60:
		var p := hero.global_position
		if i % 45 == 0:
			hero.cam_yaw = r.randf() * TAU
			var middle := hill(0, 0) - p
			if Vector2(middle.x, middle.z).length() > 7.0:
				hero.cam_yaw = atan2(middle.x, middle.z)
			if r.randf() < 0.3:
				hero.lock_or_jump()
		if i % 25 == 0:
			var way := Vector3(sin(hero.cam_yaw), 0, cos(hero.cam_yaw))
			for y: float in [0.8, 1.6]:
				for k in 3:
					town.site.dig_at(p + way * 1.0 + Vector3(0, y - 0.3 * r.randf(), 0), Player.DIG_RADIUS, 9)
		await get_tree().physics_frame
		shut += int(land.is_deep_in_rock(hero.global_position) and hero.grounded)
		drop = maxf(drop, p.y - hero.global_position.y)
		trail += p.distance_to(hero.global_position)
	axis(JOY_AXIS_LEFT_Y, 0.0)
	check(town.site.field.edits.size() > 1500, "a good deal was dug: %d" % town.site.field.edits.size())
	check(trail > 60.0, "and walked: %.0f m" % trail)
	check(shut < 60, "steps with rock in the body: %d of 3600" % shut)
	check(drop < 0.7, "no fall through the floor: %.2f in a step" % drop)
	check(hero.global_position.y > -8.0, "ends on a floor: %s" % hero.global_position)
	print("     walked %.0f m, ends at %s, %d steps with rock in the body" % [trail, hero.global_position, shut])
	await _close()


## A count and a time on this machine, for comparison. Nothing is judged.
func test_what_it_costs() -> void:
	await _open(false)
	var n := 20000
	for spot: Array in [["open ground", at(1.5, -22), 0.0], ["against a house", at(-12, -13) + Vector3(0, 0, 3.7), 0.0], ["the hill's foot", hill(-12, 0), NAN], ["out in the hills", at(10, 120), NAN]]:
		var p: Vector3 = spot[1]
		var y: float = Land.floor_at(p.x, p.z) if is_nan(spot[2]) else spot[2]
		var t := Time.get_ticks_usec()
		for i in n:
			Land.floor_at(p.x, p.z, y)
		var floor_ := Time.get_ticks_usec() - t
		t = Time.get_ticks_usec()
		for i in n:
			Land.push_out(p.x, p.z, Hero.RADIUS, y)
		var wall := Time.get_ticks_usec() - t
		t = Time.get_ticks_usec()
		for i in n:
			Land.solid(p.x, p.z, 0.22, y + 1.5)
		print("BENCH %s, %d calls each: floor_at %.2f us, push_out %.2f us, camera ball %.2f us" % [spot[0], n, float(floor_) / n, float(wall) / n, float(Time.get_ticks_usec() - t) / n])
	check(true, "measured")
	await _close()
