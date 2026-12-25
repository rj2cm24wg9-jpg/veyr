class_name DigMesher
## Surface nets: one vertex in each cell the surface passes through, joined up across every edge that crosses it. It
## gives rounded, broken rock from the same grid that cubes would, and chunks meet without seams because each reads
## the shared field. The field's own outer sides at x, y, z = 0 are left open: the village floor stands against them.

## Painted Dusk: moss, warm stone, copper, soot, rust and dark footing.
const COLORS := {
	DigField.SOIL: Color("66683f"), DigField.STONE: Color("8d8177"), DigField.COPPER: Color("b8703f"),
	DigField.COAL: Color("2b2730"), DigField.IRON: Color("8a5a48"), DigField.BEDROCK: Color("3d3644"),
}
const CORNERS: Array[Vector3i] = [
	Vector3i(0, 0, 0), Vector3i(1, 0, 0), Vector3i(0, 1, 0), Vector3i(1, 1, 0),
	Vector3i(0, 0, 1), Vector3i(1, 0, 1), Vector3i(0, 1, 1), Vector3i(1, 1, 1),
]
const EDGES: Array[Vector2i] = [
	Vector2i(0, 1), Vector2i(2, 3), Vector2i(4, 5), Vector2i(6, 7), Vector2i(0, 2), Vector2i(1, 3),
	Vector2i(4, 6), Vector2i(5, 7), Vector2i(0, 4), Vector2i(1, 5), Vector2i(2, 6), Vector2i(3, 7),
]


## {vertices, normals, colors, indices} for the points from `origin` for `span`, in field space.
static func build(f: DigField, origin: Vector3i, span: int) -> Dictionary:
	var verts := PackedVector3Array()
	var normals := PackedVector3Array()
	var colors := PackedColorArray()
	var indices := PackedInt32Array()
	var w := span + 1
	var ids := PackedInt32Array()
	ids.resize(w * w * w)
	ids.fill(-1)
	var c := PackedInt32Array()
	c.resize(8)
	var size := f.size
	var d := f.density
	var row := size.x
	var layer := size.x * size.z
	var S := DigField.SURFACE
	var cells: Array[Vector3i] = [] # the few cells the surface passes through
	for y in w:
		for z in w:
			for x in w:
				var p := Vector3i(origin.x + x - 1, origin.y + y - 1, origin.z + z - 1)
				if p.x >= 0 and p.y >= 0 and p.z >= 0 and p.x < size.x - 1 and p.y < size.y - 1 and p.z < size.z - 1:
					# most cells are all rock or all air: one comparison chain drops those
					var i := p.x + row * p.z + layer * p.y
					var rock := d[i] >= S
					if (d[i + 1] >= S) == rock and (d[i + layer] >= S) == rock and (d[i + row] >= S) == rock and (d[i + layer + 1] >= S) == rock and (d[i + row + 1] >= S) == rock and (d[i + row + layer] >= S) == rock and (d[i + row + layer + 1] >= S) == rock:
						continue
				var mask := 0
				for k in 8:
					c[k] = f.at(p + CORNERS[k])
					if c[k] >= S:
						mask |= 1 << k
				if mask == 0 or mask == 255:
					continue
				var sum := Vector3.ZERO
				var n := 0
				for e in EDGES:
					if (c[e.x] >= DigField.SURFACE) != (c[e.y] >= DigField.SURFACE):
						var t := (DigField.SURFACE - 0.5 - c[e.x]) / float(c[e.y] - c[e.x])
						sum += Vector3(CORNERS[e.x]).lerp(Vector3(CORNERS[e.y]), t)
						n += 1
				ids[x + w * (z + w * y)] = verts.size()
				if x > 0 and y > 0 and z > 0:
					cells.append(Vector3i(x, y, z))
				verts.append((Vector3(p) + sum / n) * DigField.CELL)
				normals.append(Vector3(
					c[0] + c[2] + c[4] + c[6] - c[1] - c[3] - c[5] - c[7],
					c[0] + c[1] + c[4] + c[5] - c[2] - c[3] - c[6] - c[7],
					c[0] + c[1] + c[2] + c[3] - c[4] - c[5] - c[6] - c[7]).normalized())
				colors.append(_paint(f, p, c))
	var axes: Array[Vector3i] = [Vector3i(1, 0, 0), Vector3i(0, 1, 0), Vector3i(0, 0, 1)]
	var step: Array[int] = [1, w * w, w]
	# an edge that crosses the surface always has a vertex in its own cell, so only those cells have faces to draw
	for q in cells:
		var i := q.x + w * (q.z + w * q.y)
		var p := origin + q - Vector3i.ONE
		var here := f.at(p) >= S
		for a in 3:
			if (f.at(p + axes[a]) >= S) == here:
				continue
			var u := step[(a + 1) % 3]
			var v := step[(a + 2) % 3]
			if here:
				indices.append_array([ids[i - v], ids[i - u - v], ids[i - u], ids[i - v], ids[i - u], ids[i]])
			else:
				indices.append_array([ids[i], ids[i - u], ids[i - u - v], ids[i], ids[i - u - v], ids[i - v]])
	return {"vertices": verts, "normals": normals, "colors": colors, "indices": indices}


static func _paint(f: DigField, p: Vector3i, c: PackedInt32Array) -> Color:
	var sum := Color(0, 0, 0)
	var n := 0
	for k in 8:
		if c[k] >= DigField.SURFACE:
			sum += COLORS[f.material[f.index(p + CORNERS[k])]]
			n += 1
	sum = sum / n
	# a little unevenness in the brush, the same every time the chunk is drawn
	var tone := 0.88 + 0.24 * float(absi(hash(p)) % 1000) / 1000.0
	# the sky's light does not follow a tunnel in: rock under the first surface goes toward soot
	var deep := f.tops[clampi(p.x, 0, f.size.x - 1) + f.size.x * clampi(p.z, 0, f.size.z - 1)] - p.y
	tone *= lerpf(1.0, 0.34, smoothstep(2.0, 9.0, deep))
	return Color(sum.r * tone, sum.g * tone, sum.b * tone)
