class_name VillageLook
extends Node3D
## Hearthfen as it is seen: houses, forge, well, market, palisade and all that lies about, cut into squares of the ground so
## that each is one draw; smoke from its chimneys; and the solid things among it that Hearthfen does not already block.
## tools/look/village.ts makes the shapes from the browser game's own builders, on the same places.

const PUFFS := 9

var story: Dictionary[String, MeshInstance3D] = {}


func _init() -> void:
	name = "VillageLook"
	for k: String in Look.shapes("village"):
		if k.begins_with("hearthfen_"):
			Look.put(self, Look.mesh("village", k), Transform3D(), Look.fabric())
	var notes: Dictionary = (load("res://art/world/village.json") as JSON).data
	# what the story shows or hides: the second bowl, the hand on the bell, the old digging, the lid in the ruts
	for k: String in notes.story:
		var p: Array = notes.story[k]
		if k != "stool":
			story[k] = Look.put(self, Look.mesh("village", "bell_" + k), Transform3D(Basis(Vector3.UP, p[3]), Vector3(p[0], p[1], p[2])), Look.fabric())
			story[k].name = "Bell_" + k
	_smoke(notes.smoke)
	_block(notes.solids)
	_lamps(notes.lamps)
	for p: Array in notes.fires:
		Kit.light(self, Vector3(p[0], p[1] + 0.3, p[2]), 3.0, 14.0, &"fires")


## Every lantern of the village with the glow round it. scripts/world/painted_dusk.gd lights them after dark.
func _lamps(places: Array) -> void:
	var mm := MultiMesh.new()
	mm.transform_format = MultiMesh.TRANSFORM_3D
	mm.mesh = QuadMesh.new()
	mm.instance_count = places.size()
	for i in places.size():
		var at := Vector3(places[i][0], places[i][1], places[i][2])
		mm.set_instance_transform(i, Transform3D(Basis(), at))
		Kit.light(self, at, 2.2, 12.0, &"lamps")
	var n := Look.shown(mm, Look.material("halo"))
	n.name = "Halos"
	n.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	n.visibility_range_end = 220.0
	add_child(n)


func _smoke(chimneys: Array) -> void:
	var mm := MultiMesh.new()
	mm.transform_format = MultiMesh.TRANSFORM_3D
	mm.use_custom_data = true
	mm.mesh = QuadMesh.new()
	mm.instance_count = chimneys.size() * PUFFS
	for i in mm.instance_count:
		var c: Array = chimneys[i / PUFFS]
		mm.set_instance_transform(i, Transform3D(Basis(), Vector3(c[0], c[1], c[2])))
		mm.set_instance_custom_data(i, Color(float(i % PUFFS) / PUFFS + 0.137 * (i / PUFFS), fposmod(i * 0.618, 1.0), 0, 0))
	mm.custom_aabb = AABB(Vector3(-40, 0, -40), Vector3(80, 20, 80))
	var n := Look.shown(mm, Look.material("smoke"))
	n.name = "Smoke"
	n.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	n.visibility_range_end = 140.0
	add_child(n)


## Barrels, carts, tables, fences: one body with a shape for each. Rows are [x, z, radius] or [x, z, width, depth, turn], and
## a height where it is not 1.4 m.
func _block(rows: Array) -> void:
	var body := StaticBody3D.new()
	body.name = "Solids"
	body.collision_mask = 0
	for r: Array in rows:
		var at := Vector2(r[0], r[1])
		if at.length() > 28.4 or Hearthfen.blocked(at):
			continue
		var high: float = r[5] if r.size() > 5 else 1.4
		var c := CollisionShape3D.new()
		if r.size() == 3:
			var s := CylinderShape3D.new()
			s.radius = r[2]
			s.height = high
			c.shape = s
		else:
			var b := BoxShape3D.new()
			b.size = Vector3(r[2], high, r[3])
			c.shape = b
			c.rotation.y = r[4]
		c.position = Vector3(at.x, high / 2.0, at.y)
		body.add_child(c)
	add_child(body)
