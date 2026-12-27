class_name Hearthfen
extends Node3D
## Hearthfen in greybox, laid out on the shipping village's own coordinates (web/src/game/world/overworld.ts), with the
## start of the Giant Forest, a diggable copper hill where the quarry road leaves, and Cookie's ring at the wood's edge.

const DIG_AT := Vector2(46, 0)
const RING_AT := Vector2(5, 62)
const LOOKOUT_AT := Vector2(12, 150)
## Beside the road, its face to whoever walks up from the south (web/src/game/world/noticeboard-sight.ts).
const BOARD_AT := Vector2(-2.1, -15.3)
const BOARD_TURN := -0.5
const HALF := WildsShape.INNER
const FLOOR_DEEP := 12.0

var site: DigSite
var wilds: TerrainStream
var bell: Vector3
var wife: Vector3
var spawn: Vector3
var ring: Vector3
var digging: Vector3
var lid: Vector3
var lookout: Vector3
var board: Vector3
var tanic: Vector3
var nodes: Array[GatherNode] = []
var foe_spots: Array[Vector3] = []


func _init() -> void:
	name = "Hearthfen"
	bell = GameData.from_web(-4.5, 3)
	wife = GameData.from_web(GameData.story.wifeAt.x, GameData.story.wifeAt.z)
	spawn = GameData.from_web(1.5, -22)
	ring = GameData.from_web(RING_AT.x, RING_AT.y)
	digging = GameData.from_web(GameData.story.digging.x, GameData.story.digging.z)
	lid = GameData.from_web(GameData.story.lid.x, GameData.story.lid.z)
	board = GameData.from_web(BOARD_AT.x, BOARD_AT.y)
	var stop: Dictionary = GameData.npc("tanic").stops[0]
	tanic = GameData.from_web(stop.x, stop.z)
	for item: String in ["mat_flint", "mat_wood", "mat_fibre"]:
		for row: Dictionary in GameData.rows("gather_nodes"):
			if row.zone == "over" and row.item == item and Vector2(row.x, row.z).length() < HALF:
				nodes.append(GatherNode.make(row))
	for p: Vector2 in [Vector2(-18, 46), Vector2(-14, 52), Vector2(24, 48)]:
		foe_spots.append(GameData.from_web(p.x, p.y))


func _ready() -> void:
	site = DigLand.new()
	var hill := GameData.from_web(DIG_AT.x, DIG_AT.y)
	var half := site.half_width()
	site.position += hill - Vector3(half.x, 0, half.y)
	add_child(site)
	_floor(hill, half - Vector2.ONE * 0.5)
	add_child(PaintedDusk.new())
	_village()
	_board()
	for n in nodes:
		add_child(n)
	_forest(hill, half)
	_ring()
	wilds = TerrainStream.new()
	add_child(wilds)
	_lookout()
	Still.join(self)


## The ground is four slabs round the dig site, so there is a real hole there to dig down into.
func _floor(hill: Vector3, half: Vector2) -> void:
	var x0 := hill.x - half.x
	var x1 := hill.x + half.x
	var z0 := hill.z - half.y
	var z1 := hill.z + half.y
	for r: Rect2 in [
		Rect2(-HALF, -HALF, x0 + HALF, HALF * 2), Rect2(x1, -HALF, HALF - x1, HALF * 2),
		Rect2(x0, -HALF, x1 - x0, z0 + HALF), Rect2(x0, z1, x1 - x0, HALF - z1),
	]:
		var size := Vector3(r.size.x, FLOOR_DEEP, r.size.y)
		var at := Vector3(r.get_center().x, -FLOOR_DEEP / 2, r.get_center().y)
		block_view(size, at, Kit.MOSS)
	for s: float in [-1.0, 1.0]:
		# the village floor runs on into the hills; the walk ends far out in them
		var end := WildsShape.LIMIT
		Kit.block(self, Vector3(1, 200, end * 2), Vector3(s * end, 60, 0))
		Kit.block(self, Vector3(end * 2, 200, 1), Vector3(0, 60, s * end))


