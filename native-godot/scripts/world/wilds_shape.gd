class_name WildsShape
extends RefCounted
## The land of Hearthfen and the Giant Forest, as the live game builds it: how high it is, what colour, where its paths and
## water run and where each tree stands. Read from data/over_land.json (tools/land.mjs), so nothing of it is saved and both
## consoles have the same. Only read after it is made, so worker threads may all ask it at once.
## Another land gives TerrainStream a shape of its own with these same methods.

const INNER := 31.0 ## round the bell, inside the palisade, all is level at y = 0 (within a hand's breadth of it in the live game)
const ROOT := 1024.0 ## the square the stream divides, centred on nothing
const TREE_CELL := 32.0
## The land's edges in this world, where both of the web's axes are turned over: x -236 to 112, z -212 to 72.
const BOUNDS := Rect2(-236, -212, 348, 284)
## Levelled ground for what stands on it and is not in the live game's land: the hill to dig, till digging opens the land
## itself, and Cookie's ring, till his castle can be entered. Web x and z, half its width or its radius, and how far the slope runs.
const HILL_AT := Vector2(-68, 16)
const HILL_HALF := 15.75
const RING_AT := Vector2(5, 62)
const RING := 12.5

## How far a tree's crown reaches, how tall it is and how thick to walk into, by data/over_land.json's `kinds`.
const TREES: Array[Vector3] = [Vector3(5.6, 16.2, 0.7), Vector3(3.7, 12.9, 0.3), Vector3(3.6, 19.2, 0.4), Vector3(2.5, 7.2, 0.2), Vector3(13.5, 32.7, 3.4)]
enum { OAK, BEECH, PINE, YOUNG, GIANT }


class Stand:
	extends RefCounted
	var kind := 0
	var at := Vector3.ZERO
	var turn := 0.0
	var wide := 1.0 ## crown, in metres from the trunk
	var tall := 1.0 ## in metres
	var trunk := 0.5 ## in metres from its middle


static var _heights: PackedFloat32Array
static var _colors: PackedColorArray
static var _path: PackedByteArray
static var _water: PackedByteArray
static var _w := 0
static var _h := 0
static var _stands: Dictionary[Vector2i, Array] = {}

var _hills := FastNoiseLite.new()
var _patch := FastNoiseLite.new() ## a small unevenness for whoever adds rock to the land
var _ring := 0.0


func _init(seed_ := 4711) -> void:
	_hills.seed = seed_
	_patch.seed = seed_ + 1
	_patch.frequency = 0.02
	_patch.fractal_octaves = 2
	if _heights.is_empty():
		_read()
	_ring = _grid(-RING_AT.x, -RING_AT.y)


static func _read() -> void:
	var d: Dictionary = GameData.table("over_land")
	_w = int(d.w)
	_h = int(d.h)
	var steps := Marshalls.base64_to_raw(d.heights)
	var tint := Marshalls.base64_to_raw(d.colors)
	_path = Marshalls.base64_to_raw(d.path)
	_water = Marshalls.base64_to_raw(d.water)
	var h := PackedFloat32Array()
	h.resize(_w * _h)
	_colors.resize(_w * _h)
	for i in _w * _h:
		h[i] = steps.decode_s16(i * 2) / 500.0
		_colors[i] = Color8(tint[i * 3], tint[i * 3 + 1], tint[i * 3 + 2])
	_heights = h
	for t: Array in d.trees:
		var s := Stand.new()
		s.kind = int(t[0])
		s.at = Vector3(-t[1], t[3], -t[2])
		s.turn = t[4] + PI
		var size := TREES[s.kind]
		s.wide = size.x * t[5]
		s.tall = size.y * t[6]
		s.trunk = size.z * t[5] + 0.15
		if _cleared(Vector2(t[1], t[2])):
			continue
		var cell := Vector2i((Vector2(s.at.x, s.at.z) / TREE_CELL).floor())
		if not _stands.has(cell):
			_stands[cell] = []
		_stands[cell].append(s)


