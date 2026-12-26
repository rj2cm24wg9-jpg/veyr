class_name DeepWindow
extends DigField
## One chunk of the deep and a point of its neighbours all round, as a small field DigMesher can draw. Made and drawn on
## a thread: it is given copies, and shares nothing.

const SIDE := DeepRock.SPAN + 2

var shift: Vector3i ## this window's first point, in the deep's own points


func _init() -> void:
	super(Vector3i.ONE * SIDE, 0, 0)


## Called by DigField's own _init: there is no hill to raise here.
func generate() -> void:
	density.resize(SIDE * SIDE * SIDE)
	material.resize(SIDE * SIDE * SIDE)


## `around` is the 27 chunks from c - 1 to c + 1, x first, then z, then y: [density, material] of each.
static func cut(c: Vector3i, around: Array) -> DeepWindow:
	var w := DeepWindow.new()
	w.shift = c * DeepRock.SPAN - Vector3i.ONE
	var d := PackedByteArray()
	var m := PackedByteArray()
	for y in SIDE:
		for z in SIDE:
			var row := 9 * _which(y) + 3 * _which(z)
			var at := DeepRock.SPAN * (((z - 1) & 15) + DeepRock.SPAN * ((y - 1) & 15))
			for part: Array in [[row, 15, 16], [row + 1, 0, 16], [row + 2, 0, 1]]:
				d.append_array(around[part[0]][0].slice(at + part[1], at + part[2]))
				m.append_array(around[part[0]][1].slice(at + part[1], at + part[2]))
	w.density = d
	w.material = m
	return w


static func _which(n: int) -> int:
	return 0 if n == 0 else (2 if n == SIDE - 1 else 1)


## {arrays, faces}, or {} where no surface passes. Vertices are from the window's first point, in metres.
func draw() -> Dictionary:
	var m := DigMesher.build(self, Vector3i.ONE, DeepRock.SPAN)
	if m.indices.is_empty():
		return {}
	var arrays: Array = []
	arrays.resize(Mesh.ARRAY_MAX)
	arrays[Mesh.ARRAY_VERTEX] = m.vertices
	arrays[Mesh.ARRAY_NORMAL] = m.normals
	arrays[Mesh.ARRAY_COLOR] = m.colors
	arrays[Mesh.ARRAY_INDEX] = m.indices
	var faces := PackedVector3Array()
	faces.resize(m.indices.size())
	for i in m.indices.size():
		faces[i] = m.vertices[m.indices[i]]
	return {"arrays": arrays, "faces": faces}


## Alpha is how much of its own light the rock gives: 1 for none (deep_rock.gdshader).
func paint(p: Vector3i, c: PackedInt32Array) -> Color:
	var sum := Color(0, 0, 0)
	var n := 0
	var glow := 0.0
	for k in 8:
		if c[k] < SURFACE:
			continue
		var at := p + DigMesher.CORNERS[k]
		var m := material[index(at)]
		if m == DeepRock.STONE:
			sum += DeepRock.LAYERS[DeepRock.layer_of(at.y + shift.y)].tint
		elif DeepRock.COLORS.has(m):
			sum += DeepRock.COLORS[m]
			if m in DeepRock.GLOWS:
				glow += 1.0
		else:
			sum += DigMesher.COLORS[m]
		n += 1
	sum = sum / n
	# by the place in the world, so two chunks agree where they meet
	var tone := 0.88 + 0.24 * float(absi(hash(p + shift)) % 1000) / 1000.0
	return Color(sum.r * tone, sum.g * tone, sum.b * tone, 1.0 - glow / n)
