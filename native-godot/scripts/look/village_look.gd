class_name VillageLook
extends Node3D
## Hearthfen as it is seen: houses, forge, well, market, palisade and all that lies about, cut into squares of the ground so
## that each is one draw; smoke from its chimneys; and the solid things among it that Hearthfen does not already block.
## tools/look/village.ts makes the shapes from the browser game's own builders, on the same places.

const PUFFS := 9


func _init() -> void:
	name = "VillageLook"
	for k: String in Look.shapes("village"):
		if k.begins_with("hearthfen_"):
			Look.put(self, Look.mesh("village", k), Transform3D(), Look.fabric())
	var notes: Dictionary = (load("res://art/world/village.json") as JSON).data
	_smoke(notes.smoke)
	_block(notes.solids)
	for p: Array in notes.lamps:
		Kit.light(self, Vector3(p[0], p[1], p[2]))
	for p: Array in notes.fires:
		Kit.light(self, Vector3(p[0], p[1] + 0.3, p[2]), 3.0)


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


## Barrels, carts, tables, fences: one body with a shape for each. Rows are [x, z, radius] or [x, z, width, depth, turn].
func _block(rows: Array) -> void:
	var body := StaticBody3D.new()
	body.name = "Solids"
	body.collision_mask = 0
	for r: Array in rows:
		var at := Vector2(r[0], r[1])
		if at.length() > 28.4 or Hearthfen.blocked(at):
			continue
		var c := CollisionShape3D.new()
		if r.size() == 3:
			var s := CylinderShape3D.new()
			s.radius = r[2]
			s.height = 1.4
			c.shape = s
		else:
			var b := BoxShape3D.new()
			b.size = Vector3(r[2], 1.4, r[3])
			c.shape = b
			c.rotation.y = r[4]
		c.position = Vector3(at.x, 0.7, at.y)
		body.add_child(c)
	add_child(body)
