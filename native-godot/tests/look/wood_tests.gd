extends "res://tests/play_tests.gd"
## The browser game's own trees and undergrowth (art/world/land.json): each stands where the list says, near by in its own
## shape, size and colour, nobody walks through a trunk, and the wood stays a few draws.
##   godot --headless --fixed-fps 60 --path native-godot res://tests/look/wood_tests.tscn

const TREES := {"oak": 0.7, "snag": 0.7, "beech": 0.3, "pine": 0.4, "young": 0.2, "giant": 0.0} ## overworld.ts, radiusOf
const SMALL := ["fern", "flower", "mushroom"]
const DRAWS := 40
const TRIANGLES := 260000


## One line of the list.
class Row:
	extends RefCounted
	var shape: String
	var kind: String
	var at: Vector3 ## y: from the ground up
	var turn: float
	var wide: float
	var high: float
	var tone := Color.WHITE

	func _init(shape_: String, r: Array) -> void:
		shape = shape_
		kind = shape.get_slice("_", 0)
		at = Vector3(r[0], r[2], r[1])
		turn = r[3]
		wide = r[4]
		high = r[5]
		if r.size() > 6:
			tone = Color(r[6], r[7], r[8], r[9])

	func is_tree() -> bool:
		return TREES.has(kind)

	func mesh() -> Mesh:
		return Look.mesh("trees" if is_tree() else "floor", shape + "_0")

	## How far from its middle the browser game lets nobody come.
	func radius() -> float:
		return 2.637 + 0.8 if kind == "giant" else float(TREES[kind]) * wide + 0.15


func test_everything_stands_where_the_original_has_it() -> void:
	Settings.put("preset", "balanced")
	var w := await _village()
	var stands := _stands(w)
	var rows := _rows(Rect2(-Hearthfen.HALF, -Hearthfen.HALF, Hearthfen.HALF * 2, Hearthfen.HALF * 2)).filter(func(r: Row) -> bool: return _is_free(w, r.at))
	check(rows.size() > 1700, "the list has %d things on the floor" % rows.size())
	var there := 0
	for s: Stand in stands:
		there += s.count()
	check(there == rows.size(), "all of it stands there and nothing else: %d of %d" % [there, rows.size()])
	# from the middle of every 16 m of the floor, so that each thing is near once
	var seen := {}
	var wrong := {}
	for i in 144:
		var eye := Vector3(-88 + (i % 12) * 16, 2, -88 + (i / 12) * 16)
		for s: Stand in stands:
			s.refresh(eye, 60.0)
		var drawn := _drawn(eye, 12.0)
		for r: Row in rows:
			if Vector2(r.at.x - eye.x, r.at.z - eye.z).length() < 11.4:
				seen[r] = true
				var is_ := _is_wrong(r, drawn.get(_spot(r.at), []))
				if is_:
					wrong[is_] = wrong.get(is_, 0) + 1
	check(seen.size() == rows.size(), "each was near once: %d of %d" % [seen.size(), rows.size()])
	check(wrong.is_empty(), "wrong near by: %s" % wrong)
	Settings.put("preset", "auto")
	w.free()


## What is not as the list has it.
func _is_wrong(r: Row, all: Array) -> String:
	for d: Array in all:
		if d[0] != r.mesh():
			continue
		var t: Transform3D = d[1]
		var c: Color = d[2]
		if t.origin.distance_to(r.at) > 0.01:
			return "%s: its height" % r.kind
		if absf(t.basis.x.length() - r.wide) > 0.01 or absf(t.basis.z.length() - r.wide) > 0.01 or absf(t.basis.y.length() - r.high) > 0.01:
			return "%s: its size" % r.kind
		if t.basis.x.normalized().distance_to(Vector3(cos(r.turn), 0, -sin(r.turn))) > 0.01:
			return "%s: its turn" % r.kind
		if maxf(maxf(absf(c.r - r.tone.r), absf(c.g - r.tone.g)), maxf(absf(c.b - r.tone.b), absf(c.a - r.tone.a))) > 0.005:
			return "%s: its colour" % r.kind
		return ""
	return "%s: not there" % r.kind


