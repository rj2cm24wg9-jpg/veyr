class_name CaveDress
extends Node3D
## What one room of a cave is dressed with and lit by, by the web game's own measure (zones/caves.ts): a lantern, crystals
## and glow-caps in the colours of its kind of rock, stalagmites, stalactites and fallen stone. Every console lays it out
## the same. It stands on the rock as it is now, so it is laid again where somebody has dug.

const LAMP := Color("ffa55a")
const PALE := Color("7fb9ff")
const TEAL := Color("45d9e6")
const AMETHYST := Color("c77dff")
const SPORE := Color("7dffc0")
const DAYLIGHT := Color("cfe0f4")
## The kinds of rock the first land's caves have (BIOMES): the air, how thick it is, what glows, how much of it.
const LOOKS := {
	"root": {"fog": Color("161c16"), "density": 0.028, "glow": [SPORE, Color("b4ff7a")], "crystals": 4, "spores": 16, "spore": SPORE},
	"crystal": {"fog": Color("141830"), "density": 0.022, "glow": [PALE, TEAL, AMETHYST], "crystals": 22, "spores": 8, "spore": TEAL},
}
const SEEN := 45.0
const STRENGTH := 0.55 ## of a lamp here to the web game's `power`, by eye against its caves

static var _glow: ShaderMaterial

var cave: CaveNet.Live
var i := 0 ## which of its rooms
var laid := false
var _dice := RandomNumberGenerator.new()
var _field: LandField
var _stood: Array[Vector3] = [] ## what already has its place


static func make(l: CaveNet.Live, p_i: int) -> CaveDress:
	var d := CaveDress.new()
	d.cave = l
	d.i = p_i
	return d


static func look(cave_id: String) -> Dictionary:
	return LOOKS[GameData.table("caves")[cave_id].biome]


func room() -> CaveNet.Room:
	return cave.rooms[i]


