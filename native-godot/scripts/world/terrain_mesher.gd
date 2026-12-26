class_name TerrainMesher
## Turns a square of a shape into mesh arrays, tree places and heights for a collider. No nodes and no renderer, so all of
## it may run on a worker thread. Every square has the same number of cells whatever its size: that is the level of detail.

const CELLS := 32
const TREES_UP_TO := 128.0


## Mesh arrays with their origin at the square's low corner, or empty where there is nothing to draw.
static func arrays(shape: WildsShape, x0: float, z0: float, size: float) -> Array:
	if shape.hidden(x0, z0, size):
		return []
	var step := size / CELLS
	var w := CELLS + 3 # one more all round, for the normals
	var h := PackedFloat32Array()
	h.resize(w * w)
	for j in w:
		for i in w:
			h[j * w + i] = shape.height(x0 + (i - 1) * step, z0 + (j - 1) * step)
	var n := CELLS + 1
	var at := PackedVector3Array()
	var up := PackedVector3Array()
	var tint := PackedColorArray()
	at.resize(n * n)
	up.resize(n * n)
	tint.resize(n * n)
	for j in n:
		for i in n:
			var k := (j + 1) * w + i + 1
			var v := j * n + i
			var normal := Vector3(h[k - 1] - h[k + 1], 2.0 * step, h[k - w] - h[k + w]).normalized()
			at[v] = Vector3(i * step, h[k], j * step)
			up[v] = normal
			tint[v] = shape.color(x0 + i * step, z0 + j * step, h[k], normal.y)
	var order := PackedInt32Array()
	for j in CELLS:
		for i in CELLS:
			if shape.hidden(x0 + i * step, z0 + j * step, step):
				continue
			var a := j * n + i
			order.append_array([a, a + 1, a + n + 1, a, a + n + 1, a + n])
	# a skirt hangs from each edge, so that a coarser neighbour never shows a crack
	var drop := Vector3(0, step * 1.5, 0)
	for side in 4:
		for i in CELLS:
			var a: int = [i, CELLS * n + i, i * n, i * n + CELLS][side]
			var b: int = a + (1 if side < 2 else n)
			if shape.hidden(x0 + minf(at[a].x, size - step), z0 + minf(at[a].z, size - step), step):
				continue
			var c := at.size()
			for v: int in [a, b]:
				at.append(at[v] - drop)
				up.append(up[v])
				tint.append(tint[v])
			# facing outward: edges 0 and 3 run one way round the square, 1 and 2 the other
			if side == 0 or side == 3:
				order.append_array([a, c, c + 1, a, c + 1, b])
			else:
				order.append_array([a, c + 1, c, a, b, c + 1])
	var out := []
	out.resize(Mesh.ARRAY_MAX)
	out[Mesh.ARRAY_VERTEX] = at
	out[Mesh.ARRAY_NORMAL] = up
	out[Mesh.ARRAY_COLOR] = tint
	out[Mesh.ARRAY_INDEX] = order
	return out


## The MultiMesh buffer for the trees of a square: one place for each whole tree (see `tree`).
static func trees(shape: WildsShape, x0: float, z0: float, size: float) -> PackedFloat32Array:
	var out := PackedFloat32Array()
	if size <= TREES_UP_TO:
		var n := roundi(size / WildsShape.TREE_CELL)
		var first := Vector2i(roundi(x0 / WildsShape.TREE_CELL), roundi(z0 / WildsShape.TREE_CELL))
		for j in n:
			for i in n:
				for t in shape.trees(first + Vector2i(i, j)):
					var p := Vector3(t.x - x0, t.y, t.z - z0)
					out.append_array([t.w, 0.0, 0.0, p.x, 0.0, t.w, 0.0, p.y, 0.0, 0.0, t.w, p.z])
	return out


## A whole tree in one mesh, so a square's wood is one draw call: three crowns near by, one tall one far off.
static func tree(near: bool) -> ArrayMesh:
	var s := SurfaceTool.new()
	s.begin(Mesh.PRIMITIVE_TRIANGLES)
	var bark := Color("453642")
	var leaf := Color("4a5236")
	if near:
		Still.add(s, Kit.tube(0.22, 0.38, 4.4, 6), Transform3D(Basis(), Vector3(0, 2.0, 0)), bark)
		for k in 3:
			Still.add(s, Kit.tube(0.0, 2.3, 3.4, 8), Transform3D(Basis().scaled(Vector3.ONE * (1.0 - 0.24 * k)), Vector3(0, 4.0 + 1.9 * k, 0)), leaf)
	else:
		Still.add(s, Kit.tube(0.22, 0.38, 4.4, 3), Transform3D(Basis(), Vector3(0, 2.0, 0)), bark)
		Still.add(s, Kit.tube(0.0, 2.3, 3.4, 5), Transform3D(Basis().scaled(Vector3(1.0, 2.1, 1.0)), Vector3(0, 5.9, 0)), leaf)
	return Still.finish(s)


## Heights a metre apart for a HeightMapShape3D, row by row.
static func heights(shape: WildsShape, x0: float, z0: float) -> PackedFloat32Array:
	var n := CELLS + 1
	var h := PackedFloat32Array()
	h.resize(n * n)
	for j in n:
		for i in n:
			h[j * n + i] = shape.height(x0 + i, z0 + j)
	return h