func test_it_lies_on_any_land() -> void:
	var under := Node3D.new()
	add_child(under)
	var area := Rect2(20, -80, 60, 50)
	var land := func(x: float, z: float) -> float: return 3.0 + 0.2 * x - 0.1 * z
	var trunks := Woods.lay(under, area, land, func(at: Vector3) -> bool: return at.x < 70.0 and at.y > 3.0)
	var rows := _rows(area).filter(func(r: Row) -> bool: return r.at.x < 70.0)
	var places := {}
	for s: Stand in under.get_children().filter(func(n: Node) -> bool: return n is Stand): # and the rocks one cannot walk through
		var squares := {}
		for t: Array in s.showing():
			places[_spot(t[0])] = t[0].y
			squares[Still.square(t[0])] = true
		check(squares.size() == 1, "one square for each: %s" % [squares.keys()])
	check(places.size() == rows.size() and rows.size() > 200, "%d things of %d" % [places.size(), rows.size()])
	check(rows.all(func(r: Row) -> bool: return absf(places.get(_spot(r.at), 99.0) - land.call(r.at.x, r.at.z) - r.at.y) < 0.01), "each is set into the land under it")
	var trees := rows.filter(func(r: Row) -> bool: return r.is_tree())
	check(trunks.size() == trees.size() and trees.any(func(r: Row) -> bool: return r.kind == "giant"), "it tells of every tree: %d of %d" % [trunks.size(), trees.size()])
	for r: Row in trees:
		check(trunks.any(func(t: Vector4) -> bool: return Vector3(t.x, t.y, t.z).distance_to(r.at + Vector3(0, land.call(r.at.x, r.at.z), 0)) < 0.01 and absf(t.w - r.radius()) < 0.01), "the trunk of a %s at %s, %.2f m round" % [r.kind, r.at, r.radius()])
	under.free()
	check(Stand.pools().is_empty(), "nothing is left over")


func test_nobody_walks_through_a_trunk() -> void:
	var w := await _village()
	var trees := _rows(Rect2(-Hearthfen.HALF, -Hearthfen.HALF, Hearthfen.HALF * 2, Hearthfen.HALF * 2)).filter(func(r: Row) -> bool: return r.is_tree() and _is_free(w, r.at))
	check(trees.size() > 300, "%d trees on the floor" % trees.size())
	var open := {}
	for r: Row in trees:
		for d: Vector2 in [Vector2.ZERO, Vector2.UP, Vector2.DOWN, Vector2.LEFT, Vector2.RIGHT]:
			var p := Vector3(r.at.x, 1.0, r.at.z) + Vector3(d.x, 0, d.y) * (r.radius() - 0.1)
			if not _solid(w, p, 0.05):
				open[r.kind] = open.get(r.kind, 0) + 1
	check(open.is_empty(), "trunks one can walk into: %s" % open)
	w.free()


## Large boulders and logs stop a walker as in the browser game (overworld.ts, the undergrowth); stumps and small rocks do not.
func test_large_rocks_and_logs_are_solid() -> void:
	var w := await _village()
	var rows := _rows(Rect2(-Hearthfen.HALF, -Hearthfen.HALF, Hearthfen.HALF * 2, Hearthfen.HALF * 2)).filter(func(r: Row) -> bool: return _is_free(w, r.at))
	var trees := rows.filter(func(r: Row) -> bool: return r.is_tree())
	var stops := 0
	var wrong := {}
	for r: Row in rows:
		if not r.kind in ["boulder", "log", "stump"]:
			continue
		var reach := 0.8 if r.kind == "log" else (r.wide * 0.75 if r.kind == "boulder" and r.wide > 0.8 else 0.0)
		var p := Vector3(r.at.x, 0.5, r.at.z)
		if reach == 0.0:
			# unless something else stands there
			var alone := trees.all(func(t: Row) -> bool: return t.at.distance_to(r.at) > 4.5) and rows.all(func(t: Row) -> bool: return t == r or not t.kind in ["boulder", "log"] or t.at.distance_to(r.at) > 2.0)
			if alone and absf(p.x) > 40.0 and _solid(w, p, 0.05):
				wrong[r.kind + " in the way"] = wrong.get(r.kind + " in the way", 0) + 1
			continue
		stops += 1
		for d: Vector2 in [Vector2.ZERO, Vector2.UP, Vector2.DOWN, Vector2.LEFT, Vector2.RIGHT]:
			if not _solid(w, p + Vector3(d.x, 0, d.y) * (reach - 0.1), 0.05):
				wrong[r.kind] = wrong.get(r.kind, 0) + 1
	check(stops > 30, "%d of them stop a walker" % stops)
	check(wrong.is_empty(), "not as there: %s" % wrong)
	w.free()