## Lays it all out, once the rock of the whole room is there to stand on.
func lay(land: LandSite) -> void:
	var r := room()
	# of rock that is not grown yet every single point would have to be worked out
	var lo := DeepRock.chunk_of(Vector3i(((r.at - Vector3(r.r * 1.25, 1.5, r.r * 1.25)) / DeepRock.CELL).floor()))
	var hi := DeepRock.chunk_of(Vector3i(((r.at + Vector3(r.r * 1.25, r.cap + 1.5, r.r * 1.25)) / DeepRock.CELL).ceil()))
	for x in range(lo.x, hi.x + 1):
		for y in range(lo.y, hi.y + 1):
			for z in range(lo.z, hi.z + 1):
				if not land.field.chunks.has(Vector3i(x, y, z)):
					return
	var grotto: Array[Vector3] = []
	if cave.id == GlowcapGrotto.CAVE and i == GlowcapGrotto.ROOM:
		grotto = GlowcapGrotto.places(cave, land.of_land())
		if grotto.is_empty():
			return
	for n in get_children():
		n.queue_free()
	laid = true
	_field = land.of_land()
	_stood.clear()
	for f in cave.finds:
		_stood.append(f.at)
	var ores := CaveOre.spots(cave).filter(func(o: Dictionary) -> bool: return cave.room_at(o.at) == r)
	for o: Dictionary in ores:
		_stood.append(o.at)
	var c: Dictionary = GameData.table("caves")[cave.id]
	_dice.seed = int(c.seed) * 31 + i
	var how := look(cave.id)
	var rooms := cave.rooms.size()
	if r.role == "mouth":
		_light(cave.rooms[0].at.lerp(cave.ways[0][maxi(0, cave.ways[0].size() - 3)], 0.6) + Vector3(0, 2.4, 0), DAYLIGHT, 13.0, 1.4)
	var biome: String = c.biome
	var water := CaveWater.still(r, biome, _field)
	if water:
		add_child(water)
		if r.role == "falls":
			var fall := CaveWater.fall(r, cave.rooms[0].at, biome, _field)
			add_child(fall)
			_stood.append(Vector3(fall.position.x, r.at.y, fall.position.z))
			_light(Vector3(fall.position.x, r.at.y + 1.0, fall.position.z), TEAL if biome == "crystal" else PALE, 8.0, 1.4)
	_pillar()
	if r.role == "nest":
		_nest()
	if grotto:
		_stood.append_array(grotto)
		add_child(GlowcapGrotto.make(cave, _field, grotto))
	if r.role != "secret":
		var at := _by_wall(1.1)
		if at != Vector3.INF:
			_lantern(at)
	var glows: Dictionary[String, Array] = {}
	var many := roundi(how.crystals / maxf(3.0, rooms) * (4.0 if r.role == "crystal" else 1.0) + (3.0 if r.role == "crystal" else 0.0))
	for k in many:
		var at := _by_wall(0.35, 1.4)
		if at != Vector3.INF:
			_cluster(glows, at, how.glow[_dice.randi() % how.glow.size()], _dice.randf_range(0.7, 1.4), k < 3)
	if r.role == "treasure":
		var at := _by_wall(0.4, 1.4)
		if at != Vector3.INF:
			_cluster(glows, at, Color("ffd86a"), 0.6, true)
	for o: Dictionary in ores: # glowing ore grows crystal out of its rock, in its own colour, and lights the rock round it
		var ore: Dictionary = GameData.ores[o.row.ore]
		if not ore.get("glow", false):
			continue
		var paint := Color.hex((int(ore.color) << 8) | 0xff)
		var big: bool = ore.rarity == "legendary"
		for k in 5 if big else 3:
			var a := _dice.randf() * TAU
			var by: Vector3 = o.at + Vector3(cos(a), 0, sin(a)) * _dice.randf_range(0.9, 1.4) + Vector3(0, 0.8, 0)
			by.y = _field.floor_at(by)
			if absf(by.y - r.at.y) < 1.2:
				_add(glows, "crystal_c" if k else "crystal_a", by - Vector3(0, 0.04, 0), (0.9 if big else 0.55) + _dice.randf() * 0.3, paint)
		var rich: bool = big or ore.rarity == "epic"
		_light(o.at + Vector3(0, 2.0, 0), paint, 7.0 if rich else 4.5, 1.6 if rich else 1.1)
	var caps := roundi(how.spores / maxf(3.0, rooms) * (2.0 if r.role in ["lake", "falls", "nest"] else 1.0))
	for k in caps:
		var at := _by_wall(0.4, 0.6)
		if at != Vector3.INF:
			_add(glows, "mushroom_a", at - Vector3(0, 0.02, 0), _dice.randf_range(0.7, 1.4), how.spore)
			if k == 0:
				_light(at + Vector3(0, 0.7, 0), how.spore, 4.5, 0.8)
	var stones: Dictionary[String, Array] = {}
	for k in 5:
		var at := _by_wall(_dice.randf_range(0.25, 1.3), 1.2)
		if at != Vector3.INF:
			_add(stones, "stalagmite_a" if _dice.randf() < 0.4 else "stalagmite_b", at - Vector3(0, 0.08, 0), _dice.randf_range(0.55, 1.4))
	for k in 3:
		var at := _by_wall(_dice.randf_range(0.2, 1.7), 1.2)
		if at != Vector3.INF:
			_add(stones, "rubble_a", at - Vector3(0, 0.03, 0), _dice.randf_range(0.7, 1.8))
	for k in 6:
		_hang(stones)
	_draw(glows, _shine())
	_draw(stones, CaveKit.stone())