func block_view(size: Vector3, at: Vector3, color: Color) -> void:
	Kit.block(self, size, at)
	Kit.put(self, Kit.box(size), at, color)


# Keep the painted meshes together outside Still.join, which flattens plain
# materials to a single colour. The rails and practice target are scenery.
func _approach() -> void:
	var approach := MeshInstance3D.new()
	approach.mesh = Models.mesh("dusk/approach")
	approach.position = GameData.from_web(1, -17.7)
	var paint := StandardMaterial3D.new()
	paint.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	paint.vertex_color_use_as_albedo = true
	approach.material_override = paint
	add_child(approach)
	_lantern_pools(approach)
	# Keep both roads at the original height and width. Tile along the road,
	# so the moss stays on the verges and the sun still casts across the stones.
	_lane(approach, GameData.from_web(1, 14), 3.2, 100.0, 0.0)
	_lane(approach, GameData.from_web(17, 0.5), 3.0, 28.0, PI / 2)


# The two lamps are part of the painted rail. A single additive pass over
# the flat verge avoids extra lights on the entire village floor.
func _lantern_pools(approach: Node3D) -> void:
	var ground := PlaneMesh.new()
	ground.size = Vector2(4.6, 4.6)
	var amber := ShaderMaterial.new()
	amber.shader = preload("res://art/dusk/lantern_pool.gdshader")
	ground.material = amber
	var pools := MultiMesh.new()
	pools.transform_format = MultiMesh.TRANSFORM_3D
	pools.mesh = ground
	pools.instance_count = 2
	# Just above the 4 cm paving where the verges meet the road.
	pools.set_instance_transform(0, Transform3D(Basis.IDENTITY, Vector3(-2.4, 0.05, 0)))
	pools.set_instance_transform(1, Transform3D(Basis.IDENTITY, Vector3(2.85, 0.05, 3.2)))
	var glow := MultiMeshInstance3D.new()
	glow.multimesh = pools
	glow.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	glow.visibility_range_end = 22.0
	approach.add_child(glow)


func _lane(parent: Node3D, at: Vector3, width: float, length: float, turn: float) -> void:
	var paving := StandardMaterial3D.new()
	paving.albedo_texture = preload("res://art/dusk/moss_lane.webp")
	paving.texture_filter = BaseMaterial3D.TEXTURE_FILTER_LINEAR_WITH_MIPMAPS_ANISOTROPIC
	paving.uv1_scale = Vector3(1, length / (width * 2.0), 1)
	paving.roughness = 0.96
	var plane := PlaneMesh.new()
	plane.size = Vector2(width, length)
	var lane := MeshInstance3D.new()
	lane.mesh = plane
	lane.position = at - parent.position + Vector3.UP * 0.04
	lane.rotation.y = turn
	lane.material_override = paving
	lane.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	parent.add_child(lane)


func _chimneys(flues: Array[Vector3]) -> void:
	var ribbon := QuadMesh.new()
	ribbon.size = Vector2(4.0, 4.8)
	var smoke := ShaderMaterial.new()
	smoke.shader = preload("res://art/dusk/hearth_smoke.gdshader")
	ribbon.material = smoke
	var batch := MultiMesh.new()
	batch.transform_format = MultiMesh.TRANSFORM_3D
	batch.mesh = ribbon
	batch.instance_count = flues.size()
	for i in flues.size():
		batch.set_instance_transform(i, Transform3D(Basis.IDENTITY, flues[i]))
	var plumes := MultiMeshInstance3D.new()
	plumes.multimesh = batch
	plumes.extra_cull_margin = 3.0
	plumes.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	plumes.visibility_range_end = 56.0
	add_child(plumes)


