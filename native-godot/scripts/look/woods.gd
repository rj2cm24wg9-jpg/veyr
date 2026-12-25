class_name Woods
## Which trees and undergrowth stand on which square of the ground. Where each tree stands is not decided here.

const KINDS := {
	"oak": ["oak_0", "oak_1", "oak_2", "oak_3"], "beech": ["beech_0", "beech_1", "beech_2"], "pine": ["pine_0", "pine_1", "pine_2", "pine_3"],
	"young": ["young_0", "young_1", "young_2"], "snag": ["snag_0"],
}
## The shapes are full-grown, 13 to 17 m; the places were laid out for trees of about 10.
const SIZE := {"oak": 0.72, "beech": 0.85, "pine": 0.85, "young": 1.0, "snag": 0.8}
const SUNK := 0.12 ## a trunk stands in the ground, not on it


## The two kinds of a square: pines on some hills, oak and birch between them.
static func kinds(square: Vector2i) -> Array[String]:
	var r := RandomNumberGenerator.new()
	r.seed = hash(square) + 77
	var belt := sin(square.x * 0.55 + 1.3) + sin(square.y * 0.47 + square.x * 0.21)
	var main := "pine" if belt > 0.55 else ("beech" if belt < -0.75 else "oak")
	var other: String = {"pine": ["young", "pine", "snag"], "beech": ["oak", "young", "beech"], "oak": ["beech", "oak", "young"]}[main][r.randi() % 3]
	var out: Array[String] = []
	for k: String in [main, other]:
		out.append(KINDS[k][r.randi() % (KINDS[k] as Array).size()])
	return out


static func size(shape: String) -> float:
	return SIZE[shape.get_slice("_", 0)]


## The trees of a square, near enough to matter.
static func stand(square: Vector2i, at: Array[Transform3D]) -> Stand:
	var two := kinds(square)
	var out: Array = []
	for k in 2:
		var mine: Array[Transform3D] = []
		var s := size(two[k])
		for i in at.size():
			if (1 if i % 3 == 2 else 0) == k:
				# a turn of its own where the place gives none
				var turn := Basis(Vector3.UP, float(absi(hash(at[i].origin)) % 628) / 100.0)
				mine.append(Transform3D(at[i].basis * turn.scaled(Vector3.ONE * s), at[i].origin - Vector3(0, SUNK, 0)))
		out.append([mine, range(3).map(func(d: int) -> Mesh: return Look.mesh("trees", "%s_%d" % [two[k], d]))])
	return Stand.make(out, true)


## A MultiMesh buffer as places.
static func places(buffer: PackedFloat32Array) -> Array[Transform3D]:
	var out: Array[Transform3D] = []
	for i in range(0, buffer.size(), 12):
		var b := buffer.slice(i, i + 12)
		out.append(Transform3D(Vector3(b[0], b[4], b[8]), Vector3(b[1], b[5], b[9]), Vector3(b[2], b[6], b[10]), Vector3(b[3], b[7], b[11])))
	return out


## Trees far off: the coarsest shape, one kind to a square. `buffer` holds places as a MultiMesh does.
static func far(square: Vector2i, buffer: PackedFloat32Array) -> MultiMeshInstance3D:
	var kind := kinds(square)[0]
	var s := size(kind)
	var b := buffer.duplicate()
	for i in b.size():
		if i % 4 != 3:
			b[i] *= s
	var mm := MultiMesh.new()
	mm.transform_format = MultiMesh.TRANSFORM_3D
	mm.mesh = Look.mesh("trees", kind + "_2")
	mm.instance_count = b.size() / 12
	mm.buffer = b
	var n := Look.shown(mm, Look.grown())
	n.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	return n


## Bushes, ferns, stones and flowers: one kind of bed to a square.
static func beds(square: Vector2i, at: Array[Transform3D], wooded: bool) -> Stand:
	var which := posmod(hash(square), 5) if wooded else 5 + posmod(hash(square), 3)
	return Stand.make([[at, [Look.mesh("beds", "bed_%d_0" % which), Look.mesh("beds", "bed_%d_1" % which)]]], false)