## The leaf colours of the browser game (wind.ts, leafTint) for the trees on the hills, which are not on the list.
func test_leaves_have_the_originals_tones() -> void:
	for p: Array in [[-34, 22, false, 0.72909, 0.85996, 0.69171], [36, 62, false, 0.84565, 0.99743, 0.80228], [10, 10, true, 1.02436, 1.02436, 1.02436],
			[-151.5, 88.25, true, 0.91351, 0.91351, 0.91351], [203.75, -310.5, false, 0.99524, 0.99524, 0.99524], [-99, 140, true, 0.93122, 0.93122, 0.93122]]:
		var c := Woods.tint(p[0], p[1], p[2])
		check(Vector3(c.r, c.g, c.b).distance_to(Vector3(p[3], p[4], p[5])) < 0.0001 and c.a == 1.0, "leaves at %s, %s are %s" % [p[0], p[1], c])
	var at: Array[Transform3D] = []
	for i in 40:
		at.append(Transform3D(Basis(), Vector3(i % 8 * 4.0 + 0.3, 0, i / 8 * 5.0 + 0.7)))
	for square: Vector2i in [Vector2i(3, -2), Vector2i(4, 5), Vector2i(-6, 4)]:
		var s := Woods.stand(square, at)
		add_child(s)
		s.refresh(Vector3.ZERO, 60.0)
		var tones := {}
		for p: Stand.Pool in Stand.pools():
			for i in p.used if not p.shade else 0:
				tones[p.tone[i]] = true
		check(tones.size() > 30, "a hill's trees have a colour each: %d of 40" % tones.size())
		s.free()
	var buffer := PackedFloat32Array([1, 0, 0, 5, 0, 1, 0, 0, 0, 0, 1, 5])
	var far := Woods.far(Vector2i(3, -2), buffer)
	check(far.multimesh.use_custom_data and far.multimesh.instance_count == 1, "and so have those far off")
	far.free()


func test_past_the_first_step_things_borrow_a_shape() -> void:
	Settings.put("preset", "performance")
	var w := await _village()
	var most := {}
	for eye: Vector3 in [GameData.from_web(1.5, 44), GameData.from_web(-48, 30), GameData.from_web(-66, -40)]:
		for s: Stand in _stands(w):
			s.refresh(eye, 60.0)
		var kinds := {}
		for p: Stand.Pool in Stand.pools():
			var name_: String = Look.shapes("floor").find_key(p.shape) if Look.shapes("floor").values().has(p.shape) else ""
			if not name_ or not p.used:
				continue
			var kind := name_.get_slice("_", 0)
			most[kind] = maxi(most.get(kind, 0), p.used)
			if name_.get_slice("_", 2) != "0" and not p.shade:
				kinds[kind] = kinds.get(kind, 0) + 1
			check(not (p.shade and SMALL.has(kind)), "a %s throws no shadow" % kind)
			for i in p.used:
				var far := Vector2(p.at[i].origin.x - eye.x, p.at[i].origin.z - eye.z).length()
				var reach := Stand.SMALL if SMALL.has(kind) else Stand.MIDDLE_LOW
				if far >= reach / sqrt(2.0) and not p.shade:
					check(false, "a %s is drawn %.1f m off" % [kind, far])
		check(kinds.values().all(func(n: int) -> bool: return n == 1), "one shape for a kind from %s: %s" % [eye, kinds])
	check(["bush", "boulder", "log", "stump", "fern", "flower", "mushroom"].all(func(k: String) -> bool: return most.has(k)), "every kind is seen: %s" % most)
	Settings.put("preset", "auto")
	w.free()