# Keep the cottage lighting in two shared draws. A home's glow is stable
# across visits and independent of the order in which houses are built.
func _cottage_lights(houses: Array[Node3D]) -> void:
	var sills := preload("res://art/dusk/cottage_sills.gd").new()
	var windows := MultiMesh.new()
	var spills := MultiMesh.new()
	var ground := PlaneMesh.new()
	ground.size = Vector2(2.6, 2.1)
	spills.mesh = ground
	for batch in [windows, spills]:
		batch.transform_format = MultiMesh.TRANSFORM_3D
		batch.use_custom_data = true
	windows.instance_count = houses.size() * 2
	spills.instance_count = houses.size()
	var count := 0
	for house in houses:
		var heat := Color(fposmod(house.position.x * 0.27 + house.position.z * 0.13, 1.0), 0, 0)
		for part in house.get_children():
			if not part is MeshInstance3D or part.material_override != Kit.paint(Kit.AMBER, 2.6):
				continue
			# Reuse Kit.house's panes before Still.join merges the static walls.
			if windows.mesh == null:
				windows.mesh = part.mesh
			windows.set_instance_transform(count, house.transform * part.transform)
			windows.set_instance_custom_data(count, heat)
			sills.place(house, part.position)
			if count % 2 == 0:
				# Door face is 11.5 cm ahead of the pane centre.
				var offset := Vector3(0, 0.043, part.position.z + 0.115 + ground.size.y * 0.5)
				spills.set_instance_transform(count / 2, house.transform.translated_local(offset))
				spills.set_instance_custom_data(count / 2, heat)
			count += 1
			part.free()
	_light_batch(windows, preload("res://art/dusk/cottage_glass.gdshader"))
	_light_batch(spills, preload("res://art/dusk/threshold.gdshader"))


func _light_batch(batch: MultiMesh, shader: Shader) -> void:
	var material := ShaderMaterial.new()
	material.shader = shader
	var lights := MultiMeshInstance3D.new()
	lights.multimesh = batch
	lights.material_override = material
	lights.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	add_child(lights)


