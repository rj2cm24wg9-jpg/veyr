class_name DigMesher
## Surface nets: one vertex in each cell the surface passes through, joined up across every edge that crosses it. It
## gives rounded, broken rock from the same grid that cubes would, and chunks meet without seams because each reads
## the shared field. The field's own outer sides at x, y, z = 0 are left open: the village floor stands against them.
## Every swing of a pick asks for up to eight chunks of 5,000 cells, a cave for a hundred, and GDScript is slow at going
## through cells. So rock and air are told apart eight points at a time, and only the few cells on the surface looked at.

## Painted Dusk: moss, warm stone, copper, soot, rust and dark footing.
const COLORS := {
	DigField.SOIL: Color("66683f"), DigField.STONE: Color("8d8177"), DigField.COPPER: Color("b8703f"),
	DigField.COAL: Color("2b2730"), DigField.IRON: Color("8a5a48"), DigField.BEDROCK: Color("3d3644"),
}
const CORNERS: Array[Vector3i] = [
	Vector3i(0, 0, 0), Vector3i(1, 0, 0), Vector3i(0, 1, 0), Vector3i(1, 1, 0),
	Vector3i(0, 0, 1), Vector3i(1, 0, 1), Vector3i(0, 1, 1), Vector3i(1, 1, 1),
]
## The top bit of each of eight bytes: a density that has it is rock (DigField.SURFACE). Times GATHER, the eight bits lie
## side by side in the highest byte.
const ROCK := 0x80808080 << 32 | 0x80808080
const GATHER := 0x0102040810204080