## One column holds up each of the big dry rooms.
func _pillar() -> void:
	var r := room()
	if r.r < 5.2 or r.role in ["lake", "falls", "mouth"]:
		return
	var dice := RandomNumberGenerator.new()
	dice.seed = _dice.seed + 7
	for k in 12:
		var a := dice.randf() * TAU
		var at := r.at + Vector3(cos(a), 0, sin(a)) * r.r * 0.45 + Vector3(0, 1.4, 0)
		var size := dice.randf_range(0.9, 1.25)
		at.y = _field.floor_at(at)
		if absf(at.y - r.at.y) > 1.2 or _stood.any(func(p: Vector3) -> bool: return Vector2(p.x - at.x, p.z - at.z).length() < 2.6) \
				or cave.spawns.any(func(s: Dictionary) -> bool: return s.at.distance_to(at) < 2.0) or _in_way(at, 1.5):
			continue
		var top := at + Vector3(0, 1.5, 0)
		while top.y < at.y + r.cap + 1.5 and not _field.solid_at(top):
			top.y += 0.25
		if not _field.solid_at(top): # somebody dug the roof away
			continue
		var tall := top.y - at.y + 0.5
		var turned := Basis(Vector3.UP, dice.randf() * TAU).scaled(Vector3(size, tall / 5.2, size))
		add_child(CaveKit.many(CaveKit.shape("column_a"), CaveKit.stone(), [Transform3D(turned, at - Vector3(0, 0.1, 0))] as Array[Transform3D], SEEN))
		var body := StaticBody3D.new()
		var c := CollisionShape3D.new()
		var round := CylinderShape3D.new()
		round.radius = 0.5 * size
		round.height = tall
		c.shape = round
		body.add_child(c)
		body.position = at + Vector3(0, tall / 2.0 - 0.1, 0)
		add_child(body)
		_stood.append(at)
		return


## Silk across the walls of the spiders' room, and their eggs at its foot.
func _nest() -> void:
	var r := room()
	var webs: Array[Transform3D] = []
	for k in 7:
		var a := _dice.randf() * TAU
		var way := Vector3(cos(a), 0, sin(a))
		var up := _dice.randf_range(1.6, 3.8)
		var far := r.r * 0.5
		while far < r.r * 1.4 and not _field.solid_at(r.at + way * far + Vector3(0, up, 0)):
			far += 0.2
		var wide := _dice.randf_range(1.8, 3.6)
		var turned := Basis.from_euler(Vector3((_dice.randf() - 0.5) * 0.5, atan2(-way.x, -way.z), _dice.randf() * TAU)).scaled_local(Vector3.ONE * wide)
		webs.append(Transform3D(turned, r.at + way * (far - 0.4) + Vector3(0, up, 0)))
	var sheet := QuadMesh.new()
	_still(CaveKit.many(sheet, CaveKit.silk(), webs, SEEN))
	var eggs: Array[Transform3D] = []
	for k in 5:
		var at := _by_wall(0.6, 0.8)
		if at != Vector3.INF:
			var size := _dice.randf_range(0.32, 0.52)
			var a := _dice.randf() * TAU
			eggs.append(Transform3D(Basis.from_scale(Vector3(1, 1.15, 1) * size), at + Vector3(0, size * 0.85, 0)))
			eggs.append(Transform3D(Basis.from_scale(Vector3.ONE * 0.22), at + Vector3(cos(a) * 0.45, 0.17, sin(a) * 0.45)))
	if eggs:
		_still(CaveKit.many(Kit.ball(1.0), CaveKit.egg(), eggs, SEEN))


func _still(n: GeometryInstance3D) -> void:
	n.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	add_child(n)


func _in_way(at: Vector3, wide: float) -> bool:
	for w in cave.ways:
		for k in range(1, w.size()):
			if Geometry3D.get_closest_point_to_segment(at, w[k - 1], w[k]).distance_to(at) < wide:
				return true
	return false


## A free place on the floor `back` metres in from the wall, or INF.
func _by_wall(back: float, apart := 1.6) -> Vector3:
	var r := room()
	var a := _dice.randf() * TAU
	var way := Vector3(cos(a), 0, sin(a))
	var far := r.wide(a)
	while far > 1.5 and _field.solid_at(r.at + way * far + Vector3(0, 1.0, 0)):
		far -= 0.4
	var at := r.at + way * (far - back) + Vector3(0, 1.4, 0)
	at.y = _field.floor_at(at)
	if absf(at.y - r.at.y) > 1.2 or _stood.any(func(p: Vector3) -> bool: return Vector2(p.x - at.x, p.z - at.z).length() < apart):
		return Vector3.INF
	# nor where a way comes in
	if at.distance_to(r.at) > r.r * 0.5 and _in_way(at, 1.3):
		return Vector3.INF
	_stood.append(at)
	return at


func _add(to: Dictionary[String, Array], shape: String, at: Vector3, size: float, paint := Color.WHITE, lean := 0.0) -> void:
	if not to.has(shape):
		to[shape] = []
	to[shape].append([Transform3D(Basis.from_euler(Vector3(lean, _dice.randf() * TAU, 0)).scaled(Vector3.ONE * size), at), paint])