## Whether something of ours stands where the live game has a tree. Web x and z.
static func _cleared(web: Vector2) -> bool:
	var off := (web - HILL_AT).abs()
	if maxf(off.x, off.y) < HILL_HALF + 3.0 or web.distance_to(RING_AT) < RING + 1.5:
		return true
	return QuestPlaces.CLEAR.any(func(c: Vector3) -> bool: return web.distance_to(Vector2(c.x, c.y)) < c.z)


## The live game's ground: two triangles to each 2 m square, cut from its low x and high z corner to the other.
static func _grid(x: float, z: float) -> float:
	var fx := clampf((112.0 - x) / 2.0, 0.0, _w - 1.0001)
	var fz := clampf((72.0 - z) / 2.0, 0.0, _h - 1.0001)
	var k := int(fz) * _w + int(fx)
	var u := fx - int(fx)
	var v := fz - int(fz)
	var b := _heights[k + 1]
	var d := _heights[k + _w]
	if u + v <= 1.0:
		var a := _heights[k]
		return a + (b - a) * u + (d - a) * v
	var e := _heights[k + _w + 1]
	return e + (d - e) * (1.0 - u) + (b - e) * (1.0 - v)


func height(x: float, z: float) -> float:
	var d := sqrt(x * x + z * z)
	if d <= INNER:
		return 0.0
	var h := _grid(x, z)
	if d < INNER + 5.0:
		h *= smoothstep(INNER, INNER + 5.0, d)
	var off := maxf(absf(x + HILL_AT.x), absf(z + HILL_AT.y)) - HILL_HALF
	if off < 5.0:
		return h * smoothstep(0.5, 5.0, off)
	var r := Vector2(x + RING_AT.x, z + RING_AT.y).length() - RING
	if r < 5.0:
		h = lerpf(_ring, h, smoothstep(0.0, 5.0, r))
	return h


## Whether nothing of a square is to be drawn or walked on: it is past the land's edge, or in the pit the hill is dug from.
func hidden(x: float, z: float, size: float) -> bool:
	if x >= BOUNDS.end.x or z >= BOUNDS.end.y or x + size <= BOUNDS.position.x or z + size <= BOUNDS.position.y:
		return true
	var e := HILL_HALF - 0.4
	return x >= -HILL_AT.x - e and z >= -HILL_AT.y - e and x + size <= -HILL_AT.x + e and z + size <= -HILL_AT.y + e


func color(x: float, z: float, _height: float, _up: float) -> Color:
	var fx := clampf((112.0 - x) / 2.0, 0.0, _w - 1.0001)
	var fz := clampf((72.0 - z) / 2.0, 0.0, _h - 1.0001)
	var k := int(fz) * _w + int(fx)
	var u := fx - int(fx)
	return _colors[k].lerp(_colors[k + 1], u).lerp(_colors[k + _w].lerp(_colors[k + _w + 1], u), fz - int(fz))


## How much of a path is underfoot, 0 to 1.
func path(x: float, z: float) -> float:
	return _near(_path, x, z)


## How much of the creek or the river, 0 to 1.
func water(x: float, z: float) -> float:
	return _near(_water, x, z)


static func _near(what: PackedByteArray, x: float, z: float) -> float:
	var i := clampi(roundi((112.0 - x) / 2.0), 0, _w - 1)
	var j := clampi(roundi((72.0 - z) / 2.0), 0, _h - 1)
	return what[j * _w + i] / 255.0


## The trees of one TREE_CELL square, each with its kind, its turn and its size.
func stands(cell: Vector2i) -> Array:
	return _stands.get(cell, [])


## The same trees as x, height, z and size, where 1 is a trunk 0.7 m across.
func trees(cell: Vector2i) -> Array[Vector4]:
	var out: Array[Vector4] = []
	for s: Stand in stands(cell):
		out.append(Vector4(s.at.x, s.at.y, s.at.z, s.trunk * 2.0 / 0.7))
	return out
