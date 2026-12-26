class_name Woods
## The trees and the undergrowth. Round the village every one of them is the browser game's own, with its place, shape, size
## and colours (art/world/land.json, made by tools/look/land.ts). On the hills beyond, whose trees stand where the hills
## have them, this decides which shapes a square of the ground gets.

const KINDS := {
	"oak": ["oak_0", "oak_1", "oak_2", "oak_3"], "beech": ["beech_0", "beech_1", "beech_2"], "pine": ["pine_0", "pine_1", "pine_2", "pine_3"],
	"young": ["young_0", "young_1", "young_2"], "snag": ["snag_0"],
}
## The shapes are full-grown, 13 to 17 m; the places were laid out for trees of about 10.
const SIZE := {"oak": 0.72, "beech": 0.85, "pine": 0.85, "young": 1.0, "snag": 0.8}
const SUNK := 0.12 ## a trunk stands in the ground, not on it

## Near by a tree is seen in its own shape. Further off it borrows one, so that there are few different ones to draw:
## turned so that its limbs lie nearest to where its own were, and stretched to its own height.
## Own shape: [whose it borrows, turn in 48ths of a circle, wide]. Whatever is not here keeps its own: pine_2 is a Scots
## pine, bare up to its crown, and the others are spruces.
const BORROWS := {
	"oak_0": ["oak_3", 32, 1.04], "oak_1": ["oak_3", 30, 0.92], "oak_2": ["oak_3", 11, 1.07], "beech_0": ["beech_1", 26, 1.04], "beech_2": ["beech_1", 0, 1.15],
	"pine_1": ["pine_0", 30, 0.86], "pine_3": ["pine_0", 13, 1.09], "young_0": ["young_1", 24, 1.14], "young_2": ["young_1", 1, 1.12],
	"giant_1": ["giant_0", 0, 1.0],
}
## The shadow of a crown on the ground is any crown's: a birch's for all that have leaves, this much wider, down to a bush;
## a spruce's for the others, and a thin one of these for a dead tree.
const SHADES := {
	"oak": ["beech_1", 2.0], "beech": ["beech_1", 1.05], "young": ["beech_1", 0.7], "pine": ["pine_0", 1.0], "pine_2": ["beech_1", 1.35],
	"snag": ["pine_0", 0.35], "giant": ["beech_1", 3.9],
}
## Undergrowth past its first step: one shape for a kind, as wide and high as its own was.
const BORROWS_LOW := {"bush": "bush_1", "boulder": "boulder_3", "log": "log_0", "stump": "stump_0"}
## These have one shape and no shadow.
const SMALL: Array[String] = ["fern", "flower", "mushroom"]

## How far from its middle a trunk stops whoever walks into it: this for a width of 1, and GIRTH more.
const GIRTHS := {"oak": 0.7, "snag": 0.7, "beech": 0.3, "pine": 0.4, "young": 0.2, "giant": 3.287}
const GIRTH := 0.15
## A log stops one this near its middle, a boulder at this much of its width, if it is as wide as BULKY (overworld.ts).
const LOG := 0.8
const BOULDER := 0.75
const BULKY := 0.8

## The browser game's leaf colours (engine/wind.ts): how common each is, and what it multiplies the leaves by.
const BROADLEAF := [[0.3, Color(1, 1, 1)], [0.24, Color(0.78, 0.92, 0.74)], [0.14, Color(0.9, 1, 0.92)], [0.18, Color(1.22, 1.06, 0.66)], [0.09, Color(1.42, 1, 0.5)], [0.05, Color(1.5, 0.78, 0.46)]]
const CONIFER := [[0.4, Color(1, 1, 1)], [0.35, Color(0.8, 0.92, 0.86)], [0.25, Color(1.08, 1.08, 0.84)]]

static var _dressed: Dictionary = {} ## own shape -> [[shape by detail], shape of the shadow, [a Basis for each]]
static var _laid: Dictionary[Vector2i, Array] = {} ## square of the ground -> [shape, place, colour] of all that stands on it


## Puts everything of the browser game's wood that lies inside `area` under `parent`: a Stand for the trees of each square of
## the ground and one for what grows under them. `ground` tells how high the land is at x and z, `free` whether a thing may
## stand at a place. Large boulders and logs are solid already. Returns where each tree stands and, in w, how far from its middle nobody comes.
static func lay(parent: Node3D, area: Rect2, ground: Callable, free: Callable) -> Array[Vector4]:
	var trunks: Array[Vector4] = []
	var rocks := StaticBody3D.new()
	rocks.name = "Rocks"
	var first := Still.square(Vector3(area.position.x, 0, area.position.y))
	var last := Still.square(Vector3(area.end.x, 0, area.end.y))
	for x in range(first.x, last.x + 1):
		for z in range(first.y, last.y + 1):
			var trees := {} # shape -> [places, colours]
			var low := {}
			for one: Array in _list().get(Vector2i(x, z), []):
				var at: Transform3D = one[1]
				if not area.has_point(Vector2(at.origin.x, at.origin.z)):
					continue
				at.origin.y += ground.call(at.origin.x, at.origin.z)
				if not free.call(at.origin):
					continue
				var kind: String = one[0].get_slice("_", 0)
				var into := trees if GIRTHS.has(kind) else low
				if not into.has(one[0]):
					into[one[0]] = [[] as Array[Transform3D], PackedColorArray()]
				into[one[0]][0].append(at)
				into[one[0]][1].append(one[2])
				if GIRTHS.has(kind):
					trunks.append(Vector4(at.origin.x, at.origin.y, at.origin.z, GIRTHS[kind] * at.basis.x.length() + GIRTH))
				elif kind == "log" or kind == "boulder" and at.basis.x.length() > BULKY:
					var round_ := CylinderShape3D.new()
					round_.radius = LOG if kind == "log" else at.basis.x.length() * BOULDER
					round_.height = 1.4
					var shape := CollisionShape3D.new()
					shape.shape = round_
					shape.position = at.origin + Vector3.UP * 0.5
					rocks.add_child(shape)
			for all: Dictionary in [trees, low]:
				if not all.is_empty():
					parent.add_child(Stand.make(all.keys().map(func(shape: String) -> Array: return all[shape] + dressed(shape)), all == trees))
	parent.add_child(rocks)
	return trunks