## {vertices, normals, colors, indices, skins} for the points from `origin` for `span` (16 for everybody; from 6 to 29),
## in field space. `skins` are the faces the field wants drawn apart.
static func build(f: DigField, origin: Vector3i, span: int) -> Dictionary:
	var verts := PackedVector3Array()
	var normals := PackedVector3Array()
	var colors := PackedColorArray()
	var indices := PackedInt32Array()
	var skins := PackedInt32Array()
	var w := span + 1 # cells along a side: the chunk's own, and one before them that its first faces reach into
	var n := span + 2 # points along a side
	var layer := n * n
	var from := origin - Vector3i.ONE
	var d := _points(f, from, n)
	var rows := _rows(d, n)
	var ids := PackedInt32Array() # the vertex of each cell that has one
	ids.resize(w * w * w)
	var cells := PackedInt32Array() # which of the chunk's own have one, across which of three edges they have a face, rock or not
	var c := PackedInt32Array()
	c.resize(8)
	for y in w:
		for z in w:
			var r := z + n * y
			var any := rows[r] | rows[r + 1] | rows[r + n] | rows[r + n + 1]
			var all := rows[r] & rows[r + 1] & rows[r + n] & rows[r + n + 1]
			var mixed := ((any | any >> 1) ^ (all & all >> 1)) & ((1 << w) - 1) # a bit for each cell with both rock and air
			var x := -1
			while mixed:
				x += 1
				var is_it := mixed & 1
				mixed >>= 1
				if not is_it:
					continue
				var i := x + n * r
				var c0 := d[i]
				var c1 := d[i + 1]
				var c2 := d[i + layer]
				var c3 := d[i + layer + 1]
				var c4 := d[i + n]
				var c5 := d[i + n + 1]
				var c6 := d[i + layer + n]
				var c7 := d[i + layer + n + 1]
				# where the surface crosses the cell's twelve edges, all of it together
				var sum := Vector3.ZERO
				var times := 0
				var faces := 0
				if (c0 ^ c1) & 128: sum += Vector3((127.5 - c0) / (c1 - c0), 0.0, 0.0); times += 1; faces = 1
				if (c2 ^ c3) & 128: sum += Vector3((127.5 - c2) / (c3 - c2), 1.0, 0.0); times += 1
				if (c4 ^ c5) & 128: sum += Vector3((127.5 - c4) / (c5 - c4), 0.0, 1.0); times += 1
				if (c6 ^ c7) & 128: sum += Vector3((127.5 - c6) / (c7 - c6), 1.0, 1.0); times += 1
				if (c0 ^ c2) & 128: sum += Vector3(0.0, (127.5 - c0) / (c2 - c0), 0.0); times += 1; faces |= 2
				if (c1 ^ c3) & 128: sum += Vector3(1.0, (127.5 - c1) / (c3 - c1), 0.0); times += 1
				if (c4 ^ c6) & 128: sum += Vector3(0.0, (127.5 - c4) / (c6 - c4), 1.0); times += 1
				if (c5 ^ c7) & 128: sum += Vector3(1.0, (127.5 - c5) / (c7 - c5), 1.0); times += 1
				if (c0 ^ c4) & 128: sum += Vector3(0.0, 0.0, (127.5 - c0) / (c4 - c0)); times += 1; faces |= 4
				if (c1 ^ c5) & 128: sum += Vector3(1.0, 0.0, (127.5 - c1) / (c5 - c1)); times += 1
				if (c2 ^ c6) & 128: sum += Vector3(0.0, 1.0, (127.5 - c2) / (c6 - c2)); times += 1
				if (c3 ^ c7) & 128: sum += Vector3(1.0, 1.0, (127.5 - c3) / (c7 - c3)); times += 1
				var at := x + w * (z + w * y)
				ids[at] = verts.size()
				if faces and x > 0 and y > 0 and z > 0:
					cells.append(at << 4 | faces << 1 | c0 >> 7)
				var p := Vector3i(from.x + x, from.y + y, from.z + z)
				verts.append((Vector3(p) + sum / times) * DigField.CELL)
				var a := c0 - c7
				var b := c1 - c6
				var e := c2 - c5
				var g := c3 - c4
				normals.append(Vector3(a - b + e - g, a + b - e - g, a + b + e + g).normalized())
				c[0] = c0
				c[1] = c1
				c[2] = c2
				c[3] = c3
				c[4] = c4
				c[5] = c5
				c[6] = c6
				c[7] = c7
				colors.append(f.paint(p, c))
	# a face stands across an edge from rock to air, between the four cells round that edge: all of them have a vertex
	var step: Array[int] = [1, w * w, w]
	for q in cells:
		var i := q >> 4
		var here := q & 1
		for a in 3:
			if not q & 2 << a:
				continue
			var u := step[(a + 1) % 3]
			var v := step[(a + 2) % 3]
			var to := indices
			if f.skinned:
				var p := from + Vector3i(i % w, i / (w * w), i / w % w)
				var next := p + CORNERS[1 << a]
				if f.skin(p, next) if here else f.skin(next, p):
					to = skins
			if here:
				to.append(ids[i - v])
				to.append(ids[i - u - v])
				to.append(ids[i - u])
				to.append(ids[i - v])
				to.append(ids[i - u])
				to.append(ids[i])
			else:
				to.append(ids[i])
				to.append(ids[i - u])
				to.append(ids[i - u - v])
				to.append(ids[i])
				to.append(ids[i - u - v])
				to.append(ids[i - v])
	return {"vertices": verts, "normals": normals, "colors": colors, "indices": indices, "skins": skins}


## The densities of `n` points a side from `from`: x first, then z, then y. Outside the field there is air.
static func _points(f: DigField, from: Vector3i, n: int) -> PackedByteArray:
	var size := f.size
	if from == Vector3i.ZERO and size == Vector3i.ONE * n:
		return f.density
	var low := clampi(from.x, 0, size.x)
	var high := clampi(from.x + n, 0, size.x)
	var air := PackedByteArray()
	air.resize(n)
	air.fill(0)
	var before := air.slice(0, low - from.x)
	var after := air.slice(0, from.x + n - high)
	var out := PackedByteArray()
	for y in range(from.y, from.y + n):
		for z in range(from.z, from.z + n):
			if y < 0 or y >= size.y or z < 0 or z >= size.z:
				out.append_array(air)
				continue
			var row := size.x * (z + size.z * y)
			out.append_array(before)
			out.append_array(f.density.slice(row + low, row + high))
			out.append_array(after)
	return out


## Which points of each row are rock: a bit each, the lowest for the first.
static func _rows(d: PackedByteArray, n: int) -> PackedInt32Array:
	var out := PackedInt32Array()
	out.resize(n * n)
	for r in n * n:
		var bits := 0
		for x in range(0, n, 8):
			x = mini(x, n - 8) # the last eight may hold some of those before once more
			bits |= (((d.decode_u64(r * n + x) & ROCK) >> 7) * GATHER >> 56 & 255) << x
		out[r] = bits
	return out