func _village() -> void:
	var paths := preload("res://art/dusk/cottage_paths.gd").new()
	var fence := preload("res://art/dusk/garden_fence.gd").new()
	var stores := preload("res://art/dusk/cottage_stores.gd").new()
	var houses: Array[Node3D] = []
	var flues: Array[Vector3] = []
	# x, z, width, depth, turn, thatch
	for h: Array in [
		[-12, -13, 6.2, 4.6, PI / 2 + 0.25, true], [-11.5, 10, 7, 5, PI / 2 - 0.08, false], [-18.5, -1, 5.4, 4.4, PI / 2 + 0.15, true],
		[-19, 16.5, 6, 4.6, PI / 2 + 0.55, true], [14.5, -7, 6, 4.8, -PI / 2 - 0.12, false], [20.5, 7.5, 5.2, 4.4, -PI / 2 + 0.3, true],
		[12, 19.5, 5.6, 4.4, PI + 0.2, true], [-8.5, 23, 4.2, 3.8, PI - 0.4, false],
	]:
		var house := Kit.house(self, GameData.from_web(h[0], h[1]), Vector2(h[2], h[3]), h[4] + PI, h[5])
		houses.append(house)
		# Most doors lead to the north road. The eastern cottage faces the
		# quarry road and needs a short return to its far verge.
		var door := house.transform.translated_local(Vector3(0, 0, h[3] * 0.5))
		# Leave turning paths open. The straighter garden entrances clear both verges.
		if absf(door.basis.z.z) < 0.28:
			fence.place(self, door)
			stores.place(self, door, signf(house.position.x), h[2] >= 6.0)
		var side := signf(house.position.x + 1.0)
		var verge := Vector3(-1.0 + side * 1.54, 0, house.position.z)
		# Let south-facing doors run forward before curving toward the road.
		if door.basis.z.z > 0.85:
			verge.z = door.origin.z + 2.0
		if house.position.x < -18.0:
			paths.add_path(door, Vector3(-14.4, 0, -1.94), Vector3.FORWARD)
		else:
			paths.add_path(door, verge, Vector3.RIGHT * side)
		# Kit.house places its chimney cap 5.4 metres above the foundation.
		if h[5]:
			flues.append(house.transform * Vector3(h[2] * 0.32, 5.38, -0.5))
	add_child(paths.finish())
	_cottage_lights(houses)
	_chimneys(flues)
	_approach()
	# the bell with no rope
	for s: float in [-1.1, 1.1]:
		Kit.put(self, Kit.box(Vector3(0.28, 3.6, 0.28)), bell + Vector3(s, 1.8, 0), Kit.TIMBER)
	Kit.put(self, Kit.box(Vector3(2.9, 0.28, 0.34)), bell + Vector3(0, 3.6, 0), Kit.TIMBER)
	Kit.put(self, Kit.tube(0.22, 0.55, 0.85), bell + Vector3(0, 2.95, 0), Kit.GOLD)
	Kit.block(self, Vector3(2.6, 3.6, 0.4), bell + Vector3(0, 1.8, 0))
	# the well, the forge and the stall
	var well := GameData.from_web(-3.6, -6)
	preload("res://art/dusk/well_fittings.gd").place(self, well)
	Kit.put(self, Kit.tube(1.0, 1.1, 0.9, 12), well + Vector3(0, 0.45, 0), Kit.STONE)
	Kit.put(self, Kit.tube(0.05, 1.5, 0.9, 4), well + Vector3(0, 2.7, 0), Kit.SOOT)
	for s: float in [-0.95, 0.95]:
		Kit.put(self, Kit.box(Vector3(0.14, 2.0, 0.14)), well + Vector3(s, 1.4, 0), Kit.TIMBER)
	Kit.block(self, Vector3(2, 1.2, 2), well + Vector3(0, 0.6, 0))
	var forge := GameData.from_web(10.5, 7.5)
	Kit.put(self, Kit.box(Vector3(2.0, 1.1, 1.6)), forge + Vector3(0, 0.55, 0), Kit.STONE)
	Kit.put(self, Kit.box(Vector3(1.3, 0.12, 1.0)), forge + Vector3(0, 1.12, 0), Color("ff6a2a"), Vector3.ZERO, 5.0)
	Kit.put(self, Kit.box(Vector3(4.6, 0.2, 4.0)), forge + Vector3(0, 3.1, 0), Kit.SOOT, Vector3(0.12, 0, 0))
	Kit.block(self, Vector3(2, 1.2, 1.6), forge + Vector3(0, 0.6, 0))
	Kit.lamp(self, forge + Vector3(1.9, 0, 1.6), 3.0)
	# the miner's wife, behind a table laid for two
	Kit.put(self, Kit.box(Vector3(1.0, 0.1, 1.7)), wife + Vector3(-1.1, 0.8, 0), Kit.TIMBER)
	for s: float in [-0.4, 0.4]:
		Kit.put(self, Kit.tube(0.16, 0.09, 0.1), wife + Vector3(-1.1, 0.9, s), Kit.COPPER)
	_stand(Folk.make("edda", 1.68, "wife"), wife, PI / 2)
	for p: Vector2 in [Vector2(-7, -16), Vector2(4.5, 2.5), Vector2(-13, 4), Vector2(15, 1.8), Vector2(3.6, 27), Vector2(28, 2.4)]:
		Kit.lamp(self, GameData.from_web(p.x, p.y))
	# palisade, open where the roads pass
	var stake := Kit.tube(0.02, 0.2, 3.0, 5)
	var at: Array[Transform3D] = []
	for i in 210:
		var a := TAU * i / 210.0
		if [0.0, PI, -PI / 2, PI / 2].any(func(g: float) -> bool: return absf(angle_difference(a, g)) < 0.12):
			continue
		at.append(Transform3D(Basis(), Vector3(sin(a) * 30.0, 1.4 + 0.15 * sin(i * 2.7), cos(a) * 30.0)))
		if i % 3 == 0:
			Kit.block(self, Vector3(3.0, 3, 0.5), Vector3(sin(a) * 30.0, 1.5, cos(a) * 30.0), a)
	_many(stake, at, Kit.paint(Kit.TIMBER))
	# The Second Bell's old digging, and the lid caught in the wheel ruts
	Kit.put(self, Kit.box(Vector3(2.6, 0.5, 1.6)), digging + Vector3(0, 0.2, 0.9), Color("6d5a49"), Vector3(0.3, 0.4, 0))
	for s: float in [-0.25, 0.25]:
		Kit.put(self, Kit.tube(0.09, 0.07, 0.16), digging + Vector3(s, 0.1, -0.3), Kit.BONE)
	Kit.put(self, Kit.tube(0.22, 0.22, 0.04), lid + Vector3(0, 0.08, 0), Kit.GOLD, Vector3(0.3, 0, 0.2), 0.5)