## Counted all round, whichever way the eye looks: a shape is one draw, and its shadow one for each part of the sun's map.
func test_the_whole_floor_keeps_to_its_limits() -> void:
	Settings.put("preset", "performance")
	var w := await _village()
	var foot := Node3D.new()
	add_child(foot)
	w.wilds.focus = foot
	var most := [0, 0, "", ""]
	var spots: Array = [["gate", 2.5, 41.0], ["spawn", 1.5, -26.0], ["wood", 1.5, 44.0], ["deep", -48.0, 30.0], ["north", 0.6, 9.0], ["west", -5.0, -2.5], ["the hills", -46.0, 140.0]]
	for i in 25:
		spots.append(["%d, %d" % [-72 + i % 5 * 36, -72 + i / 5 * 36], -72.0 + i % 5 * 36, -72.0 + i / 5 * 36])
	for v: Array in spots:
		foot.position = GameData.from_web(v[1], v[2])
		await frames(4)
		while not w.wilds.is_settled:
			await get_tree().process_frame
		Stand.look_round(foot.position, 1000)
		var draws := 0
		var tris := 0
		for p: Stand.Pool in Stand.pools():
			if p.used:
				var times := int(Settings.preset().shadow_splits) if p.shade else 1
				draws += times
				tris += _tris(p.shape) * p.used * times
		if draws > most[0]:
			most[0] = draws
			most[2] = v[0]
		if tris > most[1]:
			most[1] = tris
			most[3] = v[0]
		if not String(v[0]).contains(","):
			print("BENCH %s: %d draws, %d triangles of trees and undergrowth" % [v[0], draws, tris])
		check(draws <= DRAWS, "from %s: %d draws, %d at most" % [v[0], draws, DRAWS])
		check(tris <= TRIANGLES, "from %s: %d triangles, %d at most" % [v[0], tris, TRIANGLES])
	print("BENCH at most %d draws (%s) and %d triangles (%s)" % [most[0], most[2], most[1], most[3]])
	foot.free()
	Settings.put("preset", "auto")
	w.free()


func _rows(area: Rect2) -> Array:
	var out: Array = []
	var laid: Dictionary = (load("res://art/world/land.json") as JSON).data.laid
	for shape: String in laid:
		for r: Array in laid[shape]:
			if area.has_point(Vector2(r[0], r[1])):
				out.append(Row.new(shape, r))
	return out


## Where the floor leaves room for something of its own, nothing of the list may stand.
func _is_free(w: Hearthfen, at: Vector3) -> bool:
	# the ore seams and the homestead's ground, as Hearthfen._forest leaves them open
	for q in OreSeam.places():
		if Vector2(q.x - at.x, q.z - at.z).length() < 3.5:
			return false
	if Rect2(4, -55, 24, 24).has_point(Vector2(-at.x, -at.z)):
		return false
	var p := Vector3(at.x, 0, at.z)
	var pit := p - w.site.position - Vector3(w.site.half_width().x, 0, w.site.half_width().y)
	if absf(pit.x) < w.site.half_width().x + 3.5 and absf(pit.z) < w.site.half_width().y + 3.5:
		return false
	var room: Array = [[w.ring, 15.0], [w.digging, 5.0], [w.lid, 3.5]]
	room.append_array(w.foe_spots.map(func(f: Vector3) -> Array: return [f, 5.0]))
	room.append_array(w.nodes.map(func(n: GatherNode) -> Array: return [n.position, 4.0]))
	room.append_array(QuestPlaces.CLEAR.map(func(c: Vector3) -> Array: return [GameData.from_web(c.x, c.y), c.z + 1.0]))
	return not room.any(func(r: Array) -> bool: return Vector2(r[0].x - p.x, r[0].z - p.z).length() < r[1])


func _village() -> Hearthfen:
	var w := Hearthfen.new()
	add_child(w)
	await frames(3)
	return w


func _stands(w: Hearthfen) -> Array[Node]:
	return w.get_children().filter(func(n: Node) -> bool: return n is Stand)


func _spot(at: Vector3) -> Vector2i:
	return Vector2i(roundi(at.x * 100), roundi(at.z * 100))


## What is drawn within `reach`, by its place: [mesh, place, colour] of each.
func _drawn(eye: Vector3, reach: float) -> Dictionary:
	var out := {}
	for p: Stand.Pool in Stand.pools():
		for i in p.used if not p.shade else 0:
			var at := p.at[i].origin
			if Vector2(at.x - eye.x, at.z - eye.z).length() < reach:
				out.get_or_add(_spot(at), []).append([p.shape, p.at[i], p.tone[i]])
	return out


func _solid(w: Hearthfen, at: Vector3, r: float) -> bool:
	var q := PhysicsShapeQueryParameters3D.new()
	var s := SphereShape3D.new()
	s.radius = r
	q.shape = s
	q.transform.origin = at
	return not w.get_world_3d().direct_space_state.intersect_shape(q, 1).is_empty()


func _tris(m: Mesh) -> int:
	return m.surface_get_arrays(0)[Mesh.ARRAY_INDEX].size() / 3
