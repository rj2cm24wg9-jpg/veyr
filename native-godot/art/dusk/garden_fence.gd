extends RefCounted
## A pair of low hazel hurdles. Build the coloured parts once, then let
## Hearthfen's Still.join fold them into the village's existing static cells.
var _parts: Array = []


func _init() -> void:
	var stakes: Array = []
	var bands: Array = []
	var shoes: Array = []
	var caps: Array = []
	for side: float in [-1.0, 1.0]:
		var x := side * 1.25
		# Square oak posts with a flared stone foot, iron collar and copper cap.
		stakes.append(_upright(x, 0.57, 0.14, 0.16, 0.96, 4))
		shoes.append(_upright(x, 0.13, 0.19, 0.24, 0.26, 5))
		bands.append(_upright(x, 0.91, 0.16, 0.16, 0.07, 4))
		caps.append(_upright(x, 1.1, 0.038, 0.21, 0.18, 4))
		for i in range(1, 6):
			var height := 0.78 + 0.045 * sin(i * 3.7 + side)
			stakes.append(_upright(x + side * i * 0.39, height * 0.5, 0.036, 0.05, height, 5))
	_parts = [
		[Kit.merge(stakes), Color("704638")], [Kit.merge(shoes), Color("655663")],
		[Kit.merge(bands), Color("42313a")], [Kit.merge(caps), Color("bd7843")],
		[_weave(0), Color("a46a40")], [_weave(1), Color("855137")]
	]


func _upright(x: float, y: float, top: float, bottom: float, height: float, sides: int) -> Array:
	return [Kit.tube(top, bottom, height, sides), Transform3D(Basis(Vector3.UP, PI / 4), Vector3(x, y, 0))]


# Neighbouring split rods pass on opposite sides of each stake. Both faces
# are drawn so the weaving reads from the cottage as well as from the lane.
func _weave(parity: int) -> ArrayMesh:
	var strip := SurfaceTool.new()
	strip.begin(Mesh.PRIMITIVE_TRIANGLES)
	var next := 0
	for side: float in [-1.0, 1.0]:
		for row in range(parity, 6, 2):
			for face: float in [-1.0, 1.0]:
				for i in 11:
					var x := side * (1.25 + i * 0.195)
					var y := 0.13 + row * 0.107 + sin(i * 0.77 + side) * 0.025
					var z := cos(i * PI / 2 + row * PI) * 0.055
					for end: float in [-1.0, 1.0]:
						strip.set_normal(Vector3(0, 0.26, face).normalized())
						strip.add_vertex(Vector3(x, y + end * 0.043, z))
					if i > 0:
						var a := next - 2
						var b := next
						if side != face:
							a = next
							b = next - 2
						for index: int in [a, a + 1, b, b, a + 1, b + 1]:
							strip.add_index(index)
					next += 2
	return strip.commit()


func place(parent: Node3D, door: Transform3D) -> void:
	var gate := door.translated_local(Vector3(0, 0, 2.15))
	for part: Array in _parts:
		Kit.put(parent, part[0], gate.origin, part[1], gate.basis.get_euler())
