class_name LandWindow
extends DeepWindow
## One chunk of the rock under a land. Where the column is open it draws the ground there too, as a surface apart, its
## skin: in the very shape, shading and colours the land's own mesh would have there, so nobody sees where one ends and
## the other begins. Where the column is closed that mesh is still whole, and only rock is drawn here.

var land: CaveLand
var _high := PackedFloat32Array() ## the ground a metre apart, from two metres before the chunk: 13 by 13
var _x0 := 0
var _z0 := 0


func _init(p_land: CaveLand, open: bool) -> void:
	super()
	land = p_land
	skinned = open


func fill(c: Vector3i, around: Array) -> DeepWindow:
	super(c, around)
	if skinned:
		_x0 = c.x * 8 - 2
		_z0 = c.z * 8 - 2
		_high.resize(169)
		for j in 13:
			for i in 13:
				_high[j * 13 + i] = land.height(_x0 + i, _z0 + j)
	else:
		# rock right up, so no surface is found where the ground ends
		for i in material.size():
			if material[i] >= DeepRock.HELD_SKY:
				density[i] = 255
				material[i] = DeepRock.BEDROCK
	return self


## Ground nobody has changed, against the open air. A stone somebody laid is never that.
func skin(solid: Vector3i, open: Vector3i) -> bool:
	return material[index(open)] >= DeepRock.HELD_SKY and material[index(solid)] != DeepRock.RUBBLE


## As DeepWindow draws it, and `skin`: the arrays of the ground's own surface, where there is any.
func draw() -> Dictionary:
	if not skinned:
		return super()
	var m := DigMesher.build(self, Vector3i.ONE, DeepRock.SPAN)
	if m.indices.is_empty() and m.skins.is_empty():
		return {}
	var vertices: PackedVector3Array = m.vertices
	var used := PackedByteArray()
	used.resize(vertices.size())
	for i: int in m.skins:
		used[i] = 1
	for i in vertices.size():
		if used[i] and _untouched(vertices[i]):
			vertices[i].y = _ground(vertices[i])[0] - shift.y * CELL
	var out := {"faces": _faces(vertices, m.indices) + _faces(vertices, m.skins)}
	if not m.indices.is_empty():
		var a := _only(m.indices, vertices.size())
		out.arrays = _arrays(_pick(vertices, a[1]), _pick(m.normals, a[1]), _pick_colors(m.colors, a[1]), a[0])
	if not m.skins.is_empty():
		var a := _only(m.skins, vertices.size())
		var at := _pick(vertices, a[1])
		var normals := PackedVector3Array()
		var colors := PackedColorArray()
		for v in at:
			var g := _ground(v)
			normals.append(g[1])
			colors.append(g[2])
		out.skin = _arrays(at, normals, colors, a[0])
	return out


## Is everything open round a vertex still the sky?
func _untouched(v: Vector3) -> bool:
	var p := Vector3i((v / CELL).floor())
	for o in DigMesher.CORNERS:
		var i := index(p + o)
		if density[i] < SURFACE and material[i] < DeepRock.HELD_SKY:
			return false
	return true


## [height, normal, colour] of the land's own mesh over or under a vertex.
func _ground(v: Vector3) -> Array:
	var x := v.x + shift.x * CELL - _x0
	var z := v.z + shift.z * CELL - _z0
	var i := clampi(floori(x), 1, 10)
	var j := clampi(floori(z), 1, 10)
	var u := clampf(x - i, 0.0, 1.0)
	var w := clampf(z - j, 0.0, 1.0)
	# each metre is two triangles, cut from its low corner to its high one
	var far := Vector2i(i + 1, j) if u > w else Vector2i(i, j + 1)
	var share := [1.0 - maxf(u, w), absf(u - w), minf(u, w)]
	var high := 0.0
	var normal := Vector3.ZERO
	var color := Color(0, 0, 0)
	var corners: Array[Vector2i] = [Vector2i(i, j), far, Vector2i(i + 1, j + 1)]
	for k in 3:
		var c := corners[k]
		var n := c.y * 13 + c.x
		var up := Vector3(_high[n - 1] - _high[n + 1], 2.0, _high[n - 13] - _high[n + 13]).normalized()
		high += _high[n] * share[k]
		normal += up * share[k]
		color += land.color(_x0 + c.x, _z0 + c.y, _high[n], up.y) * share[k]
	return [high, normal.normalized(), Color(color, 1.0)]


## [the faces with their vertices counted anew, which old vertex each new one is]
static func _only(faces: PackedInt32Array, of: int) -> Array[PackedInt32Array]:
	var now := PackedInt32Array()
	now.resize(of)
	now.fill(-1)
	var was := PackedInt32Array()
	var out := faces.duplicate()
	for i in faces.size():
		var v := faces[i]
		if now[v] < 0:
			now[v] = was.size()
			was.append(v)
		out[i] = now[v]
	return [out, was]


static func _pick(from: PackedVector3Array, which: PackedInt32Array) -> PackedVector3Array:
	var out := PackedVector3Array()
	out.resize(which.size())
	for i in which.size():
		out[i] = from[which[i]]
	return out


static func _pick_colors(from: PackedColorArray, which: PackedInt32Array) -> PackedColorArray:
	var out := PackedColorArray()
	out.resize(which.size())
	for i in which.size():
		out[i] = from[which[i]]
	return out