static func _list() -> Dictionary[Vector2i, Array]:
	if _laid.is_empty():
		var rows: Dictionary = (load("res://art/world/land.json") as JSON).data.laid
		for shape: String in rows:
			for r: Array in rows[shape]:
				var at := Transform3D(Basis(Vector3.UP, r[3]).scaled(Vector3(r[4], r[5], r[4])), Vector3(r[0], r[2], r[1]))
				var square := Still.square(at.origin)
				if not _laid.has(square):
					_laid[square] = []
				_laid[square].append([shape, at, Color(r[6], r[7], r[8], r[9]) if r.size() > 6 else Color.WHITE])
	return _laid


## The colour of the leaves of a tree at x and z on the browser game's map. A conifer never turns.
static func tint(x: float, z: float, conifer: bool) -> Color:
	var dice := func(n: int) -> float: return fposmod(sin(x * 12.9898 + z * 78.233 + n * 37.719) * 43758.5453, 1.0)
	var left: float = dice.call(1)
	var tone: Color
	for t: Array in CONIFER if conifer else BROADLEAF:
		tone = t[1]
		left -= t[0]
		if left < 0.0:
			break
	return Color(tone * (0.9 + dice.call(2) * 0.2), 1.0)


## That of a tree of a hill's square, by its place in it.
static func _tint_at(square: Vector2i, x: float, z: float, shape: String) -> Color:
	return tint(-(square.x * Still.CELL + x), -(square.y * Still.CELL + z), shape.begins_with("pine"))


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
		var tones := PackedColorArray()
		var s := size(two[k])
		for i in at.size():
			if (1 if i % 3 == 2 else 0) == k:
				# a turn of its own where the place gives none
				var turn := Basis(Vector3.UP, float(absi(hash(at[i].origin)) % 628) / 100.0)
				mine.append(Transform3D(at[i].basis * turn.scaled(Vector3.ONE * s), at[i].origin - Vector3(0, SUNK, 0)))
				tones.append(_tint_at(square, at[i].origin.x, at[i].origin.z, two[k]))
		out.append([mine, tones] + dressed(two[k]))
	return Stand.make(out, true)


## What a thing of this shape is drawn as: near, further off, far off and as a shadow.
static func dressed(own: String) -> Array:
	if not _dressed.has(own):
		_dressed[own] = _dressed_tree(own) if GIRTHS.has(own.get_slice("_", 0)) else _dressed_low(own)
	return _dressed[own]


static func _dressed_tree(own: String) -> Array:
	var shade: Array = SHADES.get(own, SHADES[own.get_slice("_", 0)])
	var middle: Array = BORROWS.get(own, [own, 0, 1.0])
	# the six giants stand over everything else, so they get no plainer however far off they are
	var plain := 1 if own.begins_with("giant") else 2
	var shapes: Array[Mesh] = []
	var fits: Array[Basis] = []
	for b: Array in [[own, 0, 1.0, 0], middle + [1], middle + [plain], [shade[0], 0, shade[1], 2]]:
		var m := Look.mesh("trees", "%s_%d" % [b[0], b[3]])
		var high := Look.mesh("trees", own + "_0").get_aabb().end.y / m.get_aabb().end.y if b[0] != own else 1.0
		shapes.append(m)
		fits.append(Basis(Vector3.UP, TAU * b[1] / 48.0).scaled(Vector3(b[2], high, b[2])))
	return [shapes.slice(0, 3), shapes[3], fits]


static func _dressed_low(own: String) -> Array:
	var kind := own.get_slice("_", 0)
	var near := Look.mesh("floor", own + "_0")
	if SMALL.has(kind):
		return [[near], null, [Basis()]]
	var further := Look.mesh("floor", BORROWS_LOW[kind] + "_1")
	# a shadow is a crown's, as a tree's is, or a lump's
	var shade := Look.mesh("trees", "beech_1_2") if kind == "bush" else Look.mesh("floor", "boulder_3_2")
	var room := Look.mesh("floor", own + "_1").get_aabb().size
	# a log's or a stump's own box is as high as the stub on it: its wood would come out thick or thin
	var fit := Basis() if kind in ["log", "stump"] else Basis.from_scale(room / further.get_aabb().size)
	return [[near, further], shade, [Basis(), fit, Basis.from_scale(room / shade.get_aabb().size)]]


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
	var b := PackedFloat32Array()
	for i in range(0, buffer.size(), 12):
		for k in 12:
			b.append(buffer[i + k] * (1.0 if k % 4 == 3 else s))
		var tone := _tint_at(square, buffer[i + 3], buffer[i + 11], kind)
		if PaintedDusk.older: # there a colour nobody gave is black, not white
			b.append_array([1.0, 1.0, 1.0, 1.0])
		b.append_array([tone.r, tone.g, tone.b, tone.a])
	var mm := MultiMesh.new()
	mm.transform_format = MultiMesh.TRANSFORM_3D
	mm.use_custom_data = true
	mm.use_colors = PaintedDusk.older
	mm.mesh = Look.mesh("trees", kind + "_2")
	mm.instance_count = b.size() / (20 if mm.use_colors else 16)
	mm.buffer = b
	var n := Look.shown(mm, Look.grown())
	n.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	return n