## The noticeboard, and Tanic at the mouth of Workshop lane.
func _board() -> void:
	var n := Node3D.new()
	n.position = board
	n.rotation.y = BOARD_TURN
	Still.mark(n)
	add_child(n)
	var frame: Array = []
	for s: float in [-0.95, 0.95]:
		frame.append([Kit.box(Vector3(0.16, 2.3, 0.16)), Transform3D(Basis(), Vector3(s, 1.15, 0))])
	for y: float in [0.95, 1.27, 1.59, 1.91]:
		frame.append([Kit.box(Vector3(1.8, 0.29, 0.07)), Transform3D(Basis(), Vector3(0, y, 0))])
	Kit.put(n, Kit.merge(frame), Vector3.ZERO, Color("6e5240"))
	var roof: Array = []
	for s: float in [-1.0, 1.0]:
		roof.append([Kit.box(Vector3(2.4, 0.08, 0.5)), Transform3D(Basis(Vector3.RIGHT, s * 0.55), Vector3(0, 2.4, s * 0.2))])
	Kit.put(n, Kit.merge(roof), Vector3.ZERO, Kit.THATCH)
	var papers: Array = []
	for p: Array in [[-0.5, 1.5, 0.42, 0.56, 0.06], [0.08, 1.62, 0.36, 0.44, -0.05], [0.56, 1.42, 0.4, 0.5, 0.09], [0.02, 1.08, 0.5, 0.3, -0.03]]:
		papers.append([Kit.box(Vector3(p[2], p[3], 0.02)), Transform3D(Basis(Vector3.BACK, p[4]), Vector3(p[0], p[1], 0.05))])
	Kit.put(n, Kit.merge(papers), Vector3.ZERO, Kit.BONE, Vector3.ZERO, 0.35)
	Kit.block(n, Vector3(2.1, 2.4, 0.3), Vector3(0, 1.2, 0))
	Kit.lamp(self, GameData.from_web(BOARD_AT.x - 1.7, BOARD_AT.y + 0.4))
	_stand(Folk.make("tanic", GameData.table("npc_plans").tanic.height), tanic, PI + float(GameData.npc("tanic").stops[0].face))
	Kit.block(self, Vector3(0.7, 1.9, 0.7), tanic + Vector3(0, 0.95, 0))