func _cluster(to: Dictionary[String, Array], at: Vector3, paint: Color, size: float, lit: bool) -> void:
	_add(to, "crystal_b" if size > 1.05 else "crystal_a", at - Vector3(0, 0.06 * size, 0), size, paint, _dice.randf_range(0.2, 0.45))
	for k in 3 if size > 1.0 else 2:
		var a := _dice.randf() * TAU
		var by := at + Vector3(cos(a), 0, sin(a)) * _dice.randf_range(0.35, 0.85) * size
		by.y = _field.floor_at(by + Vector3(0, 0.8, 0))
		if absf(by.y - at.y) < 0.7:
			_add(to, "crystal_c" if k % 2 else "crystal_a", by, minf(1.4, size * _dice.randf_range(0.4, 0.8)), paint)
	if lit:
		_light(at + Vector3(0, 0.9 * size, 0), paint, 5.5 + 3.5 * size, 1.5 + 0.5 * size)


func _hang(to: Dictionary[String, Array]) -> void:
	var r := room()
	var a := _dice.randf() * TAU
	var at := r.at + Vector3(cos(a), 0, sin(a)) * r.r * sqrt(_dice.randf()) * 0.85 + Vector3(0, 1.5, 0)
	var long := _dice.randf() < 0.45
	var size := _dice.randf_range(0.6, 1.4)
	while at.y < r.at.y + r.cap + 1.0:
		at.y += 0.25
		if _field.solid_at(at):
			var tall := (2.1 if long else 1.05) * size
			if at.y - r.at.y - tall > 2.7: # over a head
				_add(to, "stalactite_a" if long else "stalactite_b", at + Vector3(0, 0.3 - tall, 0), size)
			return


func _lantern(at: Vector3) -> void:
	var foot := CaveKit.many(CaveKit.boulder(), CaveKit.stone(), [Transform3D(Basis.from_scale(Vector3(0.8, 0.6, 0.8)), at - Vector3(0, 0.1, 0))] as Array[Transform3D], SEEN)
	add_child(foot)
	var lamp := Models.open("res://art/caves/lantern.glb") as Node3D
	add_child(lamp)
	lamp.position = at + Vector3(0, 0.46, 0)
	for n in Models.meshes(lamp):
		n.visibility_range_end = SEEN
	var flame := MeshInstance3D.new()
	flame.mesh = Kit.ball(0.06)
	var m := StandardMaterial3D.new()
	m.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	m.albedo_color = Color("ffd9a0")
	flame.material_override = m
	flame.position = lamp.position + Vector3(0, 0.2, 0)
	flame.visibility_range_end = SEEN
	add_child(flame)
	_light(at + Vector3(0, 1.3, 0), LAMP, 12.0, 1.7)


func _light(at: Vector3, paint: Color, reach: float, power: float) -> void:
	add_child(lamp(at, paint, reach, power))


static func lamp(at: Vector3, paint: Color, reach: float, power: float) -> OmniLight3D:
	var l := OmniLight3D.new()
	l.light_color = paint
	l.light_energy = power * STRENGTH
	l.omni_range = reach
	l.light_specular = 0.2
	l.distance_fade_enabled = true
	l.distance_fade_begin = 28.0
	l.distance_fade_length = 8.0
	l.position = at
	return l


func _draw(all: Dictionary[String, Array], paint: Material) -> void:
	for shape in all:
		var where: Array[Transform3D] = []
		for one: Array in all[shape]:
			where.append(one[0])
		var n := CaveKit.many(CaveKit.shape(shape), paint, where, SEEN)
		n.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		if paint == _glow:
			var with := MultiMesh.new()
			with.transform_format = MultiMesh.TRANSFORM_3D
			with.use_colors = true
			with.mesh = n.multimesh.mesh
			with.instance_count = where.size()
			for k in where.size():
				with.set_instance_transform(k, where[k])
				with.set_instance_color(k, all[shape][k][1])
			n.multimesh = with
		add_child(n)


static func _shine() -> ShaderMaterial:
	if _glow == null:
		_glow = ShaderMaterial.new()
		_glow.shader = load("res://shaders/cave_glow.gdshader")
	return _glow
