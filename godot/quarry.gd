extends RefCounted

# One 16 x 1 x 16 stratum. A mined cell and one mat_stone are the same
# transaction. Only the holes are serialized, never a second mutable balance.
const SIDE := 16
const COUNT := SIDE * SIDE
var holes := {}

func solid(x: int, z: int) -> bool:
	return x >= 0 and z >= 0 and x < SIDE and z < SIDE and not holes.has(x + z * SIDE)

func mine(x: int, z: int) -> bool:
	if not solid(x, z):
		return false
	holes[x + z * SIDE] = true
	return true

func save_to(path: String) -> bool:
	var file := FileAccess.open(path + ".tmp", FileAccess.WRITE)
	if not file:
		return false
	var payload := JSON.stringify({"version": 1, "holes": holes.keys()})
	var written := file.store_string(payload)
	file.flush()
	var ok := file.get_error() == OK
	file.close()
	# Confirm the entire temporary payload before replacing the last good file.
	if not written or not ok or FileAccess.get_file_as_string(path + ".tmp") != payload:
		return false
	return DirAccess.rename_absolute(path + ".tmp", path) == OK

func restore(path: String) -> bool:
	var data = JSON.parse_string(FileAccess.get_file_as_string(path))
	if not data is Dictionary or data.get("version") != 1 or not data.get("holes") is Array:
		return false
	var next := {}
	for id in data.holes:
		if typeof(id) != TYPE_FLOAT or id < 0 or id >= COUNT or int(id) != id or next.has(int(id)):
			return false
		next[int(id)] = true
	holes = next
	return true

# Same visible surfaces in both modes. Greedy merges adjacent coplanar
# rectangles. The reference path emits one quad per exposed voxel face.
func build(greedy: bool) -> ArrayMesh:
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	if holes.size() == COUNT:
		return ArrayMesh.new()
	var size := Vector3i(SIDE, 1, SIDE)
	for axis in 3:
		var u := (axis + 1) % 3
		var v := (axis + 2) % 3
		for signum in [-1, 1]:
			var n := Vector3i.ZERO
			n[axis] = signum
			for layer in size[axis]:
				var mask := {}
				for j in size[v]:
					for i in size[u]:
						var a := Vector3i.ZERO
						a[axis] = layer
						a[u] = i
						a[v] = j
						var b := a + n
						if solid(a.x, a.z) and (b.y != 0 or not solid(b.x, b.z)):
							mask[Vector2i(i,j)] = a
				for pos in mask.keys():
					if not mask.has(pos):
						continue
					var width := 1
					var height := 1
					while greedy and mask.has(pos + Vector2i(width,0)):
						width += 1
					while greedy:
						var full := true
						for dx in width:
							if not mask.has(pos + Vector2i(dx,height)):
								full = false
								break
						if not full:
							break
						height += 1
					var p := Vector3(mask[pos])
					if signum > 0:
						p[axis] += 1
					for dy in height:
						for dx in width:
							mask.erase(pos + Vector2i(dx,dy))
					var du := Vector3.ZERO
					var dv := Vector3.ZERO
					du[u] = width
					dv[v] = height
					st.set_normal(Vector3(n))
					for k in ([0,2,1,0,3,2] if signum > 0 else [0,1,2,0,2,3]):
						st.add_vertex([p,p+du,p+du+dv,p+dv][k])
	return st.commit()