func _forest(hill: Vector3, half: Vector2) -> void:
	var r := RandomNumberGenerator.new()
	r.seed = 1234
	# whole trees, by square of the ground: what is behind the camera or out of the sun's reach is not drawn
	var squares: Dictionary[Vector2i, Array] = {}
	for i in 520:
		var p := Vector3(r.randf_range(-HALF + 3, HALF - 3), 0, r.randf_range(-HALF + 3, HALF - 3))
		var web := Vector2(-p.x, -p.z)
		if web.length() < 35.0 or web.distance_to(RING_AT) < 15.0 or (absf(web.x - 1.0) < 5.0 and web.y > 0.0):
			continue
		if absf(p.x - hill.x) < half.x + 3.0 and absf(p.z - hill.z) < half.y + 3.0:
			continue
		if p.distance_to(digging) < 5.0 or p.distance_to(lid) < 4.0 or foe_spots.any(func(f: Vector3) -> bool: return f.distance_to(p) < 5.0):
			continue
		var s := r.randf_range(0.8, 1.5)
		var turn := Basis(Vector3.UP, r.randf() * TAU).scaled(Vector3.ONE * s)
		# after the dice, so the rest of the forest stands where it always has
		if nodes.any(func(n: GatherNode) -> bool: return n.position.distance_to(p) < 3.5) or QuestPlaces.CLEAR.any(func(c: Vector3) -> bool: return web.distance_to(Vector2(c.x, c.y)) < c.z):
			continue
		var k := Still.square(p)
		if not squares.has(k):
			squares[k] = []
		squares[k].append(Transform3D(turn, p))
		Kit.block(self, Vector3(0.7 * s, 5, 0.7 * s), p + Vector3(0, 2.5, 0))
	var tree := SurfaceTool.new()
	tree.begin(Mesh.PRIMITIVE_TRIANGLES)
	Still.add(tree, Kit.tube(0.22, 0.38, 4.4, 7), Transform3D(Basis(), Vector3(0, 2.2, 0)), Color("453642"))
	for i in 3:
		Still.add(tree, Kit.tube(0.0, 2.3, 3.4, 8), Transform3D(Basis().scaled(Vector3.ONE * (1.0 - 0.24 * i)), Vector3(0, 4.0 + 1.9 * i, 0)), Color("4a5236"))
	var mesh := Still.finish(tree)
	for k in squares:
		var at: Array[Transform3D] = []
		at.assign(squares[k])
		_many(mesh, at, Still.plain())


func _ring() -> void:
	Kit.put(self, Kit.tube(11.0, 11.0, 0.06, 40), ring + Vector3(0, 0.03, 0), Color("6a5a63"))
	for i in 12:
		var a := TAU * i / 12.0
		var at := ring + Vector3(sin(a), 0, cos(a)) * 12.0
		Kit.put(self, Kit.box(Vector3(1.0, 1.6 + (i % 3) * 0.5, 0.7)), at + Vector3(0, 0.8, 0), Kit.STONE, Vector3(0.08, a, 0.05))
		if i % 3 == 1:
			Kit.lamp(self, ring + Vector3(sin(a), 0, cos(a)) * 10.8, 2.6)


## A lit cairn in the hills past Cookie's ring, to be seen from the wood's edge and walked to.
func _lookout() -> void:
	lookout = GameData.from_web(LOOKOUT_AT.x, LOOKOUT_AT.y)
	lookout.y = wilds.shape.height(lookout.x, lookout.z)
	for i in 4:
		Kit.put(self, Kit.box(Vector3(2.2 - i * 0.45, 0.7, 2.0 - i * 0.4)), lookout + Vector3(0, 0.25 + i * 0.65, 0), Kit.STONE, Vector3(0, i * 0.5, 0))
	Kit.block(self, Vector3(2, 3, 2), lookout + Vector3(0, 1.5, 0))
	Kit.lamp(self, lookout + Vector3(1.8, 0, 0), 4.0, 16.0)


## Somebody who stays where they are.
func _stand(who: Folk, at: Vector3, turn: float) -> void:
	who.position = at
	who.rotation.y = turn
	add_child(who)


static func figure(parent: Node3D, at: Vector3, cloth: Color, turn := 0.0) -> Node3D:
	var n := Node3D.new()
	n.position = at
	n.rotation.y = turn
	parent.add_child(n)
	Kit.put(n, Kit.tube(0.2, 0.42, 1.35, 9), Vector3(0, 0.68, 0), cloth)
	Kit.put(n, Kit.ball(0.17), Vector3(0, 1.52, 0), Color("c99a78"))
	Kit.put(n, Kit.tube(0.04, 0.25, 0.42, 8), Vector3(0, 1.66, 0.03), cloth.darkened(0.25))
	return n


func _many(mesh: Mesh, at: Array[Transform3D], look: Material) -> void:
	var mm := MultiMesh.new()
	mm.transform_format = MultiMesh.TRANSFORM_3D
	mm.mesh = mesh
	mm.instance_count = at.size()
	for i in at.size():
		mm.set_instance_transform(i, at[i])
	var n := MultiMeshInstance3D.new()
	n.multimesh = mm
	n.material_override = look
	add_child(n)
