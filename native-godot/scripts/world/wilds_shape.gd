class_name WildsShape
extends RefCounted
## The land outside Hearthfen's square: how high it is, what colour, and where its trees stand. The same numbers every
## time, so nothing of it is saved. Only read after it is made, so worker threads may all ask it at once.
## Another land gives TerrainStream a shape of its own with these same methods.

const INNER := 90.0 ## Hearthfen's own floor: nothing is drawn or walked on here
const LIMIT := 480.0 ## where the walk ends
const ROOT := 1024.0 ## the square the stream divides, centred on nothing
const TREE_CELL := 32.0
const MOSS := Color("5d6138")
const HEATH := Color("7a5a5c")
const ROCK := Color("6f6478")
## Bram's grove, round the ruined shrine (web/src/game/data/bosses.ts: 40, 114, ten metres): level, and no tree in it.
const GLADE := Vector2(-40, -114)
const GLADE_WIDE := 12.5
const SUNK := 0.6 ## how far the land dips under the village floor

var _hills := FastNoiseLite.new()
var _patch := FastNoiseLite.new()


func _init(seed_ := 4711) -> void:
	_hills.seed = seed_
	_hills.noise_type = FastNoiseLite.TYPE_SIMPLEX_SMOOTH
	_hills.frequency = 0.006
	_hills.fractal_octaves = 3
	_hills.fractal_gain = 0.35
	_patch.seed = seed_ + 1
	_patch.frequency = 0.02
	_patch.fractal_octaves = 2


func height(x: float, z: float) -> float:
	var off := Vector2(x, z).distance_to(GLADE)
	if off < GLADE_WIDE * 2.0:
		return lerpf(_rise(GLADE.x, GLADE.y), _rise(x, z), smoothstep(GLADE_WIDE, GLADE_WIDE * 2.0, off))
	return _rise(x, z)


func _rise(x: float, z: float) -> float:
	var d := maxf(absf(x), absf(z))
	if d < INNER:
		return -SUNK * clampf(INNER - d, 0.0, 1.0)
	var rise := smoothstep(INNER, INNER + 80.0, d)
	return rise * (7.0 + 9.0 * _hills.get_noise_2d(x, z)) + 60.0 * smoothstep(300.0, 520.0, d)


## Whether a square lies wholly under the village floor.
func hidden(x: float, z: float, size: float) -> bool:
	var e := INNER - 1.0
	return x >= -e and z >= -e and x + size <= e and z + size <= e


## `up` is the normal's Y: steep ground is bare rock.
func color(x: float, z: float, h: float, up: float) -> Color:
	var c := MOSS.lerp(HEATH, smoothstep(-0.15, 0.45, _patch.get_noise_2d(x, z)))
	c = c.lerp(ROCK, maxf(smoothstep(0.93, 0.8, up), smoothstep(30.0, 55.0, h)))
	return c.darkened(0.12 * absf(_patch.get_noise_2d(z * 7.0, x * 7.0)))


## The trees of one TREE_CELL square: x, height, z, size.
func trees(cell: Vector2i) -> Array[Vector4]:
	var out: Array[Vector4] = []
	var r := RandomNumberGenerator.new()
	r.seed = hash(cell) + _hills.seed
	var mid := (Vector2(cell) + Vector2(0.5, 0.5)) * TREE_CELL
	var n := int(9.0 * smoothstep(-0.35, 0.35, _patch.get_noise_2d(mid.x * 0.3, mid.y * 0.3)))
	for i in n:
		var x := (cell.x + r.randf()) * TREE_CELL
		var z := (cell.y + r.randf()) * TREE_CELL
		var s := r.randf_range(0.8, 1.6)
		var d := maxf(absf(x), absf(z))
		if d > INNER + 4.0 and d < 420.0 and Vector2(x, z).distance_to(GLADE) > GLADE_WIDE:
			out.append(Vector4(x, height(x, z), z, s))
	return out
