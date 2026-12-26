class_name VillageLook
extends Node3D
## Hearthfen as it is seen: houses, forge, well, market, palisade and all that lies about, cut into squares of the ground so
## that each is one draw; smoke from its chimneys; and the solid things among it that Hearthfen does not already block.
## tools/look/village.ts makes the shapes from the browser game's own builders, on the same places.

const WAITS: Array[String] = ["hand", "bowl"] ## what of the story's things is not there until it shows them

var story: Dictionary[String, MeshInstance3D] = {}
var lamplight: Lamplight
var fires: Array[OmniLight3D]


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
			story[k].visible = k not in WAITS
	# Corrin wants hide one day and copper the next, by the calendar
	Look.signs().set_shader_parameter(&"copper", float(int(Time.get_unix_time_from_system() / 86400.0) % 2))
	Look.put(self, Look.mesh("village", "signs"), Transform3D(), Look.signs()).name = "Signs"
	add_child(HearthSmoke.new(notes.smoke))
	_block(notes.solids)
	lamplight = Lamplight.new(notes.lamps, notes.glows, notes.fires)
	fires = lamplight.fires
	add_child(lamplight)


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
